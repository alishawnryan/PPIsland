using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows;
using Forms=System.Windows.Forms;

internal sealed partial class Island {
    static void MatchInstalledPlugins(){
        if(!File.Exists(Path.Combine(dataDir,"Plugins","selection.json")))return;
        var model=new PluginStore(dataDir,true,null,true);
        if(model.RequiredUpdates().Length==0)return;
        using(var stop=new System.Threading.CancellationTokenSource(TimeSpan.FromSeconds(50))){
            var box=new System.Windows.Controls.StackPanel{Margin=new Thickness(22,17,22,18)};
            var status=new System.Windows.Controls.TextBlock{Text="正在核对 GitHub 官方插件目录…",Foreground=System.Windows.Media.Brushes.White,FontSize=15};
            var skip=new System.Windows.Controls.Button{Content="稍后更新",Padding=new Thickness(12,4,12,4),Margin=new Thickness(0,16,0,0),HorizontalAlignment=HorizontalAlignment.Right};
            box.Children.Add(status);
            box.Children.Add(new System.Windows.Controls.TextBlock{Text="仅同步已安装的插件，保留设置和启用状态。",Foreground=System.Windows.Media.Brushes.LightGray,Margin=new Thickness(0,6,0,0)});
            box.Children.Add(skip);
            var dialog=new Window{Title="PP 灵动岛 · 同步插件",Width=368,SizeToContent=SizeToContent.Height,ResizeMode=ResizeMode.NoResize,
                WindowStartupLocation=WindowStartupLocation.CenterScreen,Content=box,Background=new System.Windows.Media.SolidColorBrush(System.Windows.Media.Color.FromRgb(29,28,43))};
            bool finished=false;
            skip.Click+=(s,e)=>dialog.Close();
            dialog.Closing+=(s,e)=>{if(!finished){e.Cancel=true;skip.IsEnabled=false;stop.Cancel();}};
            dialog.Loaded+=async (s,e)=>{
                try{await model.MatchCore(note=>status.Text=note,stop.Token);}
                catch(OperationCanceledException){}
                catch(Exception ex){Log("plugin update",ex);}
                finally{finished=true;dialog.Close();}
            };
            dialog.ShowDialog();
        }
    }
    void StartPlayer(){
        if(player==null&&plugins.Has("music"))try{
            player=plugins.Create("music","PlayerSession",(Action<object>)Send,checking,plugins.Folder("music"));
        }catch{Send(new{type="tip",text="音乐插件未能启动，请重新安装"});}
    }
    void InitPlugins(IntPtr handle){
        if(launcher==null)launcher=new Launcher(handle,dataDir,Send,ShowIsland,checking,plugins.KeyEnabled);
        launcher.Initialize();
        if(plugins.Has("search"))try{
            if(apps==null)apps=plugins.Create("search","ProgramIndex",handle,dataDir,(Action<object>)Send,checking);
            apps.Initialize();
        }catch{Send(new{type="tip",text="搜索插件未能启动"});}
        if(plugins.Has("share"))try{
            if(transfer==null)transfer=plugins.Create("share","FileTransfers",dataDir,(Action<object>)Send,checking);
            transfer.Initialize();
        }catch{Send(new{type="tip",text="互传插件未能启动"});}
        if(!checking&&!preview){
            try{InitTools();}catch{Send(new{type="tip",text="记忆或翻译插件未能启动"});}
            if(plugins.Has("mail"))try{
                if(mail==null){
                    mail=plugins.Create("mail","MailService",dataDir,(Action<object>)Send);
                    mail.NewMail=(Action<string,string,int>)ShowMailAlert;
                }
                mail.Initialize();
            }catch{Send(new{type="mailError",message="无法打开邮箱存储，请检查本地应用目录。"});}
        }
        if(dropTarget==null&&(transfer!=null||library!=null))dropTarget=new IslandDrop(handle,Send,DropInput);
    }
    bool DropInput(IEnumerable<ShareItem> items){
        if(transfer!=null)return transfer.Add(items);
        if(library==null||!library.Enabled){Send(new{type="tip",text="记忆已暂停"});return false;}
        var array=items.ToArray();
        if(array.Length==0)return false;
        library.Remember(array);
        Send(new{type="tip",text="正在保存到本机记忆"});return true;
    }
    void PasteMemory(){
        try{
            if(Forms.Clipboard.ContainsFileDropList())DropInput(Forms.Clipboard.GetFileDropList().Cast<string>().Select(ShareItem.Disk));
            else if(Forms.Clipboard.ContainsImage()){
                using(var img=Forms.Clipboard.GetImage())DropInput(new[]{LocalPictures.InputImage(img)});
            }else if(Forms.Clipboard.ContainsText())DropInput(new[]{ShareItem.Text(Forms.Clipboard.GetText())});
            else Send(new{type="tip",text="剪贴板为空"});
        }catch{Send(new{type="tip",text="无法读取剪贴板"});}
    }
    bool liquidTheme;
    void OpenStore(string[] previous){
        if(closed||core==null)return;
        if(pluginWindow!=null){
            if(pluginWindow.WindowState==WindowState.Minimized)pluginWindow.WindowState=WindowState.Normal;
            pluginWindow.Activate();return;
        }
        pluginWindow=new PluginWindow(core.Environment,plugins,previous,ReloadPlugins,()=>pictureBusy||transfer!=null&&transfer.IsSharing);
        pluginWindow.SetGlass(liquidTheme);
        pluginWindow.Closed+=(s,e)=>pluginWindow=null;
        pluginWindow.Show();
    }
    void ReloadPlugins(){
        if(closed)return;
        try{
            var start=new ProcessStartInfo(Assembly.GetExecutingAssembly().Location,"--reload-plugins "+Process.GetCurrentProcess().Id){UseShellExecute=false};
            using(Process.Start(start)){}
            Dispatcher.BeginInvoke(new Action(Close));
        }catch{MessageBox.Show("插件已保存，请重新启动灵动岛。","PP 灵动岛");}
    }
}
