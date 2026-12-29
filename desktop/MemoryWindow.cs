using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using System.Web.Script.Serialization;
using System.Windows;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

// A separate on-demand view, never part of the topmost hit-test rectangle.
// No translator, launcher, filesystem or account bridge from the island is exposed here.
internal sealed class MemoryWindow:Window {
    readonly MemoryShelf shelf;
    readonly WebView2 browser=new WebView2{AllowExternalDrop=false};
    readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=48*1024*1024};
    bool closed,ready;
    string focus,skin;
    public MemoryWindow(CoreWebView2Environment env,MemoryShelf library,string selection,string style){
        shelf=library;focus=selection;skin=style;
        Title="记忆  ·  PP 灵动岛";Width=1000;Height=680;MinWidth=600;MinHeight=410;
        WindowStartupLocation=WindowStartupLocation.CenterScreen;Content=browser;
        browser.DefaultBackgroundColor=System.Drawing.Color.FromArgb(23,23,32);
        Closed+=(s,e)=>{closed=true;shelf.Changed-=Refresh;browser.Dispose();};
        Loaded+=async(s,e)=>{
            try{
                await browser.EnsureCoreWebView2Async(env);
                if(closed)return;
                var core=browser.CoreWebView2;
                core.Settings.AreDevToolsEnabled=false;core.Settings.AreHostObjectsAllowed=false;
                core.Settings.AreDefaultContextMenusEnabled=false;core.Settings.IsStatusBarEnabled=false;
                core.Settings.IsGeneralAutofillEnabled=false;core.Settings.IsPasswordAutosaveEnabled=false;
                core.NavigationStarting+=(o,a)=>{if(ready||a.Uri!="about:blank"&&!a.Uri.StartsWith("data:text/html",StringComparison.Ordinal))a.Cancel=true;};
                core.PermissionRequested+=(o,a)=>a.State=CoreWebView2PermissionState.Deny;
                core.NewWindowRequested+=(o,a)=>a.Handled=true;
                core.DownloadStarting+=(o,a)=>a.Cancel=true;
                core.WebMessageReceived+=Receive;
                shelf.Changed+=Refresh;
                using(var r=new StreamReader(Assembly.GetExecutingAssembly().GetManifestResourceStream("memory.html")))core.NavigateToString(r.ReadToEnd());
            }catch{if(!closed){MessageBox.Show(this,"记忆窗口加载失败，请重新打开。","PP 灵动岛");Close();}}
        };
    }
    public void SelectItem(string id,string style){
        focus=id;skin=style;if(WindowState==WindowState.Minimized)WindowState=WindowState.Normal;Activate();ShowSelection();
    }
    void ShowSelection(){Post(new{type="memoryFocus",id=focus,skin,folder=shelf.Root,fallback=shelf.Fallback});}
    void Refresh(){
        if(!Dispatcher.CheckAccess()){
            if(!Dispatcher.HasShutdownStarted)Dispatcher.BeginInvoke(new Action(Refresh));
            return;
        }
        Post(new{type="memoryChanged"});
    }
    void Post(object value){
        if(closed||!ready)return;
        try{browser.CoreWebView2.PostWebMessageAsJson(json.Serialize(value));}catch{}
    }
    void Receive(object sender,CoreWebView2WebMessageReceivedEventArgs e){
        if(closed||e.Source!="about:blank")return;
        try{
            string raw=e.WebMessageAsJson;if(raw.Length>800)return;
            var m=json.Deserialize<Dictionary<string,object>>(raw);
            var type=(string)m["type"];
            if(type=="memoryReady"){ready=true;ShowSelection();return;}
            if(ready)shelf.Command(type,m,Post,true);
        }catch{}
    }
}
