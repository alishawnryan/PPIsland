using System;
using System.IO;
using System.Text;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text.RegularExpressions;

#if !SHARE_PLUGIN
internal sealed class ShareItem {
    public string Name,FilePath,Id=RandomId();
    public byte[] Bytes;
    public long Size;
    public bool IsText{get;private set;}
    DateTime stamp;
    public static string RandomId(){
        byte[] bytes=new byte[16];
        using(var r=RandomNumberGenerator.Create())r.GetBytes(bytes);
        return BitConverter.ToString(bytes).Replace("-","").ToLowerInvariant();
    }
    public static bool ValidName(string name){
        return !String.IsNullOrWhiteSpace(name)&&name.Length<=240&&name.IndexOfAny(Path.GetInvalidFileNameChars())<0
            &&name!="."&&name!=".."&&!name.EndsWith(".")&&!name.EndsWith(" ")&&!name.Contains('\u202e')
            &&!Regex.IsMatch(name,@"^(con|prn|aux|nul|com\d|lpt\d)(\.|$)",RegexOptions.IgnoreCase);
    }
    public static ShareItem Disk(string path){
        var f=new FileInfo(path);
        if(!f.Exists||!ValidName(f.Name))throw new IOException("请选择可访问的文件，文件夹请先压缩");
        return new ShareItem{Name=f.Name,FilePath=f.FullName,Size=f.Length,stamp=f.LastWriteTimeUtc};
    }
    public static ShareItem Memory(string name,byte[] data){return new ShareItem{Name=name,Bytes=data,Size=data.Length};}
    public static ShareItem Text(string text){
        var item=Memory("文字片段",Encoding.UTF8.GetBytes(text));
        item.IsText=true;return item;
    }
    public Stream Open(){return Open(FileShare.Read);}
    internal Stream Open(FileShare access){
        if(Bytes!=null)return new MemoryStream(Bytes,false);
        var f=File.Open(FilePath,FileMode.Open,FileAccess.Read,access);
        if(f.Length==Size&&File.GetLastWriteTimeUtc(FilePath)==stamp)return f;
        f.Dispose();throw new IOException("文件已变动，请重新添加");
    }
    public object Meta(){return new{id=Id,name=Name,size=Size,kind=IsText?"text":"file"};}
}
#endif
#if !PP_CORE
internal sealed class LanAddress {
    internal IPAddress IP,Mask;
    internal string Name;
    internal bool HasGateway,Virtual;
    public static LanAddress[] List(){
        var list=new List<LanAddress>();
        foreach(var nic in NetworkInterface.GetAllNetworkInterfaces().Where(n=>n.OperationalStatus==OperationalStatus.Up)
                 .OrderBy(n=>n.NetworkInterfaceType==NetworkInterfaceType.Wireless80211?0:1)){
            try{
                var info=nic.GetIPProperties();
                foreach(var uni in info.UnicastAddresses){
                    if(uni.Address.AddressFamily!=AddressFamily.InterNetwork||uni.IPv4Mask==null)continue;
                    var ip=uni.Address.GetAddressBytes();
                    if(!(ip[0]==10||ip[0]==192&&ip[1]==168||ip[0]==172&&ip[1]>=16&&ip[1]<=31))continue;
                    if(IPAddress.Any.Equals(uni.IPv4Mask)||uni.IPv4Mask.Equals(IPAddress.Broadcast))continue;
                    list.Add(new LanAddress{
                        IP=uni.Address,Mask=uni.IPv4Mask,Name=nic.Name,
                        HasGateway=info.GatewayAddresses.Any(g=>g.Address.AddressFamily==AddressFamily.InterNetwork&&!g.Address.Equals(IPAddress.Any)),
                        Virtual=Regex.IsMatch(nic.Name+" "+nic.Description,"vEthernet|VMware|VirtualBox|VPN|TUN|TAP-Windows|Hyper-V|Loopback|WireGuard|ZeroTier|Tailscale",RegexOptions.IgnoreCase)
                    });
                }
            }catch(NetworkInformationException){}
        }
        return list.OrderBy(a=>a.Virtual).ThenByDescending(a=>a.HasGateway).ToArray();
    }
    public bool Allows(IPAddress remote){
        var a=IP.GetAddressBytes();var b=remote.GetAddressBytes();var m=Mask.GetAddressBytes();
        if(b.Length!=4)return false;
        for(int i=0;i<4;i++)if((a[i]&m[i])!=(b[i]&m[i]))return false;
        return true;
    }
}

