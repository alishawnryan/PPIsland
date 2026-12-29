using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

internal sealed class PluginWindow:Window {
    readonly WebView2 browser=new WebView2{AllowExternalDrop=false};
    readonly JavaScriptSerializer json=new JavaScriptSerializer();
    readonly PluginStore store;
    readonly Action restart;
    readonly Func<bool> inUse;
    readonly string[] previous;
    CancellationTokenSource pending;
    bool closed,ready,glass;
    internal void SetGlass(bool value){
        glass=value;Post(new{type="storeTheme",liquid=glass});
    }
    public PluginWindow(CoreWebView2Environment env,PluginStore model,string[] prior,Action reload,Func<bool> active){
        store=model;restart=reload;inUse=active;
        previous=store.Legacy?prior.Where(id=>model.listing.plugins.Any(p=>p.id==id)).ToArray():new string[0];
        Title="插件广场  ·  PP 灵动岛";Width=Math.Min(992,SystemParameters.WorkArea.Width);Height=Math.Min(768,SystemParameters.WorkArea.Height);MinWidth=665;MinHeight=505;
        WindowStartupLocation=WindowStartupLocation.CenterScreen;Content=browser;
        browser.DefaultBackgroundColor=System.Drawing.Color.FromArgb(21,21,30);
        Closed+=(s,e)=>{closed=true;if(pending!=null)pending.Cancel();browser.Dispose();};
        Loaded+=async(s,e)=>{
            try{
                await browser.EnsureCoreWebView2Async(env);if(closed)return;
                var core=browser.CoreWebView2;
                core.Settings.AreDevToolsEnabled=false;core.Settings.AreHostObjectsAllowed=false;
                core.Settings.AreDefaultContextMenusEnabled=false;core.Settings.IsStatusBarEnabled=false;
                core.Settings.IsGeneralAutofillEnabled=false;core.Settings.IsPasswordAutosaveEnabled=false;
                core.NavigationStarting+=(o,a)=>{if(ready||a.Uri!="about:blank"&&!a.Uri.StartsWith("data:text/html",StringComparison.Ordinal))a.Cancel=true;};
                core.PermissionRequested+=(o,a)=>a.State=CoreWebView2PermissionState.Deny;
                core.NewWindowRequested+=(o,a)=>a.Handled=true;
                core.DownloadStarting+=(o,a)=>a.Cancel=true;
                core.WebMessageReceived+=Receive;
                core.NavigateToString(PluginStore.Resource("plugins.html"));
            }catch{if(!closed){MessageBox.Show(this,"插件广场加载失败，请重新打开。","PP 灵动岛");Close();}}
        };
    }
    void Post(object msg){
        if(ready&&!closed)try{browser.CoreWebView2.PostWebMessageAsJson(json.Serialize(msg));}catch{}
    }
    void Note(string message,bool busy=false){Post(new{type="storeNote",message,busy});}
    static string[] Ids(Dictionary<string,object> data,string name){
        return ((IEnumerable)data[name]).Cast<string>().Distinct().ToArray();
    }
    internal static string Draft(string email,string name,string detail){
        name=name.Trim();detail=detail.Trim();
        if(!Regex.IsMatch(email,@"\A[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[A-Za-z]{2,}\z")||
            name.Any(Char.IsControl)||name.Length<1||name.Length>50||detail.Length<1||detail.Length>500)throw new ArgumentException();
        return "mailto:"+email+"?subject="+Uri.EscapeDataString("PP 灵动岛 · 插件许愿 · "+name)+
            "&body="+Uri.EscapeDataString("功能名称："+name+"\r\n\r\n详细描述：\r\n"+detail);
    }
    async void Receive(object sender,CoreWebView2WebMessageReceivedEventArgs e){
        if(closed||e.Source!="about:blank"||e.WebMessageAsJson.Length>32000)return;
        CancellationTokenSource current=null;
        try{
            var msg=json.Deserialize<Dictionary<string,object>>(e.WebMessageAsJson);
            string type=(string)msg["type"];
            if(type=="storeReady"){ready=true;SetGlass(glass);Post(store.Snapshot(previous));return;}
            if(!ready)return;
            if(type=="cancel"){if(pending!=null)pending.Cancel();return;}
            if(type=="wish"){
                try{
                    var link=Draft(store.listing.wishEmail,(string)msg["name"],(string)msg["detail"]);
                    using(Process.Start(new ProcessStartInfo(link){UseShellExecute=true})){}
                    Post(new{type="wishNote",message="请到邮件应用确认内容并点发送。"});
                }catch{Post(new{type="wishNote",message="无法打开默认邮件应用，请复制内容并手动发送。"});}
                return;
            }
            if(pending!=null)return;
            if(type=="skip"){store.Skip();Close();return;}
            if(type!="refresh"&&type!="apply"&&type!="fetchAll")return;
            current=pending=new CancellationTokenSource(TimeSpan.FromSeconds(type=="refresh"?24:180));
            if(type=="refresh"){
                Note("正在从 GitHub 获取插件目录…",true);
                await store.Refresh(current.Token);
                Post(store.Snapshot(previous));Note("已校验官方目录 · v"+store.listing.version);return;
            }
            if(type=="fetchAll"){
                Note("正在从 GitHub 获取全部官方插件…",true);
                await store.FetchAll(s=>Note(s,true),current.Token);
                Post(store.Snapshot(previous));Post(new{type="fetched"});
                Note("已获取全部插件。可调整勾选，再应用并重启。");return;
            }
            if(inUse()){Note("请先结束互传或截图，再应用插件变更。");return;}
            Note("检查安装文件…",true);
            await store.Apply(Ids(msg,"wanted"),Ids(msg,"enabled"),Ids(msg,"upgrades"),s=>Note(s,true),current.Token);
            if(!closed){Note("已保存，正在重启灵动岛…",true);restart();}
        }catch(OperationCanceledException){Note("已取消或连接超时，原组合保持不变。");}
        catch(FileNotFoundException){Note("未找到官方发布文件，请刷新目录后重试。");}
        catch(InvalidDataException){Note("插件校验失败，已阻止加载。请刷新目录重试。");}
        catch(UnauthorizedAccessException){Note("无法写入本机插件目录，请检查权限。");}
        catch{Note("无法完成操作，请检查 GitHub 连接或本机存储后重试。");}
        finally{if(current!=null){current.Dispose();pending=null;}}
    }
}
