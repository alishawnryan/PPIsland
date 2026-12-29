using System;
using System.Linq;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using System.Drawing.Imaging;
using System.Security.Cryptography;
using System.Threading.Tasks;
using System.Windows.Threading;
using Forms=System.Windows.Forms;

internal sealed class FileTransfers:IDisposable {
    readonly List<ShareItem> files=new List<ShareItem>();
    readonly Action<object> send;
    readonly string settings;
    internal readonly LocalPictures Pictures;
    readonly DispatcherTimer tick=new DispatcherTimer();
    readonly Dispatcher dispatcher=Dispatcher.CurrentDispatcher;
    readonly bool test;
    string url="",key="",network="";
    bool cloud;
    ShareSession session;
    int polls;
    public FileTransfers(string dir,Action<object> post,bool checking){
        Pictures=new LocalPictures(dir,post);
        settings=Path.Combine(dir,"transfer.dat");send=post;test=checking;
        try{
            var lines=Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(settings),null,DataProtectionScope.CurrentUser)).Split('\n');
            url=lines[0];key=lines[1];network=lines[2];cloud=lines[3]=="relay";
        }catch{}
        tick.Interval=TimeSpan.FromSeconds(1);
        tick.Tick+=(s,e)=>{
            if(session==null||session.Link==null)return;
            if(session.Seconds==0){End(true);Tip("二维码已过期，分享已结束");}
            else if(++polls%3==0)session.Poll();
        };
    }
    void Tip(string text){send(new{type="tip",text});}
    void Config(string note=""){
        var nets=LanAddress.List().Select(a=>new{address=a.IP.ToString(),label=a.Name+" · "+a.IP}).ToArray();
        send(new{type="transferSettings",cloud,url,network,nets,configured=key!="",note});
    }
    void Stage(){
        send(new{type="dropped",items=files.Select(x=>x.Meta()).ToArray()});
        Pictures.Thumbnails(files);
    }
    public ShareItem Picture(string id){
        return Pictures.Find(id)??files.FirstOrDefault(x=>x.Id==id);
    }
    public void Captured(ShareItem item){Pictures.Refresh(files,item);}
    public void Initialize(){Config();if(!test)Pictures.Initialize(files);if(session!=null)End(true);else if(files.Count>0)Stage();}
    public Action<ShareItem[]> Remember {get;set;}
    public bool Add(IEnumerable<ShareItem> added){
        if(session!=null){Tip("请先结束当前分享");return false;}
        var list=added.ToList();
        if(list.Count==0){Tip("请添加文件、图片或文字");return false;}
        if(files.Count+list.Count>32||files.Sum(x=>x.Size)+list.Sum(x=>x.Size)>512L*1024*1024){
            Tip("一次最多 32 个文件，总共 512 MB");return false;
        }
        files.AddRange(list);Stage();
        if(Remember!=null)Remember(list.ToArray());
        return true;
    }
    public static ShareItem Image(System.Drawing.Image image){
        if(image==null||image.Width*(long)image.Height>30000000)throw new IOException();
        using(var stream=new MemoryStream()){
            image.Save(stream,ImageFormat.Png);
            return ShareItem.Memory("图片-"+DateTime.Now.ToString("HHmmss")+".png",stream.ToArray());
        }
    }
    void Paste(){
        if(Forms.Clipboard.ContainsFileDropList())Add(Forms.Clipboard.GetFileDropList().Cast<string>().Select(ShareItem.Disk));
        else if(Forms.Clipboard.ContainsImage())using(var img=Forms.Clipboard.GetImage())Add(new[]{Image(img)});
        else if(Forms.Clipboard.ContainsText())Add(new[]{ShareItem.Text(Forms.Clipboard.GetText())});
        else Tip("剪贴板里没有可分享的内容");
    }
    internal void CheckLocal(){
        if(test&&files.Count==2&&session==null){cloud=false;Begin();}
    }
    internal async Task<bool> VerifyDownload(){
        if(!test||session==null||session.Link==null)return false;
        try{
            using(var http=new System.Net.Http.HttpClient(new System.Net.Http.HttpClientHandler{UseProxy=false})){
                http.Timeout=TimeSpan.FromSeconds(2);
                for(int n=0;n<files.Count;n++){
                    var bytes=await http.GetByteArrayAsync(session.Link+"f/"+n);
                    if(!bytes.SequenceEqual(File.ReadAllBytes(files[n].FilePath)))return false;
                }
            }
            return true;
        }catch{return false;}
    }
    async void Begin(){
        if(session!=null)return;
        if(cloud&&(url==""||key=="")){send(new{type="transferError",text="请先设置服务器地址和密钥"});return;}
        ShareSession active=null;
        active=new ShareSession(files.ToArray(),message=>{
            if(!dispatcher.HasShutdownStarted)dispatcher.BeginInvoke(new Action(()=>{
                if(session==active||message is ShareWarning)send(message);
            }));
        });
        session=active;
        try{
            foreach(var item in files)using(item.Open()){}
            if(test)active.Local(new LanAddress{IP=System.Net.IPAddress.Loopback,Mask=System.Net.IPAddress.Parse("255.0.0.0")});
            else if(cloud)await active.Remote(url,key);
            else{
                var nets=LanAddress.List();
                var net=network==""?nets.FirstOrDefault():nets.FirstOrDefault(n=>n.IP.ToString()==network);
                if(net==null)throw new InvalidOperationException(network==""?"请先连接 Wi-Fi 或有线局域网":"所选网络不可用，请在互传设置中重选");
                active.Local(net);
            }
            if(session!=active)return;
            tick.Start();send(new{type="shared",link=active.Link,seconds=active.Seconds,cloud});
        }catch(Exception e){
            if(session!=active)return;
            End(false);
            send(new{type="transferError",text=e is InvalidOperationException?e.Message:
                (e is IOException?"文件不可读或已变化，请重新添加":cloud?"上传失败，请检查服务地址、密钥和网络":"无法监听所选网络，请检查互传设置")});
        }
    }
    void End(bool clear){
        tick.Stop();var old=session;session=null;
        if(old!=null)old.Dispose();
        if(clear){files.Clear();Pictures.Thumbnails(files);}
        send(new{type="ended",items=files.Select(x=>x.Meta()).ToArray()});
    }
    async void Save(string id){
        var current=session;if(current==null)return;
        var file=current.Find(id);if(file==null)return;
        try{
            using(var dialog=new Forms.SaveFileDialog{DereferenceLinks=false,FileName=file.Name,Title="保存手机发来的文件 · 只接收可信文件",OverwritePrompt=true,RestoreDirectory=true}){
                if(dialog.ShowDialog()!=Forms.DialogResult.OK||session!=current)return;
                await current.SaveToFile(file,dialog.FileName);
                send(new{type="savedFile",id});
            }
        }catch{Tip("未能保存，请确认剩余空间和分享状态");}
    }
    int configVersion;
    async void Configure(Dictionary<string,object> msg){
        int version=++configVersion;
        try{
        if(session!=null){Config("请结束当前分享再切换");return;}
        bool remote=(bool)msg["cloud"];
        string address=(string)msg["network"],server=((string)msg["url"]).Trim(),secret=((string)msg["secret"]).Trim();
        if(remote)address="";
        if(address!=""&&!LanAddress.List().Any(n=>n.IP.ToString()==address)){Config("请重新选择网络");return;}
        if(!remote){server=url;secret=key;}
        else{
            try{server=ShareSession.Origin(server);}catch{Config("请输入 HTTPS 域名，无需填写路径");return;}
            if(secret==""&&server==url)secret=key;
            if(!Regex.IsMatch(secret,@"^[A-Za-z0-9_.-]{32,256}$")){Config("请输入对应服务器的上传密钥，至少 32 位");return;}
        }
        if(remote){
            try{await ShareSession.CheckRelay(server,secret);}
            catch(UnauthorizedAccessException){if(version==configVersion)Config("上传密钥无效，原设置已保留");return;}
            catch{if(version==configVersion)Config("无法验证互传服务，请检查域名、HTTPS 证书和服务版本");return;}
        }
        if(version!=configVersion)return;
        if(session!=null){Config("请结束当前分享再切换");return;}
        var data=Encoding.UTF8.GetBytes(String.Join("\n",server,secret,address,remote?"relay":"local"));
        string temp=settings+".tmp";
        File.WriteAllBytes(temp,ProtectedData.Protect(data,null,DataProtectionScope.CurrentUser));
        if(File.Exists(settings))File.Replace(temp,settings,null);else File.Move(temp,settings);
        url=server;key=secret;network=address;cloud=remote;Config(remote?"已连接服务器，互传设置已保存":"互传设置已保存");
        }catch{if(version==configVersion)Config("互传设置保存失败，请重试");}
    }
    public bool Handle(string type,Dictionary<string,object> msg){
        if(test)return false;
        try{
            switch(type){
                case "pickFiles":
                    using(var dialog=new Forms.OpenFileDialog{Title="添加到互传",Multiselect=true,RestoreDirectory=true}){
                        if(dialog.ShowDialog()==Forms.DialogResult.OK)Add(dialog.FileNames.Select(ShareItem.Disk));
                    }break;
                case "pasteFiles":Paste();break;
                case "pictureVisibility":Pictures.SetVisible((bool)msg["active"],files,msg.ContainsKey("preview")&&(bool)msg["preview"]);break;
                case "pictureFolder":Pictures.OpenFolder();break;
                case "addScreenshot":{
                    var shot=Pictures.Find((string)msg["item"]);
                    if(shot!=null&&!files.Any(x=>x.FilePath==shot.FilePath)){
                        using(shot.Open()){}
                        Add(new[]{shot});
                    }
                    break;
                }
                case "deleteScreenshot":Pictures.Delete(Pictures.Find((string)msg["item"]),files);break;
                case "removeFile":if(session==null){files.RemoveAll(x=>x.Id==(string)msg["item"]);Stage();}break;
                case "share":Begin();break;
                case "endShare":End((bool)msg["clear"]);break;
                case "transferConfig":Config();break;
                case "setTransfer":Configure(msg);break;
                case "forgetServer":
                    if(session!=null){Config("请先结束分享");break;}
                    configVersion++;File.Delete(settings);cloud=false;network=url=key="";Config("已清除服务器配置");break;
                case "copyLink":
                    if(session!=null&&session.Link!=null){Forms.Clipboard.SetText(session.Link);Tip("已复制分享链接");}break;
                case "saveFile":Save((string)msg["item"]);break;
                default:return false;
            }
        }catch(Exception){Tip("操作失败，请检查文件或剪贴板是否可用");}
        finally{if(type=="pickFiles"||type=="saveFile")send(new{type="dialogClosed"});}
        return true;
    }
    public void Dispose(){
        configVersion++;tick.Stop();
        if(session!=null){session.Dispose();try{session.Revoked.Wait(1800);}catch{}session=null;}
    }
}
