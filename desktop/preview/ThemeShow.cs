using System;
using System.Collections.Generic;
using System.IO;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Media;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

// Small standalone viewer. There is no installer, startup entry, tray host,
// general desktop bridge or connection to the installed PP Island profile.
internal static class Island {
    public static void Log(string name, Exception issue) {
        System.Diagnostics.Debug.WriteLine(name+": "+issue.GetType().Name);
    }
}

internal sealed class ThemeShow:Window {
    const string Origin="https://preview.pp.local/index.html";
    readonly WebView2 view=new WebView2();
    readonly JavaScriptSerializer json=new JavaScriptSerializer();
    readonly DispatcherTimer timer=new DispatcherTimer {Interval=TimeSpan.FromSeconds(1)};
    readonly bool checking;
    PlayerSession player;
    int generation,elapsed;
    bool ready,finished,probing;
    [STAThread]
    public static int Main(string[] args) {
        bool check=Array.IndexOf(args,"--check")>=0;
        var app=new Application{ShutdownMode=ShutdownMode.OnExplicitShutdown};
        var window=new ThemeShow(check);
        return app.Run(window);
    }
    ThemeShow(bool check){
        checking=check;
        Title="PP 灵动岛   ·   冰镜与追光   /   主题体验";
        Background=new SolidColorBrush(Color.FromRgb(9,24,45));
        Width=Math.Min(1152,SystemParameters.WorkArea.Width*.94);
        Height=Math.Min(820,SystemParameters.WorkArea.Height*.94);
        MinWidth=690;MinHeight=550;WindowStartupLocation=WindowStartupLocation.CenterScreen;
        if(checking){ShowInTaskbar=false;ShowActivated=false;Opacity=0;}
        Content=view;
        Loaded+=async (s,e)=>{
            try{
                var folder=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "PPIsland-ThemePreview",checking?"TestProfile":"WebView");
                var env=await CoreWebView2Environment.CreateAsync(null,folder);
                await view.EnsureCoreWebView2Async(env);
                var core=view.CoreWebView2;
                core.Settings.AreDefaultContextMenusEnabled=false;
                core.Settings.AreDevToolsEnabled=false;
                core.Settings.AreHostObjectsAllowed=false;
                core.SetVirtualHostNameToFolderMapping("preview.pp.local",
                    Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"ui"),CoreWebView2HostResourceAccessKind.Deny);
                core.NewWindowRequested+=(o,a)=>a.Handled=true;
                core.NavigationStarting+=(o,a)=>{
                    if(a.Uri!=Origin){a.Cancel=true;return;}
                    Disconnect();ready=false;
                };
                core.WebMessageReceived+=Receive;
                core.ProcessFailed+=(o,a)=>{if(a.ProcessFailedKind==CoreWebView2ProcessFailedKind.BrowserProcessExited)Exit(6);};
                timer.Tick+=Tick;
                timer.Start();
                core.Navigate(Origin);
            }catch(Exception ex){
                Island.Log("preview",ex);
                if(!checking)MessageBox.Show("无法加载主题预览，请检查 Microsoft Edge WebView2 运行时。","PP 灵动岛");
                Exit(4);
            }
        };
        Closed+=(s,e)=>Exit(0);
    }
    void Exit(int status){
        if(finished)return;
        finished=true;timer.Stop();Disconnect();view.Dispose();
        Application.Current.Shutdown(status);
    }
    void Disconnect(){
        generation++;
        if(player!=null){player.Dispose();player=null;}
    }
    async void Tick(object sender,EventArgs e){
        if(player!=null)player.Health();
        if(!checking||finished)return;
        if(++elapsed>17){Exit(!ready?8:player==null?9:10);return;}
        if(!ready||probing)return;
        probing=true;
        try{
            if(player==null){
                ready=false;
                await view.ExecuteScriptAsync("document.getElementById('duoConnect').click()");
            }else{
                var state=await view.ExecuteScriptAsync(
                    "!!(document.getElementById('songLike').getAttribute('aria-pressed') && !document.getElementById('songLike').disabled && document.querySelector('#nav button[aria-current=true]'))");
                if(state=="true")Exit(0);
            }
        }catch{if(!finished)Exit(7);}
        finally{probing=false;}
    }
    void Send(int identity,object data){
        if(Dispatcher.HasShutdownStarted)return;
        Dispatcher.BeginInvoke(new Action(()=>{
            if(finished||identity!=generation||view.CoreWebView2==null||view.CoreWebView2.Source!=Origin)return;
            try{view.CoreWebView2.PostWebMessageAsJson(json.Serialize(data));}
            catch(Exception ex){Island.Log("message",ex);}
        }));
    }
    static string Text(Dictionary<string,object> data,string key){
        object value;
        return data.TryGetValue(key,out value)?value as string:null;
    }
    void Receive(object sender,CoreWebView2WebMessageReceivedEventArgs e){
        if(e.Source!=Origin||finished||e.WebMessageAsJson.Length>4096)return;
        try{
            var d=json.Deserialize<Dictionary<string,object>>(e.WebMessageAsJson);
            string type=Text(d,"type");
            if(type=="ready"){ready=true;return;}
            if(type=="connect"&&player==null){
                int identity=generation;
                player=new PlayerSession(msg=>Send(identity,msg),checking);
                return;
            }
            if(player==null||!d.ContainsKey("id"))return;
            int id=Convert.ToInt32(d["id"]);
            if(id<=0)return;
            if(checking){Send(generation,new {type="reply",id,ok=false});return;}
            if(type=="lyrics"){player.Lyrics(id,Text(d,"trackId"));return;}
            if(type!="control")return;
            string action=Text(d,"action"),title=Text(d,"title");
            if(String.IsNullOrEmpty(title)||title.Length>1000)return;
            switch(action){
                case "play":case "pause":case "prev":case "next":
                case "seek":case "like":case "unlike":
                    double ratio=action=="seek"?Convert.ToDouble(d["ratio"]):0;
                    player.Control(id,action,title,ratio,Text(d,"heartToken"));break;
            }
        }catch(Exception ex){Island.Log("request",ex);}
    }
}
