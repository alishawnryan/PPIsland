using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net.Http;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

// A receipt is the exact, signed catalogue which authorized this version of a package.
// Keep the old receipt with installed bytes so a later catalogue never breaks offline use.
internal sealed class PluginStore {
    internal const string Releases="https://github.com/alishawnryan/PPIsland/releases/";
    const int CatalogLimit=524288;
    internal sealed class Card {
        public string id,name,category,icon,keywords,summary,version,hash;
        public int size;
    }
    internal sealed class Catalog {
        public string product,version,wishEmail;
        public int api;
        public string[] defaults;
        public Card[] plugins;
    }
    sealed class Profile {
        public Dictionary<string,string> packages=new Dictionary<string,string>();
        public string[] enabled=new string[0];
        public bool chosen;
    }
    static readonly Regex Slug=new Regex(@"\A[a-z][a-z0-9-]{1,31}\z");
    static readonly Regex Digest=new Regex(@"\A[a-fA-F0-9]{64}\z");
    static readonly Regex VersionCode=new Regex(@"\A\d{1,5}\.\d{1,5}\.\d{1,5}\z");
    static readonly Encoding Utf8=new UTF8Encoding(false,true);
    static JavaScriptSerializer Json(){return new JavaScriptSerializer{MaxJsonLength=1024*1024};}
    readonly string root,profileFile,key;
    readonly Dictionary<string,Card> installed=new Dictionary<string,Card>();
    readonly Dictionary<string,Assembly> native=new Dictionary<string,Assembly>();
    readonly Dictionary<string,Dictionary<string,string>> fragments=new Dictionary<string,Dictionary<string,string>>();
    readonly Dictionary<string,string> modules=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
    readonly Dictionary<string,string> directories=new Dictionary<string,string>();
    Profile state=new Profile();
    byte[] signed;
    internal Catalog listing;
    internal string Problem="";
    internal readonly bool Legacy;
    readonly bool hadTools;
    internal bool First {get{return !state.chosen;}}
    internal bool Has(string id){return id!=null&&fragments.ContainsKey(id);}
    internal bool HasCapture {get{return Has("memory")||Has("translate")||Has("share");}}
    internal bool KeyEnabled(string name){
        if(name.StartsWith("slot",StringComparison.Ordinal))return Has("search");
        return name=="settings"||name=="screenshot"&&HasCapture||Has(name);
    }
    internal static string Resource(string name){
        using(var input=Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using(var reader=new StreamReader(input,Utf8))return reader.ReadToEnd();
    }
    internal PluginStore(string data,bool previous,string publicKey=null,bool maintenance=false){
        root=Path.Combine(data,"Plugins");Directory.CreateDirectory(root);
        profileFile=Path.Combine(root,"selection.json");key=publicKey??ReleaseUpdater.PublicKey();
        Legacy=previous&&!File.Exists(profileFile)&&!File.Exists(Path.Combine(root,"new-profile"));
        if(!previous&&!File.Exists(profileFile))Write(Path.Combine(root,"new-profile"),new byte[]{1});
        hadTools=Legacy&&(Directory.Exists(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"Memory"))||Directory.Exists(Path.Combine(data,"Memory")));
        listing=Json().Deserialize<Catalog>(Resource("catalog.json"));
        listing.version=ReleaseVersion.Number;
        if(File.Exists(profileFile))try{
            var p=Json().Deserialize<Profile>(Utf8.GetString(Read(profileFile,131072)));
            Require(p.packages!=null&&p.enabled!=null&&p.packages.Count<=200);state=p;
        }catch{Problem="插件配置无法读取，请重新选择。原有业务数据仍在本机。";}
        string cache=Path.Combine(root,"catalog.json");
        if(File.Exists(cache))try{
            var bytes=Read(cache,CatalogLimit);var cached=Verify(bytes,key);
            if(new Version(cached.version)>=new Version(listing.version)){listing=cached;signed=bytes;}
        }catch{Problem="缓存目录签名无效，请刷新官方目录。";}
        foreach(var pair in state.packages.ToArray()){
            try{
                Require(Slug.IsMatch(pair.Key)&&Digest.IsMatch(pair.Value));
                var entry=Verify(Read(PathFor(pair.Value,".json"),CatalogLimit),key).plugins.Single(p=>p.id==pair.Key&&p.hash==pair.Value);
                if(!maintenance&&state.enabled.Contains(pair.Key))Activate(entry);
                else Require(File.Exists(PathFor(entry.hash,".zip")));
                installed.Add(pair.Key,entry);
            }catch{
                state.packages.Remove(pair.Key);fragments.Remove(pair.Key);
                Problem="部分插件缺失或校验失败，已跳过。请在插件广场重新安装。";
            }
        }
        if(!maintenance)AppDomain.CurrentDomain.AssemblyResolve+=Resolve;
    }
    static void Require(bool ok){if(!ok)throw new InvalidDataException("Invalid official plugin package");}
    static byte[] Read(string path,int max){
        var info=new FileInfo(path);Require(info.Length>0&&info.Length<=max);
        return File.ReadAllBytes(path);
    }
    static string Hash(byte[] bytes){
        using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-","").ToLowerInvariant();
    }
    static void Write(string path,byte[] data){
        var tmp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
        try{
            File.WriteAllBytes(tmp,data);
            if(File.Exists(path))File.Replace(tmp,path,null);else File.Move(tmp,path);
        }finally{if(File.Exists(tmp))File.Delete(tmp);}
    }
    string PathFor(string hash,string ext){Require(Digest.IsMatch(hash));return Path.Combine(root,hash+ext);}
    internal static Catalog Verify(byte[] bytes,string publicKey){
        Require(bytes.Length>0&&bytes.Length<=CatalogLimit);
        var outer=Json().Deserialize<Dictionary<string,string>>(Utf8.GetString(bytes));
        var payload=Convert.FromBase64String(outer["payload"]);
        using(var rsa=RSA.Create()){
            rsa.FromXmlString(publicKey);
            Require(rsa.VerifyData(payload,Convert.FromBase64String(outer["signature"]),HashAlgorithmName.SHA256,RSASignaturePadding.Pkcs1));
        }
        var c=Json().Deserialize<Catalog>(Utf8.GetString(payload));
        Require(c.product=="PPIsland-plugins"&&c.api==1&&VersionCode.IsMatch(c.version)&&c.plugins!=null&&c.plugins.Length<=200);
        var ids=new HashSet<string>();
        foreach(var p in c.plugins){
            Require(Slug.IsMatch(p.id)&&ids.Add(p.id)&&VersionCode.IsMatch(p.version)&&p.size>0&&p.size<=32*1024*1024&&
                Digest.IsMatch(p.hash)&&!String.IsNullOrWhiteSpace(p.name)&&p.name.Length<=32&&p.summary.Length<=260);
        }
        Require(c.defaults!=null&&c.defaults.All(ids.Contains));
        return c;
    }
    internal static Dictionary<string,byte[]> Unpack(Card p,byte[] bytes){
        Require(bytes.Length==p.size&&Hash(bytes)==p.hash);
        var result=new Dictionary<string,byte[]>(StringComparer.OrdinalIgnoreCase);
        using(var zip=new ZipArchive(new MemoryStream(bytes),ZipArchiveMode.Read)){
            long total=0;Require(zip.Entries.Count<=100);
            foreach(var item in zip.Entries){
                string n=item.FullName;
                Require(Regex.IsMatch(n,@"\A[A-Za-z0-9][a-zA-Z0-9_.-]{0,100}\.(js|html|css|dll|exe|json|txt)\z")&&!result.ContainsKey(n));
                Require(!n.EndsWith(".exe",StringComparison.OrdinalIgnoreCase)||p.id=="music"&&n=="PlayerTransport.exe");
                Require(item.Length>=0&&item.Length<=24*1024*1024&&(total+=item.Length)<=64*1024*1024);
                var content=new byte[checked((int)item.Length)];
                using(var stream=item.Open()){
                    int pos=0;while(pos<content.Length){
                        int count=stream.Read(content,pos,content.Length-pos);Require(count>0);pos+=count;
                    }
                    Require(stream.ReadByte()==-1);
                }
                result.Add(n,content);
            }
        }
        Require(result.ContainsKey("plugin.json"));
        var metadata=Json().Deserialize<Dictionary<string,string>>(Utf8.GetString(result["plugin.json"]));
        Require(metadata["id"]==p.id&&metadata["version"]==p.version);
        return result;
    }
    void Activate(Card item){
        var content=Unpack(item,Read(PathFor(item.hash,".zip"),item.size));
        var text=new Dictionary<string,string>();
        string dir=PathFor(item.hash,".files");
        foreach(var pair in content){
            string name=pair.Key;
            if(name.EndsWith(".dll")||name.EndsWith(".exe")){
                Directory.CreateDirectory(dir);
                Require((File.GetAttributes(dir)&FileAttributes.ReparsePoint)==0);
                string path=Path.Combine(dir,name);
                if(File.Exists(path))Require((File.GetAttributes(path)&FileAttributes.ReparsePoint)==0);
                if(!File.Exists(path)||new FileInfo(path).Length!=pair.Value.Length||Hash(File.ReadAllBytes(path))!=Hash(pair.Value))Write(path,pair.Value);
                if(name.EndsWith(".dll"))modules[Path.GetFileNameWithoutExtension(name)]=path;
            }else text[name]=Utf8.GetString(pair.Value);
        }
        directories[item.id]=dir;fragments.Add(item.id,text);
    }
    Assembly Resolve(object sender,ResolveEventArgs e){
        string file;
        if(!modules.TryGetValue(new AssemblyName(e.Name).Name,out file))return null;
        return Assembly.LoadFrom(file);
    }
    internal string Folder(string id){return directories[id];}
    internal Type Find(string id,string type){
        if(!Has(id))throw new InvalidOperationException("Plugin not enabled");
        Assembly a;
        if(!native.TryGetValue(id,out a))native[id]=a=Assembly.LoadFrom(modules["PP."+id]);
        return a.GetType(type,true);
    }
    internal dynamic Create(string id,string type,params object[] args){
        return Activator.CreateInstance(Find(id,type),BindingFlags.NonPublic|BindingFlags.Public|BindingFlags.Instance,null,args,null);
    }
    internal string Compose(string source,string extension){
        var active=state.enabled.Where(Has).Distinct().ToArray();
        var info=new{active,legacy=Legacy,hadTools,first=First,problem=Problem,cards=active.Select(id=>new{id,name=installed[id].name})};
        string template=File.ReadAllText(Path.Combine(source,"island."+extension));
        template=template.Replace("/*@profile*/null",Json().Serialize(info));
        template=Regex.Replace(template,@"/\*@slot:([a-z0-9-]+):([a-z0-9-]+\.(?:js|css))\*/([\s\S]*?)/\*@end\*/",m=>{
            Dictionary<string,string> sections;string value;
            return fragments.TryGetValue(m.Groups[1].Value,out sections)&&sections.TryGetValue(m.Groups[2].Value,out value)?value:m.Groups[3].Value;
        });
        var extensions=new StringBuilder();
        foreach(string id in active){
            string content;
            if(fragments[id].TryGetValue("extension."+extension,out content))extensions.AppendLine(content);
        }
        return template.Replace("/*@extensions*/",extensions.ToString());
    }
    internal string PrepareUi(string source){
        string target=Path.Combine(root,"ui");Directory.CreateDirectory(target);
        Require((File.GetAttributes(target)&FileAttributes.ReparsePoint)==0);
        Write(Path.Combine(target,"index.html"),File.ReadAllBytes(Path.Combine(source,"index.html")));
        foreach(string ext in new[]{"js","css"})Write(Path.Combine(target,"island."+ext),Utf8.GetBytes(Compose(source,ext)));
        return target;
    }
    internal object Snapshot(string[] previous){
        return new{type="storeList",cards=listing.plugins.Concat(installed.Values.Where(i=>!listing.plugins.Any(p=>p.id==i.id))),
            defaults=listing.defaults,first=First,previous,problem=Problem,source=signed!=null,version=listing.version,
            installed=installed.Values.Select(p=>new{p.id,p.version,p.hash,enabled=Has(p.id)}),address=listing.wishEmail};
    }
    internal Func<string,int,CancellationToken,Task<byte[]>> Source=Download;
    internal static async Task<byte[]> Download(string suffix,int limit,CancellationToken token){
        using(var transport=new HttpClientHandler{AllowAutoRedirect=false,UseCookies=false,UseDefaultCredentials=false})
        using(var buffer=new MemoryStream()){
            await ReleaseUpdater.Fetch(transport,new Uri(Releases+suffix),buffer,limit,null,token);
            return buffer.ToArray();
        }
    }
    internal async Task Refresh(CancellationToken token){
        var raw=await Source("latest/download/PPIsland-plugins.json",CatalogLimit,token);
        var next=Verify(raw,key);
        Require(new Version(next.version)>=new Version(listing.version));
        Write(Path.Combine(root,"catalog.json"),raw);listing=next;signed=raw;
    }
    // Only update already installed modules required by this core release.
    // Fetch from the matching tag so an older installer never pulls future code.
    internal string[] RequiredUpdates(){
        if(First||Problem.Length!=0)return new string[0];
        return installed.Values.Where(p=>(p.id=="translate"||p.id=="mail")&&
            new Version(p.version)<new Version(0,7,1)).Select(p=>p.id).ToArray();
    }
    internal async Task MatchCore(Action<string> progress,CancellationToken token){
        string[] upgrades=RequiredUpdates();
        if(upgrades.Length==0)return;
        var raw=await Source("download/v"+ReleaseVersion.Number+"/PPIsland-plugins.json",CatalogLimit,token);
        var next=Verify(raw,key);
        Require(next.version==ReleaseVersion.Number&&upgrades.All(id=>next.plugins.Any(p=>p.id==id&&new Version(p.version)>=new Version(0,7,1))));
        listing=next;signed=raw;
        Write(Path.Combine(root,"catalog.json"),raw);
        await Apply(state.packages.Keys.ToArray(),state.enabled,upgrades,progress,token);
    }
    internal bool Busy {get;private set;}
    async Task Cache(Card card,CancellationToken token){
        string zip=PathFor(card.hash,".zip"),receipt=PathFor(card.hash,".json");
        byte[] bytes=null;
        if(File.Exists(zip)){
            try{bytes=await Task.Run(()=>Read(zip,card.size),token);}catch(InvalidDataException){}
            if(bytes!=null&&Hash(bytes)!=card.hash)bytes=null;
        }
        if(bytes==null)bytes=await Source("download/v"+listing.version+"/PPIsland-plugin-"+card.id+".zip",card.size,token);
        await Task.Run(()=>{
            Unpack(card,bytes);
            token.ThrowIfCancellationRequested();
            Write(zip,bytes);Write(receipt,signed);
        },token);
    }
    internal async Task FetchAll(Action<string> progress,CancellationToken token){
        if(Busy)throw new InvalidOperationException();
        Busy=true;
        try{
            await Refresh(token);
            int index=0;
            foreach(var card in listing.plugins){
                token.ThrowIfCancellationRequested();
                progress("获取 "+card.name+" · "+(++index)+" / "+listing.plugins.Length);
                await Cache(card,token);
            }
        }finally{Busy=false;}
    }
    internal async Task Apply(string[] wanted,string[] enabled,string[] upgrades,Action<string> progress,CancellationToken token){
        if(Busy)throw new InvalidOperationException();
        Busy=true;
        try{
            var next=new Profile{enabled=enabled.Distinct().ToArray(),chosen=true};
            Require(wanted.Length<=200&&enabled.All(wanted.Contains)&&wanted.All(id=>Slug.IsMatch(id)));
            if(signed==null&&wanted.Any(id=>!installed.ContainsKey(id)||upgrades.Contains(id))){
                progress("获取官方签名目录…");await Refresh(token);
            }
            foreach(string id in wanted.Distinct()){
                Card old,card;
                bool existing=installed.TryGetValue(id,out old);
                if(existing&&!upgrades.Contains(id)){
                    card=old;
                    if(enabled.Contains(id)&&!Has(id))await Task.Run(()=>Unpack(card,Read(PathFor(card.hash,".zip"),card.size)));
                }else{
                    card=listing.plugins.Single(p=>p.id==id);
                    Require(signed!=null&&(!existing||new Version(card.version)>=new Version(old.version)));
                    progress("正在下载 "+card.name+" · "+(next.packages.Count+1)+" / "+wanted.Length);
                    await Cache(card,token);
                }
                next.packages.Add(id,card.hash);
            }
            token.ThrowIfCancellationRequested();
            Write(profileFile,Utf8.GetBytes(Json().Serialize(next)));
            state=next;
            Cleanup();
        }finally{Busy=false;}
    }
    internal void Cleanup(){
        if(First||Problem.Length>0)return;
        // Only immutable files belonging to this store. Never touch accounts or plugin data.
        try{
            foreach(string path in Directory.GetFiles(root,"*.zip")){
                var hash=Path.GetFileNameWithoutExtension(path);
                if(!Digest.IsMatch(hash)||state.packages.ContainsValue(hash))continue;
                string dir=PathFor(hash,".files");
                try{
                    if(Directory.Exists(dir)&&(File.GetAttributes(dir)&FileAttributes.ReparsePoint)==0){
                        foreach(var file in Directory.GetFiles(dir)){
                            if(Path.GetExtension(file)==".dll"||Path.GetFileName(file)=="PlayerTransport.exe")File.Delete(file);
                        }
                        Directory.Delete(dir,false);
                    }
                    File.Delete(path);File.Delete(PathFor(hash,".json"));
                }catch(IOException){}catch(UnauthorizedAccessException){}
            }
        }catch{}
    }
    internal void Skip(){if(!First)return;state.chosen=true;Write(profileFile,Utf8.GetBytes(Json().Serialize(state)));}
}
