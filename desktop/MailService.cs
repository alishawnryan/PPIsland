using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Net.Mail;
using System.Net.Sockets;
using System.Security.Authentication;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using MailKit;
using MailKit.Net.Imap;
using MailKit.Search;
using MailKit.Security;
using Microsoft.Identity.Client;
using MimeKit;
using MimeKit.Text;

internal sealed partial class MailService:IDisposable {
    internal sealed class Login {
        public string id,provider,address,credential,cache;
    }
    sealed class Account {
        internal Login login;
        internal readonly SemaphoreSlim serial=new SemaphoreSlim(1);
        internal readonly CancellationTokenSource cancel=new CancellationTokenSource();
        internal uint validity,last;
        internal bool saved,listening;
    }
    static readonly Dictionary<string,string> hosts=new Dictionary<string,string>{
        {"QQ","imap.qq.com"},{"Gmail","imap.gmail.com"},{"Outlook","outlook.office365.com"}
    };
    static readonly string[] scopes={"https://outlook.office.com/IMAP.AccessAsUser.All"};
    // The legacy .NET Framework host can default to TLS 1.0. Limit the change
    // to the two transports owned by this plugin, preserving certificate checks.
    internal const SslProtocols MailTls=SslProtocols.Tls12|SslProtocols.Tls13;
    sealed class IdentityTransport:IMsalHttpClientFactory {
        static readonly HttpClient client=new HttpClient(new HttpClientHandler{UseCookies=false,SslProtocols=MailTls});
        public HttpClient GetHttpClient(){return client;}
    }
    readonly string folder;
    readonly Action<object> send;
    readonly object sync=new object();
    readonly Dictionary<string,Account> accounts=new Dictionary<string,Account>();
    readonly Timer poll;
    internal Action<string,string,int> NewMail {get;set;}
    bool closed;
    static JavaScriptSerializer Json(){return new JavaScriptSerializer{MaxJsonLength=4194304};}
    internal MailService(string root,Action<object> publish){
        send=publish;
        folder=Path.Combine(root,"Mail");
        Directory.CreateDirectory(folder);
        foreach(var path in Directory.GetFiles(folder,"*.dat")){
            try{
                var bytes=ProtectedData.Unprotect(File.ReadAllBytes(path),null,DataProtectionScope.CurrentUser);
                var login=Json().Deserialize<Login>(Encoding.UTF8.GetString(bytes));
                if(!Valid(login)||path!=FileName(login))continue;
                accounts[login.id]=new Account{login=login,saved=true};RestoreCursor(accounts[login.id]);
            }catch{send(new{type="mailError",message="有邮箱无法解密，请重新添加。"});}
        }
        poll=new Timer(_=>SyncAll(false),null,30000,30000);
    }
    static bool Valid(Login a){
        Guid id,client;
        if(a==null||!Guid.TryParseExact(a.id,"N",out id)||String.IsNullOrWhiteSpace(a.provider)||!hosts.ContainsKey(a.provider)
            ||String.IsNullOrWhiteSpace(a.address)||a.address.Length>254||String.IsNullOrWhiteSpace(a.credential)||a.credential.Length>256)return false;
        try{if(new MailAddress(a.address).Address!=a.address||a.address.Any(Char.IsControl))return false;}catch{return false;}
        return a.provider=="Outlook"?Guid.TryParse(a.credential,out client)&&client!=Guid.Empty:!a.credential.Any(Char.IsControl);
    }
    string FileName(Login a){return Path.Combine(folder,a.id+".dat");}
    void Save(Login a){
        var data=ProtectedData.Protect(Encoding.UTF8.GetBytes(Json().Serialize(a)),null,DataProtectionScope.CurrentUser);
        var path=FileName(a);
        try{
            File.WriteAllBytes(path+".tmp",data);
            if(File.Exists(path))File.Replace(path+".tmp",path,null);else File.Move(path+".tmp",path);
        }finally{if(File.Exists(path+".tmp"))File.Delete(path+".tmp");}
    }
    internal static IPublicClientApplication Outlook(string client){
        return PublicClientApplicationBuilder.Create(client)
          .WithAuthority(AzureCloudInstance.AzurePublic,AadAuthorityAudience.AzureAdAndPersonalMicrosoftAccount)
          .WithHttpClientFactory(new IdentityTransport())
          .WithRedirectUri("http://localhost").Build();
    }
    static string OAuth(Login a,bool interactive,CancellationToken token){
        var app=Outlook(a.credential);
        var stored=a.cache;
        app.UserTokenCache.SetBeforeAccess(args=>{
            if(!String.IsNullOrEmpty(stored))args.TokenCache.DeserializeMsalV3(Convert.FromBase64String(stored));
        });
        app.UserTokenCache.SetAfterAccess(args=>{
            if(args.HasStateChanged)stored=Convert.ToBase64String(args.TokenCache.SerializeMsalV3());
        });
        AuthenticationResult result;
        if(interactive){
            result=app.AcquireTokenInteractive(scopes).WithLoginHint(a.address)
              .WithUseEmbeddedWebView(false).ExecuteAsync(token).GetAwaiter().GetResult();
        }else{
            var user=app.GetAccountsAsync().GetAwaiter().GetResult().FirstOrDefault();
            if(user==null)throw new InvalidOperationException();
            result=app.AcquireTokenSilent(scopes,user).ExecuteAsync(token).GetAwaiter().GetResult();
        }
        if(String.IsNullOrEmpty(stored))throw new InvalidOperationException();
        a.cache=stored;
        return result.AccessToken;
    }
    static string Value(Dictionary<string,object> m,string key){
        object v;return m.TryGetValue(key,out v)?(v as string??"").Trim():"";
    }
    internal void Initialize(){
        lock(sync)foreach(var a in accounts.Values)Announce(a);
        SyncAll(true);
    }
    void Announce(Account a){
        var l=a.login;
        send(new{type="mailAccount",account=l.id,service=l.provider,address=l.address});
    }
    void SyncAll(bool forced){
        lock(sync)foreach(var a in accounts.Values.Where(x=>x.saved&&(forced||!x.listening)))
            Queue(a,forced?"mailSync":"poll",0,0);
    }
    internal bool Handle(string type,Dictionary<string,object> m){
        if(type=="authMail"){
            var address=Value(m,"address");
            lock(sync){
                var match=accounts.Values.FirstOrDefault(x=>x.saved&&x.login.address.Equals(address,StringComparison.OrdinalIgnoreCase));
                if(match==null)send(new{type="authResult",request=Value(m,"request"),error=true,message="请先在邮箱板块连接此邮箱。"});
                else Queue(match,type,0,0,m);
            }
            return true;
        }
        if(type=="mailSync"){
            string id=Value(m,"account");
            if(id.Length==0)SyncAll(true);
            else lock(sync){
                Account a;
                if(accounts.TryGetValue(id,out a)&&a.saved)Queue(a,type,0,0);
            }
            return true;
        }
        if(type=="mailConnect"){
            var l=new Login{id=Guid.NewGuid().ToString("N"),provider=Value(m,"provider"),address=Value(m,"address"),credential=Value(m,"credential")};
            if(l.provider=="Gmail")l.credential=l.credential.Replace(" ","");
            if(!Valid(l)){
                send(new{type="mailError",connect=true,message="请检查邮箱地址和授权信息。Outlook 需要应用程序的客户端 ID。"});return true;
            }
            lock(sync){
                var old=accounts.Values.FirstOrDefault(x=>x.login.provider==l.provider&&x.login.address.Equals(l.address,StringComparison.OrdinalIgnoreCase));
                if(old!=null){send(new{type="mailError",connect=true,message="此邮箱已添加，重新授权请先移除本地连接。"});return true;}
                var a=new Account{login=l};accounts.Add(l.id,a);Queue(a,type,0,0);
            }
            return true;
        }
        if(type!="mailPage"&&type!="mailRemove"&&type!="mailRead"&&type!="mailSeen"&&type!="mailAll")return false;
        lock(sync){
            Account a;
            if(!accounts.TryGetValue(Value(m,"account"),out a)||!a.saved)return true;
            if(type=="mailPage"){Queue(a,type,0,0,m);return true;}
            if(type=="mailRemove"){
                try{File.Delete(FileName(a.login));}catch{send(new{type="mailError",message="本机移除失败，请重试。"});return true;}
                accounts.Remove(a.login.id);a.cancel.Cancel();
                try{File.Delete(CursorPath(a));}catch{}
                send(new{type="mailRemoved",account=a.login.id});return true;
            }
            uint uid,valid;
            if(!UInt32.TryParse(Value(m,"validity"),out valid)||valid==0)return true;
            if(!UInt32.TryParse(Value(m,"uid"),out uid)||uid==0)return true;
            Queue(a,type,valid,uid,m);
        }
        return true;
    }
    void Queue(Account a,string op,uint valid,uint uid,Dictionary<string,object> args=null){
        var msg=args??new Dictionary<string,object>();
        Action<string> error=message=>{
            if(op=="authMail")send(new{type="authResult",request=Value(msg,"request"),error=true,message});
            else send(new{type="mailError",account=a.login.id,op,box=Value(msg,"box"),folder=Value(msg,"folder"),uid=uid.ToString(),connect=op=="mailConnect",quiet=op=="poll"||op=="arrival",message});
        };
        bool background=op=="poll";
        if(closed||background&&a.serial.CurrentCount==0)return;
        var token=a.cancel.Token;
        Task.Run(async delegate{
            if(!await a.serial.WaitAsync(background?0:op=="arrival"?65000:30000)){
                if(!background&&!token.IsCancellationRequested)error("邮箱正在同步，请稍后重试。");
                return;
            }
            try{
                token.ThrowIfCancellationRequested();
                using(var cts=CancellationTokenSource.CreateLinkedTokenSource(token)){
                    cts.CancelAfter(op=="mailConnect"?180000:45000);
                    Work(a,op,valid,uid,msg,cts.Token);
                }
            }catch(Exception e){
                lock(sync){
                    if(closed||token.IsCancellationRequested)return;
                    bool connect=op=="mailConnect";
                    if(connect)accounts.Remove(a.login.id);
                    error(Failure(e,a.login.provider));
                }
            }finally{a.serial.Release();}
        });
    }
    // Never forward a server response, credential, address or token to the UI.
    internal static string Failure(Exception e,string provider){
        if(e is OperationCanceledException||e is TimeoutException)return "同步超时或已取消，请重试。";
        if(e is InvalidDataException||e is FolderNotFoundException)return "邮件或文件夹已变更，请刷新后重试。";
        if(e is SslHandshakeException||e is System.Security.Authentication.AuthenticationException)
            return "邮箱 TLS 握手失败，请检查系统时间、证书与网络。";
        if(e is MailKit.Security.AuthenticationException||e is ServiceNotAuthenticatedException){
            if(provider=="Gmail")return "Gmail 登录失败，请检查应用专用密码及 IMAP 权限。";
            if(provider=="QQ")return "QQ 邮箱登录失败，请检查 IMAP 开关与授权码。";
            return "Outlook 登录失败，请检查 IMAP 权限并重新授权。";
        }
        if(e is MsalUiRequiredException)return "微软登录已过期，请重新授权。";
        if(e is MsalException||e is InvalidOperationException&&provider=="Outlook")
            return "微软登录未完成，请核对客户端 ID、授权及网络。";
        if(e is ImapCommandException)return "邮箱拒绝了 IMAP 操作，请检查文件夹权限与服务开关。";
        if(e is UnauthorizedAccessException)return "无法写入本地邮箱目录，请检查权限。";
        if(e is FileNotFoundException||e is FileLoadException||e is BadImageFormatException)
            return "邮箱组件无法加载，请到插件广场更新或重新安装邮箱。";
        var socket=e.GetBaseException() as SocketException;
        if(socket!=null){
            if(socket.SocketErrorCode==SocketError.HostNotFound||socket.SocketErrorCode==SocketError.TryAgain)
                return "无法解析 "+hosts[provider]+"，请检查 DNS 或网络。";
            return "无法连接 "+hosts[provider]+" 的 993 端口，请检查网络。";
        }
        if(e is IOException||e is ImapProtocolException||e is ServiceNotConnectedException)
            return "邮箱同步中断，请刷新重试。";
        return "邮箱同步失败（"+e.GetType().Name+"），请刷新重试。";
    }
    internal static ImapClient OpenConnection(string provider,CancellationToken ct){
        // Retry one temporary connection failure before any login or write.
        for(int attempt=0;;attempt++){
            var imap=new ImapClient{Timeout=16000,SslProtocols=MailTls};
            try{
                imap.Connect(hosts[provider],993,SecureSocketOptions.SslOnConnect,ct);
                return imap;
            }catch(Exception e){
                imap.Dispose();
                ct.ThrowIfCancellationRequested();
                if(attempt!=0||e is SslHandshakeException||!(e is SocketException||e is IOException||e is TimeoutException))throw;
                Task.Delay(600,ct).GetAwaiter().GetResult();
            }
        }
    }
    void Work(Account a,string op,uint valid,uint uid,Dictionary<string,object> msg,CancellationToken ct){
        var l=a.login;
        bool connect=op=="mailConnect";
        var previous=l.cache;
        var bearer=l.provider=="Outlook"?OAuth(l,connect,ct):null;
        var imap=OpenConnection(l.provider,ct);
        bool listening=false;
        try{
            if(bearer!=null)imap.Authenticate(new SaslMechanismOAuth2(l.address,bearer),ct);
            else{
                imap.AuthenticationMechanisms.Remove("XOAUTH2");
                imap.AuthenticationMechanisms.Remove("OAUTHBEARER");
                imap.Authenticate(l.address,l.credential,ct);
            }
            if(!connect&&previous!=l.cache)lock(sync){ct.ThrowIfCancellationRequested();Save(l);}
            if(op=="mailPage")LoadPage(a,imap,msg,ct);
            else{
                var inbox=FindFolder(imap,Value(msg,"folder"),ct);
                bool write=op=="mailSeen"||op=="mailAll";
                inbox.Open(write?FolderAccess.ReadWrite:FolderAccess.ReadOnly,ct);
                if(valid!=0&&valid!=inbox.UidValidity)throw new InvalidDataException();
                if(write&&inbox.Access!=FolderAccess.ReadWrite)throw new InvalidDataException();
                if(op=="authMail"){
                    var result=LatestCode(inbox,Value(msg,"request"),ct);
                    ct.ThrowIfCancellationRequested();send(result);
                }else if(op=="mailRead"){
                    string body=ReadBody(inbox,new UniqueId(uid),ct);
                    ct.ThrowIfCancellationRequested();
                    send(new{type="mailBody",account=l.id,folder=inbox.FullName,validity=valid.ToString(),uid=uid.ToString(),body=body});
                }else{
                    if(op=="mailSeen"){
                        inbox.AddFlags(new UniqueId(uid),MessageFlags.Seen,true,ct);
                        send(new{type="mailFlag",account=l.id,folder=inbox.FullName,validity=valid.ToString(),uid=uid.ToString()});
                    }
                    if(op=="mailAll"){
                        if(inbox!=imap.Inbox)throw new InvalidDataException();
                        var ids=inbox.Search(SearchQuery.NotSeen,ct).Where(x=>x.Id<=uid).ToArray();
                        for(int i=0;i<ids.Length;i+=300)inbox.AddFlags(ids.Skip(i).Take(300).ToArray(),MessageFlags.Seen,true,ct);
                        send(new{type="mailFlag",all=true,account=l.id,folder=inbox.FullName,validity=valid.ToString(),uid=uid.ToString()});
                    }
                    if(inbox==imap.Inbox){
                        var summary=Snapshot(inbox,l.id,a.validity,a.last,ct);
                        lock(sync){
                            ct.ThrowIfCancellationRequested();
                            if(connect){Save(l);a.saved=true;Announce(a);}
                            CommitCursor(a,inbox.UidValidity,summary.last);
                            send(summary);
                            if(summary.freshCount>0&&NewMail!=null)NewMail(l.id,l.address,summary.freshCount);
                        }
                    }
                }
            }
            if((op=="poll"||op=="mailSync"||connect||op=="arrival")&&imap.Capabilities.Contains("IDLE")){
                lock(sync){
                    if(!closed&&!a.listening&&!a.cancel.IsCancellationRequested){
                        a.listening=listening=true;
                        Task.Run(()=>Listen(a,imap));
                    }
                }
            }
            if(!listening)try{imap.Disconnect(true,ct);}catch{}
        }finally{if(!listening)imap.Dispose();}
    }
    // Hand off the selected connection after the snapshot. Never issue other
    // commands while it is idling, or hold up interactive reads behind IDLE.
    internal static async Task<bool> WaitForChanges(ImapClient imap,CancellationToken stop){
        using(var done=CancellationTokenSource.CreateLinkedTokenSource(stop))
        using(var timeout=new CancellationTokenSource(TimeSpan.FromMinutes(5))){
            done.CancelAfter(TimeSpan.FromMinutes(4));
            bool changed=false;
            EventHandler<EventArgs> receive=(s,e)=>{changed=true;done.Cancel();};
            var inbox=imap.Inbox;
            inbox.CountChanged+=receive;
            try{
                await imap.IdleAsync(done.Token,timeout.Token).ConfigureAwait(false);
                return changed;
            }finally{inbox.CountChanged-=receive;}
        }
    }
    async Task Listen(Account a,ImapClient imap){
        bool refresh=false;
        try{
            refresh=await WaitForChanges(imap,a.cancel.Token).ConfigureAwait(false);
            using(var timeout=new CancellationTokenSource(2000)){
                try{await imap.DisconnectAsync(true,timeout.Token).ConfigureAwait(false);}catch{}
            }
        }catch(Exception){/* A lost IDLE session falls back to the sync timer. */}
        finally{
            imap.Dispose();
            lock(sync){
                a.listening=false;
                if(refresh&&!closed&&!a.cancel.IsCancellationRequested)Queue(a,"arrival",0,0);
            }
        }
    }
    internal class Batch {
        public string type="mailInbox",account,validity;
        public int unread,older,freshCount;
        public bool append;
        public string folder,box;
        public uint last;
        public List<object> rows=new List<object>();
    }
    static string Clean(string s,int n){
        if(String.IsNullOrEmpty(s))return "";
        return new string(s.Take(n).Where(c=>!Char.IsControl(c)||c=='\t'||c=='\n').ToArray());
    }
    internal static Batch Snapshot(IMailFolder inbox,string key,uint previous,uint last,CancellationToken ct){
        return Page(inbox,key,"inbox",previous,last,0,ct);
    }
    internal static Batch Page(IMailFolder inbox,string key,string box,uint previous,uint last,int end,CancellationToken ct){
        bool live=box=="inbox"&&end==0;
        int limit=end>0?Math.Min(inbox.Count,end):inbox.Count;
        var batch=new Batch{account=key,validity=inbox.UidValidity.ToString(),last=previous==inbox.UidValidity?last:0,
            folder=inbox.FullName,box=box,append=end>0,older=Math.Max(0,limit-30)};
        if(limit==0)return batch;
        if(live)batch.unread=inbox.Search(SearchQuery.NotSeen,ct).Count;
        var items=inbox.Fetch(batch.older,limit-1,MessageSummaryItems.Envelope|MessageSummaryItems.UniqueId|
                            MessageSummaryItems.InternalDate|MessageSummaryItems.Flags,ct);
        foreach(var item in items.OrderByDescending(x=>x.UniqueId.Id)){
            if(item.Envelope==null||!item.UniqueId.IsValid)continue;
            uint id=item.UniqueId.Id;
            batch.last=Math.Max(batch.last,id);
            var from=item.Envelope.From.Mailboxes.FirstOrDefault();
            bool seen=((item.Flags??MessageFlags.None)&MessageFlags.Seen)!=0;
            var date=item.InternalDate??item.Envelope.Date??DateTimeOffset.MinValue;
            bool fresh=live&&!seen&&previous==inbox.UidValidity&&id>last;
            if(fresh)batch.freshCount++;
            batch.rows.Add(new{uid=id.ToString(),from=Clean(from==null?"未知发件人":String.IsNullOrEmpty(from.Name)?from.Address:from.Name,180),
                address=Clean(from==null?"":from.Address,254),title=Clean(item.Envelope.Subject,400),read=seen,
                stamp=date.ToUnixTimeMilliseconds(),fresh=fresh});
        }
        return batch;
    }
    internal static string ReadBody(IMailFolder inbox,UniqueId id,CancellationToken ct){
        var item=inbox.Fetch(new[]{id},MessageSummaryItems.UniqueId|MessageSummaryItems.BodyStructure,ct).FirstOrDefault(m=>m.UniqueId==id);
        if(item==null)throw new InvalidDataException();
        var part=item.TextBody??item.HtmlBody;
        if(part==null)return "这封邮件没有可显示的文字正文。";
        if(part.Octets>2097152)return "正文大于 2 MB，请在邮箱客户端查看。";
        using(var content=inbox.GetBodyPart(id,part,ct)){
            var text=content as TextPart;
            if(text==null)return "请在邮箱客户端查看此邮件。";
            return Plain(text);
        }
    }
    internal static string Plain(TextPart text){
        var s=text.IsHtml?new HtmlToText().Convert(text.Text):text.Text;
        return Clean(s,60000).Trim()+(s.Length>60000?"\n… 正文已截断":"");
    }
    public void Dispose(){
        poll.Dispose();
        lock(sync){closed=true;foreach(var a in accounts.Values)a.cancel.Cancel();}
    }
}
