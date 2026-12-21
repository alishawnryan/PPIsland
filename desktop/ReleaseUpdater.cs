using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Microsoft.Win32.SafeHandles;

internal sealed class ReleaseUpdater:IDisposable {
    const string Repo="alishawnryan/PPIsland";
    const string Home="https://github.com/"+Repo;
    const string SetupName="PPIsland-Setup-x64.exe";
    const int ManifestLimit=32768;
    internal static readonly Uri ManifestUrl=new Uri(Home+"/releases/latest/download/PPIsland-update.json");
    sealed class Signed {
        public string payload {get;set;}
        public string signature {get;set;}
    }
    internal sealed class Manifest {
        public string product {get;set;}
        public string repository {get;set;}
        public string version {get;set;}
        public string sha256 {get;set;}
        public string notes {get;set;}
        public long length {get;set;}
        internal bool NewerThan(string value){return new Version(version)>new Version(value);}
        internal Uri SetupUrl{get{return new Uri(Home+"/releases/download/v"+version+"/"+SetupName);}}
    }
    internal static string PublicKey(){
        using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("update-public.xml"))
        using(var reader=new StreamReader(stream))return reader.ReadToEnd();
    }
    static void Require(bool valid){if(!valid)throw new InvalidDataException("Update validation failed.");}
    internal static Manifest ReadManifest(byte[] bytes,string trustedKey){
        Require(bytes!=null&&bytes.Length>0&&bytes.Length<=ManifestLimit);
        try{
            var json=new JavaScriptSerializer{MaxJsonLength=ManifestLimit,RecursionLimit=6};
            var wrapper=json.Deserialize<Signed>(Encoding.UTF8.GetString(bytes));
            Require(wrapper!=null&&!String.IsNullOrEmpty(wrapper.payload)&&!String.IsNullOrEmpty(wrapper.signature));
            var signed=Convert.FromBase64String(wrapper.payload);
            var signature=Convert.FromBase64String(wrapper.signature);
            using(var rsa=new RSACng()){
                rsa.FromXmlString(trustedKey);
                Require(rsa.VerifyData(signed,signature,HashAlgorithmName.SHA256,RSASignaturePadding.Pkcs1));
            }
            var data=json.Deserialize<Manifest>(Encoding.UTF8.GetString(signed));
            Version version;
            Require(data!=null&&data.product=="PPIsland-x64"&&data.repository==Repo);
            Require(Version.TryParse(data.version,out version)&&version.Build>=0&&version.Revision<0&&version.ToString(3)==data.version&&
                version.Major<65535&&version.Minor<65535&&version.Build<65535);
            Require(data.length>0&&data.length<=64L*1024*1024&&Regex.IsMatch(data.sha256??"",@"\A[0-9a-fA-F]{64}\z")&&(data.notes??"").Length<=4000);
            return data;
        }catch(ArgumentException ex){throw new InvalidDataException("Invalid release format",ex);}
        catch(FormatException ex){throw new InvalidDataException("Invalid release encoding",ex);}
        catch(InvalidOperationException ex){throw new InvalidDataException("Invalid release data",ex);}
    }
    internal static void CheckFile(Stream source,Manifest release){
        Require(source.Length==release.length);
        source.Position=0;
        using(var hash=SHA256.Create()){
            string digest=BitConverter.ToString(hash.ComputeHash(source)).Replace("-","");
            Require(String.Equals(digest,release.sha256,StringComparison.OrdinalIgnoreCase));
        }
    }
    internal static void CheckVersion(string file,Manifest release){
        var name=AssemblyName.GetAssemblyName(file);
        Require(name.Version.ToString()==release.version+".0");
    }
    // .NET Framework rejects the colon in an NTFS alternate data stream path.
    // Keep Windows' Internet zone marker on the downloaded installer.
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true,ExactSpelling=true)]
    static extern SafeFileHandle CreateFileW(string name,uint access,uint share,IntPtr security,
        FileMode disposition,uint flags,IntPtr template);
    internal static void MarkDownload(string path,Manifest release){
        byte[] data=Encoding.ASCII.GetBytes("[ZoneTransfer]\r\nZoneId=3\r\nHostUrl="+release.SetupUrl.AbsoluteUri+"\r\n");
        using(var handle=CreateFileW(path+":Zone.Identifier",0x40000000,0,IntPtr.Zero,FileMode.Create,0x80,IntPtr.Zero)){
            if(handle.IsInvalid)throw new IOException("Cannot set download origin.",new Win32Exception(Marshal.GetLastWin32Error()));
            using(var output=new FileStream(handle,FileAccess.Write)){
                output.Write(data,0,data.Length);
                output.Flush(true);
            }
        }
    }
    static bool Trusted(Uri uri){
        return uri.IsAbsoluteUri&&uri.Scheme=="https"&&uri.Port==443&&uri.UserInfo.Length==0&&
            (uri.Host=="github.com"&&uri.AbsolutePath.StartsWith("/"+Repo+"/releases/",StringComparison.Ordinal)||
             uri.Host=="release-assets.githubusercontent.com"||uri.Host=="objects.githubusercontent.com");
    }
    internal static async Task Fetch(HttpMessageHandler transport,Uri url,Stream target,long maximum,Action<int> progress,CancellationToken ct){
        using(var client=new HttpClient(transport,false)){
            client.Timeout=Timeout.InfiniteTimeSpan;
            client.DefaultRequestHeaders.UserAgent.ParseAdd("PPIsland/"+ReleaseVersion.Number);
            client.DefaultRequestHeaders.CacheControl=new System.Net.Http.Headers.CacheControlHeaderValue{NoCache=true};
            for(int i=0;i<6;i++){
                ct.ThrowIfCancellationRequested();
                Require(Trusted(url));
                using(var response=await client.GetAsync(url,HttpCompletionOption.ResponseHeadersRead,ct).ConfigureAwait(false)){
                    var redirect=response.Headers.Location;
                    if((int)response.StatusCode/100==3&&redirect!=null){url=new Uri(url,redirect);continue;}
                    if(response.StatusCode==HttpStatusCode.NotFound)throw new FileNotFoundException("Release not found");
                    response.EnsureSuccessStatusCode();
                    Require(response.StatusCode==HttpStatusCode.OK&&response.Content.Headers.ContentLength.GetValueOrDefault()<=maximum);
                    long count=0;int shown=-1;
                    var buffer=new byte[65536];
                    using(var input=await response.Content.ReadAsStreamAsync().ConfigureAwait(false))
                    using(ct.Register(()=>input.Dispose())){
                        int n;
                        while((n=await input.ReadAsync(buffer,0,buffer.Length,ct).ConfigureAwait(false))>0){
                            count+=n;Require(count<=maximum);
                            target.Write(buffer,0,n);
                            int pct=(int)(count*100/maximum);
                            if(progress!=null&&pct!=shown){progress(pct);shown=pct;}
                        }
                    }
                    ct.ThrowIfCancellationRequested();
                    return;
                }
            }
            throw new InvalidDataException("Too many redirects");
        }
    }

    readonly Action<object> post;
    readonly Action done;
    readonly string root;
    readonly object gate=new object();
    CancellationTokenSource running;
    Manifest offer;
    string state="idle",note="",file;
    int percent;
    bool disposed,handedOff;
    internal ReleaseUpdater(string data,Action<object> send,Action finished){
        root=Path.Combine(data,"Updates");post=send;done=finished;
        // Remove only old downloads created by this updater, never a user directory.
        try{
            if(!Directory.Exists(root)||(File.GetAttributes(root)&FileAttributes.ReparsePoint)!=0)return;
            foreach(var dir in Directory.GetDirectories(root)){
                Guid id;
                if(!Guid.TryParseExact(Path.GetFileName(dir),"N",out id)||(File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0)continue;
                string item=Path.Combine(dir,SetupName);
                if(File.Exists(item)&&File.GetLastWriteTimeUtc(item)<DateTime.UtcNow.AddHours(-1))Remove(item);
            }
        }catch(IOException){}catch(UnauthorizedAccessException){}
    }
    static void Remove(string path){
        if(path==null)return;
        try{File.Delete(path);Directory.Delete(Path.GetDirectoryName(path));}catch(IOException){}catch(UnauthorizedAccessException){}
    }
    void Show(string phase,string message="",int value=0){
        lock(gate){
            if(disposed)return;
            state=phase;note=message;percent=value;
            post(new{type="updateState",state,current=ReleaseVersion.Number,version=offer==null?"":offer.version,
                notes=offer==null?"":offer.notes,length=offer==null?0:offer.length,percent,message=note});
        }
    }
    internal bool Handle(string type){
        if(type=="updateWebsite"){
            try{Process.Start(new ProcessStartInfo(Home+"/releases/latest"){UseShellExecute=true});}catch{Show(state,"无法打开浏览器，请检查默认浏览器。");}
            return true;
        }
        lock(gate){
            if(disposed)return false;
            if(type=="updateStatus"){Show(state,note,percent);return true;}
            if(type=="updateCancel"){if(running!=null&&state!="installing")running.Cancel();return true;}
            if(type!="updateCheck"&&type!="updateDownload"&&type!="updateInstall")return false;
            if(running!=null||handedOff)return true;
            if(type=="updateDownload"&&(state!="available"||offer==null))return true;
            if(type=="updateInstall"&&(state!="ready"||file==null||offer==null))return true;
            running=new CancellationTokenSource();
            running.CancelAfter(type=="updateDownload"?180000:30000);
            if(type=="updateCheck"){offer=null;Remove(file);file=null;}
            Show(type=="updateCheck"?"checking":type=="updateDownload"?"downloading":"installing");
            var token=running.Token;
            Task.Run(()=>Work(type,token));
            return true;
        }
    }
    async Task Work(string type,CancellationToken ct){
        string result="error",reason="",temporary=null;
        try{
            using(var handler=new HttpClientHandler{AllowAutoRedirect=false,UseCookies=false,UseDefaultCredentials=false}){
                if(type=="updateCheck"){
                    using(var stream=new MemoryStream()){
                        await Fetch(handler,ManifestUrl,stream,ManifestLimit,null,ct);
                        var manifest=ReadManifest(stream.ToArray(),PublicKey());
                        if(manifest.NewerThan(ReleaseVersion.Number)){
                            lock(gate)offer=manifest;
                            result="available";
                        }else result="latest";
                    }
                }else if(type=="updateDownload"){
                    Require(offer.NewerThan(ReleaseVersion.Number));
                    var dir=Path.Combine(root,Guid.NewGuid().ToString("N"));
                    Directory.CreateDirectory(dir);
                    temporary=Path.Combine(dir,SetupName);
                    using(var stream=new FileStream(temporary,FileMode.CreateNew,FileAccess.ReadWrite,FileShare.None)){
                        await Fetch(handler,offer.SetupUrl,stream,offer.length,p=>Show("downloading","",p),ct);
                        stream.Flush(true);
                        CheckFile(stream,offer);
                    }
                    CheckVersion(temporary,offer);
                    try{MarkDownload(temporary,offer);}
                    catch(IOException){reason="无法保存 Windows 来源标记，已停止安装。请从发布页手动下载。";return;}
                    ct.ThrowIfCancellationRequested();
                    lock(gate){file=temporary;temporary=null;}
                    result="ready";
                }else{
                    Require(offer.NewerThan(ReleaseVersion.Number));
                    using(var stream=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.Read)){
                        CheckFile(stream,offer);CheckVersion(file,offer);
                        Launch(file);
                    }
                    lock(gate)handedOff=true;
                    result="installing";
                    done();
                }
            }
        }catch(Exception e){
            if(ct.IsCancellationRequested&&type!="updateInstall"){
                result=offer==null?"idle":"available";reason="已取消或连接超时，可重新尝试。";
            }else if(e is InvalidDataException||e is CryptographicException||e is BadImageFormatException){
                reason="更新签名或文件校验失败，已停止安装。";
            }else if(e is FileNotFoundException&&type!="updateInstall"){
                reason="暂未找到正式版更新文件，请稍后重试。";
            }else if(type=="updateInstall"){
                result="ready";reason=e is Win32Exception&&((Win32Exception)e).NativeErrorCode==1223?"已取消安装。":"安装器尚未就绪，请关闭其他安装窗口，或从发布页手动更新。";
            }else if(e is UnauthorizedAccessException||e is IOException&&type=="updateDownload"){
                reason="无法保存下载，请检查网络和本地目录后重试。";
            }else reason="无法连接 GitHub，请稍后重试。";
        }finally{
            Remove(temporary);
            lock(gate){
                running.Dispose();running=null;
                if(!handedOff&&(disposed||result=="error")){Remove(file);file=null;}
                Show(result,reason);
            }
        }
    }
    static void Launch(string path){
        string nonce=Guid.NewGuid().ToString("N");
        using(var ready=new EventWaitHandle(false,EventResetMode.AutoReset,@"Local\PPIsland.Update."+nonce))
        using(var current=Process.GetCurrentProcess())
        using(var installer=Process.Start(new ProcessStartInfo(path,"--apply-update "+current.Id+" "+nonce){
            UseShellExecute=true,WorkingDirectory=Path.GetDirectoryName(path)})){
            if(installer==null)throw new InvalidOperationException();
            for(int i=0;i<150;i++){
                if(ready.WaitOne(100))return;
                if(installer.HasExited)break;
            }
            throw new InvalidOperationException("Installer handshake failed");
        }
    }
    public void Dispose(){
        lock(gate){
            disposed=true;
            if(running!=null){if(state!="installing")running.Cancel();}
            else if(!handedOff)Remove(file);
        }
    }
}
