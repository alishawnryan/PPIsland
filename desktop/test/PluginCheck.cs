using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Interop;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

internal static class PluginCheck {
    static void Assert(bool ok,string note){if(!ok)throw new Exception(note);}
    static string artifacts,shell,data;
    static Task<byte[]> Local(string suffix,int max,CancellationToken token){
        token.ThrowIfCancellationRequested();
        byte[] bytes=File.ReadAllBytes(Path.Combine(artifacts,Path.GetFileName(suffix)));
        Assert(bytes.Length<=max,"size");return Task.FromResult(bytes);
    }
    static PluginStore Open(){
        var s=new PluginStore(data,false);
        if(Environment.GetEnvironmentVariable("PP_TEST_REMOTE")!="1")s.Source=Local;
        return s;
    }
    static async Task Migrate(){
        string previous=Path.Combine(artifacts,"..","v0.7.0");
        if(!File.Exists(Path.Combine(previous,"PPIsland-plugins.json")))return;
        string user=Path.Combine(data,"Upgrade");
        var old=PluginStore.Verify(File.ReadAllBytes(Path.Combine(previous,"PPIsland-plugins.json")),ReleaseUpdater.PublicKey());
        string dir=Path.Combine(user,"Plugins");Directory.CreateDirectory(dir);
        var files=new Dictionary<string,string>();
        foreach(var p in old.plugins.Where(i=>i.id=="mail"||i.id=="translate"||i.id=="home")){
            File.Copy(Path.Combine(previous,"PPIsland-plugin-"+p.id+".zip"),Path.Combine(dir,p.hash+".zip"));
            File.Copy(Path.Combine(previous,"PPIsland-plugins.json"),Path.Combine(dir,p.hash+".json"));
            files.Add(p.id,p.hash);
        }
        string profile=Path.Combine(dir,"selection.json");
        var json=new System.Web.Script.Serialization.JavaScriptSerializer();
        var original=json.Serialize(new{chosen=true,packages=files,enabled=new[]{"translate","home"}});
        File.WriteAllText(profile,original);
        var first=new PluginStore(user,true,null,true);
        first.Source=(path,limit,ct)=>{
            if(path.EndsWith("-translate.zip"))throw new IOException("offline");
            return Local(path,limit,ct);
        };
        bool interrupted=false;
        try{await first.MatchCore(_=>{},CancellationToken.None);}catch(IOException){interrupted=true;}
        Assert(interrupted&&File.ReadAllText(profile)==original,"upgrade interruption");
        var model=new PluginStore(user,true,null,true);
        model.Source=Local;
        await model.MatchCore(_=>{},CancellationToken.None);
        var migrated=new PluginStore(user,true);
        Assert(migrated.Has("translate")&&migrated.Has("home")&&!migrated.Has("mail")&&!migrated.Has("search")&&
            migrated.RequiredUpdates().Length==0&&migrated.Problem.Length==0,"upgrade changed active plugins");
        var s=File.ReadAllText(profile);
        Assert(s.Contains(files["home"])&&s.Contains("\"translate\",\"home\"")&&!s.Contains(files["mail"])&&!s.Contains(files["translate"]),"wrong upgrade set");
        Console.WriteLine("PASS 0.7.0 to "+ReleaseVersion.Number+" upgrade, selector, offline recovery, unchanged home and disabled mail");
    }
    static async Task Verify(){
        var model=Open();
        var none=new string[0];
        Assert(model.First&&!model.HasCapture&&!model.Has("music"),"empty");
        string fresh=File.ReadAllText(Path.Combine(model.PrepareUi(shell),"island.js"));
        Assert(!fresh.Contains("function fetchFolder")&&!fresh.Contains("function renderPrograms")&&!fresh.Contains("function translateText")&&!fresh.Contains("class DesktopLink"),"inactive code");
        Assert(!new PluginStore(data,true).Legacy,"fresh relaunch mistaken for upgrade");
        Assert(!AppDomain.CurrentDomain.GetAssemblies().Any(a=>a.GetName().Name.StartsWith("PP.")||a.GetName().Name=="MailKit"),"optional binaries loaded in empty core");
        await Migrate();
        var cancel=CancellationToken.None;
        await model.Refresh(cancel);
        var entries=model.listing.plugins;var ids=entries.Select(i=>i.id).ToArray();
        foreach(var p in entries){
            var bytes=File.ReadAllBytes(Path.Combine(artifacts,"PPIsland-plugin-"+p.id+".zip"));
            var content=PluginStore.Unpack(p,bytes);
            Assert(content.Count>=2,"empty "+p.id);
            bool rejected=false;
            try{bytes[20]^=4;PluginStore.Unpack(p,bytes);}catch(InvalidDataException){rejected=true;}
            Assert(rejected,"changed package");
        }
        var draft=PluginWindow.Draft(model.listing.wishEmail,"专注 & 学习","测试\n?cc=example");
        Assert(draft.StartsWith("mailto:"+model.listing.wishEmail+"?subject=")&&!draft.Contains("?cc=")&&draft.Contains("%26"),"draft");
        Console.WriteLine("PASS empty, signed catalogue, per-file rejection, wish draft (no email opened)");
        string[] preset=model.listing.defaults;
        Assert(String.Join(",",preset)=="home,music,share,search","preset");
        await model.Apply(preset,preset,none,s=>{},cancel);
        model=Open();
        Assert(preset.All(model.Has)&&!model.Has("mail")&&!model.KeyEnabled("translate")&&model.KeyEnabled("slot1"),"default");
        model.Source=(path,max,ct)=>{throw new IOException();};
        bool interrupted=false;
        try{await model.Apply(ids,ids,none,s=>{},cancel);}catch(IOException){interrupted=true;}
        model=Open();
        Assert(interrupted&&!model.Has("mail")&&preset.All(model.Has),"rollback");
        await model.FetchAll(s=>{},cancel);
        Assert(!Open().Has("mail"),"fetch should not activate");
        model.Source=(path,max,ct)=>{throw new Exception("downloaded twice");};
        await model.Apply(ids,ids,none,s=>{},cancel);
        model=Open();
        Assert(ids.All(model.Has),"activate all");
        Console.WriteLine("PASS default download, interrupted batch preserved state, nine signed archives");
        var host=await CoreWebView2Environment.CreateAsync(null,Path.Combine(data,"Browser"));
        using(var view=new WebView2()){
            var parent=new Window{Width=800,Height=630,ShowInTaskbar=false,ShowActivated=false,Opacity=0,Content=view,
                WindowStartupLocation=WindowStartupLocation.Manual,Left=-30000,Top=-30000};
            parent.Show();await view.EnsureCoreWebView2Async(host);
            var wv=view.CoreWebView2;
            string ui=model.PrepareUi(shell);
            wv.SetVirtualHostNameToFolderMapping("island.pp.local",ui,CoreWebView2HostResourceAccessKind.Deny);
            bool ready=false;
            wv.WebMessageReceived+=(s,e)=>{if(e.WebMessageAsJson.Contains("\"ready\""))ready=true;};
            wv.Navigate("https://island.pp.local/index.html");
            for(int i=0;i<80&&!ready;i++)await Task.Delay(100);
            Assert(ready&&await view.ExecuteScriptAsync("visibleModules.length")=="9","real webview");
            bool reboot=false;
            var prior=new PluginWindow(host,model,none,()=>{reboot=true;},()=>false){ShowInTaskbar=false,ShowActivated=false,Opacity=0,
                WindowStartupLocation=WindowStartupLocation.Manual,Left=-30000,Top=-30000};
            prior.Show();
            var browser=(WebView2)prior.Content;
            for(int i=0;i<90;i++){
                await Task.Delay(100);
                if(browser.CoreWebView2!=null&&await browser.ExecuteScriptAsync("document.querySelectorAll('.card').length")=="9")break;
            }
            Assert(await browser.ExecuteScriptAsync("document.querySelectorAll('.check[aria-checked=true]').length")=="9","store window");
            await browser.ExecuteScriptAsync("document.querySelector('.check').click();document.getElementById('apply').click()");
            for(int i=0;i<50&&!reboot;i++)await Task.Delay(60);
            Assert(reboot&&ids.Count(Open().Has)==8,"native selection round trip");
            prior.Close();
            Console.WriteLine("PASS native WebView2 island and store, all nine active");
            Action<object> send=msg=>{};
            dynamic mail=model.Create("mail","MailService",data,send);
            mail.NewMail=new Action<string,string,int>((a,b,n)=>{});mail.Initialize();mail.Dispose();
            dynamic transfer=model.Create("share","FileTransfers",data,send,true);
            transfer.Initialize();Assert(!(bool)transfer.IsSharing,"share");transfer.Dispose();
            dynamic mem=model.Create("memory","MemoryShelf",data,data,send);
            mem.Remember(new[]{ShareItem.Text("offline")});await (Task)mem.Pending;
            Assert(mem.Keys(false).Length==1,"memory");
            dynamic translator=model.Create("translate","Translator",data,send,null);translator.Status();
            using(var overlay=(System.Windows.Forms.Control)model.Create("translate","SnipTranslation",(object)translator,
                new Func<System.Drawing.Bitmap>(()=>new System.Drawing.Bitmap(1,1)),new Action(()=>{}),"fr")){
                Assert(overlay.Controls.Count>0,"screenshot plugin overlay");
            }
            translator.Dispose();
            dynamic auth=model.Create("auth","AuthCodes",data,send);
            Assert(auth!=null,"auth");
            dynamic search=model.Create("search","ProgramIndex",new WindowInteropHelper(parent).Handle,data,send,true);
            search.Dispose();
            dynamic weather=model.Create("home","Weather",send);weather.Dispose();
            Assert(model.Find("music","PlayerSession").GetMethod("OpenPlayer")!=null&&File.Exists(Path.Combine(model.Folder("music"),"PlayerTransport.exe")),"player worker");
            Console.WriteLine("PASS native service boundaries (isolated profile, no user credentials or playback)");
            parent.Close();
        }
        await model.Apply(ids,none,none,s=>{},cancel);
        model=Open();Assert(!ids.Any(model.Has)&&!model.HasCapture&&!model.KeyEnabled("search"),"disable");
        model.Source=(path,max,ct)=>{throw new Exception("offline re-enable attempted download");};
        await model.Apply(ids,new[]{"memory"},none,s=>{},cancel);
        model=Open();Assert(model.Has("memory")&&!model.Has("share"),"offline");
        await model.Apply(none,none,none,s=>{},cancel);
        model=Open();
        Assert(!ids.Any(model.Has)&&Directory.GetFiles(Path.Combine(data,"Memory"),"*.ppmem",SearchOption.AllDirectories).Length==1,"uninstall preserves user data");
        Console.WriteLine("PASS disable, offline enable and uninstall with history preserved");
    }
    [STAThread] public static int Main(string[] args){
        artifacts=args[0];shell=args[1];data=Path.Combine(args[2],"Profile");
        var app=new Application{ShutdownMode=ShutdownMode.OnExplicitShutdown};
        int code=1;
        app.Startup+=async(s,e)=>{
            try{await Verify();code=0;}catch(Exception ex){Console.WriteLine(ex);}
            finally{app.Shutdown();}
        };
        app.Run();return code;
    }
}