// The LAN and relay transports expose exactly the same phone page and URL contract.
internal sealed partial class ShareSession:IDisposable {
    const int MB=1024*1024;
    readonly ShareItem[] items;
    readonly Action<object> notify;
    readonly object gate=new object();
    readonly CancellationTokenSource cancel=new CancellationTokenSource();
    readonly List<ShareItem> inbox=new List<ShareItem>();
    readonly HashSet<TcpClient> clients=new HashSet<TcpClient>();
    readonly byte[] phone;
    TcpListener listener;
    LanAddress lan;
    DateTime expiry;
    string route;
    long pendingSize;
    int pending;
    internal string Link {get;private set;}
    internal int Seconds {get{return Math.Max(0,(int)(expiry-DateTime.UtcNow).TotalSeconds);}}
    public ShareSession(ShareItem[] files,Action<object> update){
        items=files;notify=update;
        using(var f=typeof(ShareSession).Assembly.GetManifestResourceStream("phone.html"))
        using(var buffer=new MemoryStream()){f.CopyTo(buffer);phone=buffer.ToArray();}
    }
    public void Local(LanAddress address){
        lan=address;
        route="/s/"+ShareItem.RandomId()+"/";
        listener=new TcpListener(lan.IP,0);
        listener.Start(12);
        Link="http://"+listener.LocalEndpoint+route;
        expiry=DateTime.UtcNow.AddMinutes(15);
        Task.Run((Action)Accept);
    }
    void Accept(){
        while(!cancel.IsCancellationRequested){
            try{
                var c=listener.AcceptTcpClient();
                lock(gate){
                    if(cancel.IsCancellationRequested||clients.Count>=12||!lan.Allows(((IPEndPoint)c.Client.RemoteEndPoint).Address)){c.Close();continue;}
                    clients.Add(c);
                }
                Task.Run(()=>{
                    try{c.ReceiveTimeout=15000;c.SendTimeout=20000;using(var stream=c.GetStream())Handle(stream);}
                    catch(Exception){} // Disconnects and cancelled transfers terminate only this request.
                    finally{lock(gate)clients.Remove(c);c.Close();}
                });
            }catch(Exception){if(!cancel.IsCancellationRequested)Thread.Sleep(100);}
        }
    }
    static void Write(Stream s,string text){
        byte[] b=Encoding.ASCII.GetBytes(text);s.Write(b,0,b.Length);
    }
    static void Header(Stream s,int status,long size,string type,string more){
        Write(s,"HTTP/1.1 "+status+" "+(status==200?"OK":"Error")+"\r\nConnection: close\r\nCache-Control: private, no-store\r\n"+
            "X-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'\r\n"+
            "Content-Type: "+type+"\r\nContent-Length: "+size+"\r\n"+more+"\r\n");
    }
    static void Fail(Stream s,int status){Header(s,status,0,"text/plain","");}
    object[] Manifest(){return items.Select(item=>(object)new{name=item.Name,size=item.Size,kind=item.IsText?"text":"file"}).ToArray();}
    void Handle(NetworkStream stream){
        var buffer=new byte[12288];int used=0;
        var until=DateTime.UtcNow.AddSeconds(15);
        while(used<buffer.Length){
            int value=stream.ReadByte();
            if(value<0||DateTime.UtcNow>=until)return;
            buffer[used++]=(byte)value;
            if(used>=4&&value==10&&buffer[used-2]==13&&buffer[used-3]==10&&buffer[used-4]==13)break;
        }
        if(used>=buffer.Length){Fail(stream,400);return;}
        var lines=Encoding.ASCII.GetString(buffer,0,used).Split(new[]{"\r\n"},StringSplitOptions.RemoveEmptyEntries);
        var head=lines[0].Split(' ');
        if(Seconds<=0||head.Length!=3||!head[1].StartsWith(route,StringComparison.Ordinal)){Fail(stream,404);return;}
        var path=head[1].Substring(route.Length);
        var headers=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        foreach(string line in lines.Skip(1)){
            int n=line.IndexOf(':');if(n<1)continue;
            string key=line.Substring(0,n).Trim();
            if(headers.ContainsKey(key)&&key.Equals("Content-Length",StringComparison.OrdinalIgnoreCase)){Fail(stream,400);return;}
            headers[key]=line.Substring(n+1).Trim();
        }
        string host;
        if(!headers.TryGetValue("Host",out host)||host!=listener.LocalEndpoint.ToString()){Fail(stream,400);return;}
        if(head[0]=="GET"||head[0]=="HEAD"){
            if(path==""||path=="manifest"){
                var data=path==""?phone:Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(new{items=Manifest(),seconds=Seconds}));
                Header(stream,200,data.Length,path==""?"text/html; charset=utf-8":"application/json; charset=utf-8","");
                if(head[0]=="GET")stream.Write(data,0,data.Length);return;
            }
            int i;
            if(Regex.IsMatch(path,@"^f/[0-9]{1,2}$")&&int.TryParse(path.Substring(2),out i)&&i<items.Length){
                Stream f;
                try{f=items[i].Open();}catch{Fail(stream,410);return;}
                using(f){
                    if(items[i].IsText)Header(stream,200,f.Length,"text/plain; charset=utf-8","");
                    else Header(stream,200,f.Length,"application/octet-stream","Content-Disposition: attachment; filename=\"download\"; filename*=UTF-8''"+Uri.EscapeDataString(items[i].Name).Replace("'","%27")+"\r\n");
                    if(head[0]=="GET")f.CopyTo(stream,65536);
                }
                return;
            }
        }
        if(head[0]!="POST"||!path.StartsWith("in?name=",StringComparison.Ordinal)){Fail(stream,404);return;}
        string name=Uri.UnescapeDataString(path.Substring(8)),size,origin;
        int length;
        if(!ShareItem.ValidName(name)||!headers.TryGetValue("Content-Length",out size)||!Int32.TryParse(size,out length)||length<0
            ||headers.ContainsKey("Transfer-Encoding")||(headers.TryGetValue("Origin",out origin)&&origin!="http://"+host)){
            Fail(stream,400);return;
        }
        lock(gate){
            if(length>64*MB||inbox.Count+pending>=8||pendingSize+inbox.Sum(x=>x.Size)+length>128*MB){Fail(stream,413);return;}
            pending++;pendingSize+=length;
        }
        try{
            if(headers.ContainsKey("Expect"))Write(stream,"HTTP/1.1 100 Continue\r\n\r\n");
            byte[] data=new byte[length];
            for(int i=0;i<length;){
                int n=stream.Read(data,i,Math.Min(65536,length-i));if(n==0)return;i+=n;
            }
            if(cancel.IsCancellationRequested||Seconds<=0)return;
            lock(gate){inbox.Add(ShareItem.Memory(name,data));InboxChanged();}
            Header(stream,200,0,"text/plain","");
        }finally{lock(gate){pending--;pendingSize-=length;}}
    }
    void InboxChanged(){notify(new{type="inbox",items=inbox.Select(x=>x.Meta()).ToArray()});}
    internal ShareItem Find(string id){lock(gate)return inbox.FirstOrDefault(x=>x.Id==id);}
    public void Dispose(){
        if(cancel.IsCancellationRequested)return;
        cancel.Cancel();
        if(listener!=null)listener.Stop();
        lock(gate){foreach(var c in clients)c.Close();inbox.Clear();}
        if(http!=null)Revoked=Revoke();
    }
}
#endif
