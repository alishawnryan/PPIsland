using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Forms=System.Windows.Forms;

// One self-contained record per input. The index is the directory itself.
// Timestamp ordering and paging require no image or document decompression.
internal sealed class MemoryShelf {
    internal sealed class Entry {
        public string id,kind,title,summary,thumb,source;
        public long size,at;
        public bool starred;
    }
    const int Chunk=512*1024;
    static readonly byte[] Scope=Encoding.UTF8.GetBytes("PPIsland.Memory.1");
    static readonly Regex Valid=new Regex(@"\A[0-9]{19}-[a-f0-9]{32}\z");
    readonly object gate=new object();
    readonly string paused;
    readonly Action<object> send;
    Task tail=Task.FromResult(0);
    int queued;
    long queuedBytes;
    public readonly string Root;
    public readonly bool Fallback;
    public bool Enabled {get;private set;}
    public event Action Changed;
    public MemoryShelf(string install,string user,Action<object> post){
        send=post;paused=Path.Combine(user,"memory.paused");
        Enabled=!File.Exists(paused);
        string sub=Path.Combine("Memory",WindowsIdentity.GetCurrent().User.Value);
        string dest=Path.Combine(install,sub),backup=Path.Combine(user,sub);
        // If the original installation was read-only, return to its library.
        if(Directory.Exists(backup)&&!Directory.Exists(dest)){dest=backup;Fallback=true;}
        try{Writable(dest);}
        catch(IOException){dest=backup;Fallback=true;Writable(dest);}
        catch(UnauthorizedAccessException){dest=backup;Fallback=true;Writable(dest);}
        Root=dest;
    }
    static void Writable(string path){
        Directory.CreateDirectory(path);
        if((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)throw new IOException();
        using(new FileStream(Path.Combine(path,Guid.NewGuid().ToString("N")+".test"),FileMode.CreateNew,FileAccess.Write,FileShare.None,1,FileOptions.DeleteOnClose)){}
    }
    string Name(string key){
        if(key==null||!Valid.IsMatch(key))throw new InvalidDataException();
        return Path.Combine(Root,key+".ppmem");
    }
    public void Toggle(bool enable){
        if(enable)File.Delete(paused);else File.WriteAllText(paused,"paused");
        Enabled=enable;Notify();
    }
    void Notify(){
        send(new{type="memoryChanged",enabled=Enabled,fallback=Fallback});
        var handler=Changed;if(handler!=null)handler();
    }
    static string Short(string value,int n){
        if(String.IsNullOrEmpty(value)||value.Length<=n)return value;
        return value.Substring(0,Char.IsHighSurrogate(value[n-1])?n-1:n)+"…";
    }
    static bool Web(string text,out Uri url){
        return Uri.TryCreate(text,UriKind.Absolute,out url)&&(url.Scheme=="https"||url.Scheme=="http")
            &&url.Host.Length>0&&url.UserInfo==""&&!text.Any(Char.IsControl);
    }
    static void WriteBlock(BinaryWriter writer,byte[] part){
        var payload=ProtectedData.Protect(part,Scope,DataProtectionScope.CurrentUser);
        writer.Write(payload.Length);writer.Write(payload);
    }
    static byte[] ReadBlock(BinaryReader reader){
        int length=reader.ReadInt32();
        if(length<1||length>Chunk+8192)throw new InvalidDataException();
        var blob=reader.ReadBytes(length);
        if(blob.Length!=length)throw new EndOfStreamException();
        return ProtectedData.Unprotect(blob,Scope,DataProtectionScope.CurrentUser);
    }
    public Task Pending {get{lock(gate)return tail;}}
    public void Remember(ShareItem[] list){
        if(!Enabled||list==null||list.Length==0)return;
        long bytes=list.Sum(x=>x.Size);
        var now=DateTime.UtcNow;
        lock(gate){
            if(queued+list.Length>96||queuedBytes+bytes>768L*1024*1024){
                send(new{type="tip",text="记忆写入队列已满，本次仅加入互传"});return;
            }
            queued+=list.Length;queuedBytes+=bytes;
            tail=tail.ContinueWith(previous=>{
                int failed=0;
                try{
                    for(int i=0;i<list.Length;i++)try{Write(list[i],now.AddTicks(i));}catch{failed++;}
                }finally{
                    lock(gate){queued-=list.Length;queuedBytes-=bytes;}
                }
                if(failed>0)send(new{type="tip",text=failed+" 项未写入记忆，请检查磁盘空间和文件权限"});
                if(failed!=list.Length)Notify();
            },TaskScheduler.Default);
        }
    }
    internal void Write(ShareItem item,DateTime time){
        if(item.Size<0||item.Size>512L*1024*1024)throw new IOException();
        var key=time.Ticks.ToString("D19")+"-"+ShareItem.RandomId();
        var e=new Entry{id=key,at=new DateTimeOffset(time).ToUnixTimeMilliseconds(),
            title=item.Name,size=item.Size,source=item.FilePath,kind="file",summary=item.FilePath??item.Name};
        if(item.IsText){
            var s=Encoding.UTF8.GetString(item.Bytes).Trim();
            Uri url;
            bool link=s.Length<=8192&&Web(s,out url);
            e.kind=link?"link":"text";
            e.title=link?new Uri(s).Host:Short(s.Split(new[]{'\r','\n'},2)[0],60);
            e.summary=Short(s,360);
        }else if(LocalPictures.Supported(item)){
            try{e.thumb=LocalPictures.Thumbnail(item);e.kind="image";}catch{}
        }else if(Regex.IsMatch(item.Name,@"\.(exe|lnk|url|appref-ms)$",RegexOptions.IgnoreCase)){
            e.kind="app";
        }
        string path=Name(key),tmp=path+".part";
        try{
            using(var input=item.Open())
            using(var file=new FileStream(tmp,FileMode.CreateNew,FileAccess.Write,FileShare.None))
            using(var writer=new BinaryWriter(file)){
                WriteBlock(writer,Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(e)));
                var buf=new byte[Chunk];long left=item.Size;
                while(left>0){
                    int read=input.Read(buf,0,(int)Math.Min(buf.Length,left));
                    if(read<=0)throw new EndOfStreamException();
                    WriteBlock(writer,read==buf.Length?buf:buf.Take(read).ToArray());left-=read;
                }
                writer.Flush();file.Flush(true);
            }
            File.Move(tmp,path);
        }finally{if(File.Exists(tmp))File.Delete(tmp);}
    }
    internal Entry Read(string key,Stream destination=null){
        string path=Name(key);
        using(var file=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read|FileShare.Delete))
        using(var reader=new BinaryReader(file)){
            var e=new JavaScriptSerializer().Deserialize<Entry>(Encoding.UTF8.GetString(ReadBlock(reader)));
            if(e.id!=key||e.size<0||e.size>512L*1024*1024)throw new InvalidDataException();
            e.starred=File.Exists(path+".star");
            if(destination!=null){
                long left=e.size;
                while(left>0){
                    var chunk=ReadBlock(reader);
                    if(chunk.LongLength>left||chunk.Length==0)throw new InvalidDataException();
                    destination.Write(chunk,0,chunk.Length);left-=chunk.Length;
                }
            }
            return e;
        }
    }
    internal string[] Keys(bool stars){
        return Directory.EnumerateFiles(Root,"*.ppmem").Where(p=>!stars||File.Exists(p+".star"))
            .Select(Path.GetFileNameWithoutExtension).Where(x=>Valid.IsMatch(x)).OrderByDescending(x=>x,StringComparer.Ordinal).ToArray();
    }
    internal object Page(int offset,bool stars,bool popup,string focus,int request){
        var keys=Keys(stars);int count=keys.Length,take=popup?10:6;
        int i=Array.IndexOf(keys,focus);
        int page=Math.Min(Math.Max(0,(count-1)/take),Math.Max(0,i<0?offset:i/take));
        var entries=new List<Entry>();
        foreach(string id in keys.Skip(page*take).Take(take)){
            try{entries.Add(Read(id));}
            catch{entries.Add(new Entry{id=id,title="无法读取此记忆",kind="error",summary="请检查本地文件和 Windows 账户"});}
        }
        return new{type="memoryList",entries,count,page,take,stars,enabled=Enabled,fallback=Fallback,request};
    }
    static string ImageData(byte[] bytes){
        using(var data=new MemoryStream(bytes))
        using(var image=Image.FromStream(data)){
            if((long)image.Width*image.Height>100000000)throw new IOException();
            double scale=Math.Min(1,1800.0/Math.Max(image.Width,image.Height));
            using(var picture=new Bitmap(Math.Max(1,(int)(image.Width*scale)),Math.Max(1,(int)(image.Height*scale))))
            using(var target=new MemoryStream()){
                using(var g=Graphics.FromImage(picture)){g.Clear(Color.White);g.DrawImage(image,0,0,picture.Width,picture.Height);}
                picture.Save(target,ImageFormat.Jpeg);
                return "data:image/jpeg;base64,"+Convert.ToBase64String(target.ToArray());
            }
        }
    }
    internal byte[] Payload(string key,long max){
        if(Read(key).size>max)throw new IOException();
        using(var dest=new MemoryStream()){Read(key,dest);return dest.ToArray();}
    }
    object Detail(string id){
        var e=Read(id);string text=e.summary,image="";
        if(e.kind=="text"||e.kind=="link")text=Encoding.UTF8.GetString(Payload(id,16L*1024*1024));
        else if(e.kind=="image"&&e.size<=64L*1024*1024)image=ImageData(Payload(id,64L*1024*1024));
        else if(e.kind=="file"&&Regex.IsMatch(e.title,@"\.(txt|md|csv|log|json)$",RegexOptions.IgnoreCase)&&e.size<1024*1024)
            text=Encoding.UTF8.GetString(Payload(id,1024*1024));
        return new{type="memoryDetail",entry=e,text,image};
    }
    internal void Delete(string key){
        string path=Name(key);File.Delete(path+".star");File.Delete(path);Notify();
    }
    async Task Export(string id){
        var e=Read(id);
        using(var dialog=new Forms.SaveFileDialog{Title="保存记忆副本",FileName=e.kind=="link"||e.kind=="text"?"记忆.txt":Path.GetFileName(e.title),OverwritePrompt=true,RestoreDirectory=true}){
            if(dialog.ShowDialog()!=Forms.DialogResult.OK)return;
            string path=dialog.FileName;
            if(path.StartsWith(Root+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))throw new IOException();
            await Task.Run(()=>{
                string tmp=path+"."+Guid.NewGuid().ToString("N")+".part";
                try{
                    using(var f=new FileStream(tmp,FileMode.CreateNew,FileAccess.Write,FileShare.None))Read(id,f);
                    // Restoring a copy must not strip Windows download warnings.
                    File.WriteAllText(tmp+":Zone.Identifier","[ZoneTransfer]\r\nZoneId=3\r\n");
                    if(File.Exists(path))File.Replace(tmp,path,null);else File.Move(tmp,path);
                }finally{if(File.Exists(tmp))File.Delete(tmp);}
            });
        }
    }
    public async void Command(string type,Dictionary<string,object> msg,Action<object> reply,bool popup){
        try{
            object val;
            string id=msg.TryGetValue("id",out val)?val as string:null;
            if(type=="memoryList"){
                int index=msg.ContainsKey("page")?Convert.ToInt32(msg["page"]):0;
                int req=msg.ContainsKey("request")?Convert.ToInt32(msg["request"]):0;
                bool stars=msg.ContainsKey("stars")&&true.Equals(msg["stars"]);
                reply(await Task.Run(()=>Page(index,stars,popup,id,req)));return;
            }
            if(type=="memoryPause"){Toggle(true.Equals(msg["enabled"]));return;}
            if(type=="memoryStar"){
                var file=Name(id)+".star";if(!File.Exists(Name(id)))return;
                if(File.Exists(file))File.Delete(file);else File.WriteAllText(file,"");
                Notify();return;
            }
            if(!popup)return;
            if(type=="memoryDetail"){reply(await Task.Run(()=>Detail(id)));return;}
            if(type=="memoryDelete"){Delete(id);return;}
            if(type=="memoryFolder"){Process.Start(new ProcessStartInfo("explorer.exe","\""+Root+"\""){UseShellExecute=false});return;}
            if(type=="memoryExport"){await Export(id);return;}
            if(type=="memoryCopy"||type=="memoryOpen"){
                var e=Read(id);
                if(e.kind=="image"&&type=="memoryCopy"){
                    var bytes=await Task.Run(()=>Payload(id,128L*1024*1024));
                    using(var stream=new MemoryStream(bytes))using(var bmp=new Bitmap(stream))LocalPictures.Copy(bmp);
                }else if(type=="memoryOpen"&&e.kind=="link"){
                    var s=Encoding.UTF8.GetString(Payload(id,32768)).Trim();Uri uri;
                    if(!Web(s,out uri))throw new InvalidDataException();
                    Process.Start(new ProcessStartInfo(uri.AbsoluteUri){UseShellExecute=true});return;
                }else if(type=="memoryOpen"&&!String.IsNullOrEmpty(e.source)){
                    if(!File.Exists(e.source))throw new IOException();
                    Process.Start(new ProcessStartInfo("explorer.exe","/select,\""+e.source+"\""){UseShellExecute=false});return;
                }else{
                    var value=e.kind=="text"||e.kind=="link"?Encoding.UTF8.GetString(await Task.Run(()=>Payload(id,16L*1024*1024))):e.source;
                    if(String.IsNullOrEmpty(value))throw new IOException();
                    Forms.Clipboard.SetText(value);
                }
                reply(new{type="memoryTip",message="已复制"});
            }
        }catch{reply(new{type="memoryTip",message="操作未完成，请检查原文件、存储权限或剪贴板"});}
    }
}
