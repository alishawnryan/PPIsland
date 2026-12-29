using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Forms=System.Windows.Forms;
using Drawing=System.Drawing;

[assembly: AssemblyTitle("PP 灵动岛")]
[assembly: AssemblyProduct("PP 灵动岛 · 暮色")]
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]

internal sealed partial class Island:Window {
    const string Site="https://island.pp.local/index.html";
    const string Signal=@"Local\PPIsland.Moonlight";
    static readonly string Folder=AppDomain.CurrentDomain.BaseDirectory;
    static string dataDir;
    static bool checking,preview,quiet,compat;
    static readonly object logLock=new object();
    readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=10*1024*1024};
    WebView2CompositionControl view;
    CompositionView surface;
    [DllImport("gdi32.dll")]static extern IntPtr CreateRectRgn(int l,int t,int r,int b);
    [DllImport("user32.dll")]static extern int SetWindowRgn(IntPtr hwnd,IntPtr region,bool redraw);
    readonly DispatcherTimer timer=new DispatcherTimer();
    readonly DispatcherTimer hoverCheck=new DispatcherTimer();
    readonly Stopwatch since=new Stopwatch();
    CoreWebView2 core;
    readonly PluginStore plugins;
    PluginWindow pluginWindow;
    dynamic player,apps,transfer,mail,weather,auth;
    IslandDrop dropTarget;
    Launcher launcher;
    ReleaseUpdater updates;
    string lastMailAccount;
    bool dropOK,downloadOK,qrOK,catalogOK;
    Forms.NotifyIcon tray;
    Forms.ContextMenuStrip menu;
    bool ready,closed,recovering,hidden;
    bool autoEdge=true,edge,motionEnabled=true;
    int wantedW=568,wantedH=500,nextTest;
    bool displaysOK=true,compactOK,openOK,settingsOK,edgeOK,peekOK,dwellOK;
    static int exitCode;
    public static void Log(string operation,Exception ex){
        LogLine(operation+" "+ex.GetType().Name+" 0x"+ex.HResult.ToString("X8")+(checking||preview?" "+ex.Message:""));
    }
    static void LogLine(string msg){
        try{
            lock(logLock){
                var file=Path.Combine(dataDir,"desktop.log");
                if(File.Exists(file)&&new FileInfo(file).Length>200000)File.WriteAllText(file,"");
                File.AppendAllText(file,DateTime.Now.ToString("HH:mm:ss.fff")+" "+msg+Environment.NewLine);
            }
        }catch{}
    }
    [STAThread]
    public static int Main(string[] args){
        if(args.Length==2&&args[0]=="--reload-plugins"){
            int previous;
            if(Int32.TryParse(args[1],out previous))try{
                using(var app=Process.GetProcessById(previous))if(!app.WaitForExit(12000))return 1;
            }catch(ArgumentException){}
        }
        checking=Array.IndexOf(args,"--check")>=0;preview=Array.IndexOf(args,"--preview")>=0;
        compat=Array.IndexOf(args,"--compat")>=0;
        quiet=checking&&Array.IndexOf(args,"--quiet")>=0;
        dataDir=checking||preview?Path.GetFullPath(Path.Combine(Folder,"..","diagnostics")):
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"PPIsland");
        try {
            Directory.CreateDirectory(dataDir);
            bool first;
            using(var signal=new EventWaitHandle(false,EventResetMode.AutoReset,Signal+(checking||preview?".Test":""),out first)){
                if(!first){
                    if(Array.IndexOf(args,"--startup")<0)signal.Set();
                    return 0;
                }
                var app=new Application{ShutdownMode=ShutdownMode.OnExplicitShutdown};
                if(!preview&&!checking&&Array.IndexOf(args,"--after-install")>=0)MatchInstalledPlugins();
                var win=new Island();
                app.MainWindow=win;app.ShutdownMode=ShutdownMode.OnMainWindowClose;
                var again=ThreadPool.RegisterWaitForSingleObject(signal,delegate{
                    if(!win.closed)win.Dispatcher.BeginInvoke(new Action(()=>win.ShowIsland("expand")));
                },null,Timeout.Infinite,false);
                try{app.Run(win);}finally{again.Unregister(null);}
                return exitCode;
            }
        }catch(Exception e){
            Log("startup",e);
            if(!checking&&!preview)MessageBox.Show("启动失败，请检查安装目录是否完整，以及 Microsoft Edge WebView2 运行时是否可用。\n"+e.Message,"PP 灵动岛");
            return 1;
        }
    }

    Island(){
        plugins=new PluginStore(dataDir,Directory.Exists(Path.Combine(dataDir,"WebView")));
        if(plugins.RequiredUpdates().Length>0)plugins.Problem="翻译或邮箱插件尚未更新，请从 GitHub 获取目录并点击更新。";
        plugins.Cleanup();
        Title="PP 灵动岛 · 暮色";
        WindowStyle=WindowStyle.None;ResizeMode=ResizeMode.NoResize;
        AllowsTransparency=true;Background=Brushes.Transparent;Topmost=true;
        if(quiet)Opacity=0;
        ShowInTaskbar=preview;ShowActivated=false;WindowStartupLocation=WindowStartupLocation.Manual;
        UseLayoutRounding=true;
        if(!checking&&!preview)ReadDisplayOptions(Path.Combine(dataDir,"options.txt"));
        RefreshScreens();StartScreens();Place();
#if DROP_FIXTURE
        compat=true;
#endif
        Loaded+=Initialize;
        // A composition controller becomes invalid as soon as WM_DESTROY
        // reaches its parent. Release it during Closing while the HWND exists.
        Closing+=(s,e)=>{if(!e.Cancel&&surface!=null){closed=true;surface.Dispose();}};
        Closed+=OnExit;
        // Cross-process and full-screen windows sometimes swallow the last
        // mouse-leave message. Only check during an active pointer visit.
        hoverCheck.Interval=TimeSpan.FromMilliseconds(65);
        hoverCheck.Tick+=(s,e)=>{
            Pixel point;
            if(GetCursorPos(out point)&&WindowFromPoint(point)!=new WindowInteropHelper(this).Handle){
                if(surface!=null)surface.EndVisit();else PointerLeft();
            }
        };
        MouseLeave+=(s,e)=>{if(compat)PointerLeft();};
        MouseEnter+=(s,e)=>{if(compat)PointerEntered();};
        PreviewMouseDown+=(s,e)=>{if(compat&&view!=null){if(!IsActive)Activate();if(!view.IsKeyboardFocusWithin)view.Focus();}};
        Microsoft.Win32.SystemEvents.DisplaySettingsChanged+=DisplayChanged;
        DpiChanged+=(s,e)=>Dispatcher.BeginInvoke(new Action(()=>{Place();ApplyWindowRegion();}));
        // The compact island still receives input. Only release WebView caches
        // when there is no visible interactive surface at all.
        IsVisibleChanged+=(s,e)=>Budget(!IsVisible);
        timer.Interval=TimeSpan.FromMilliseconds(checking?600:750);
        timer.Tick+=Tick;
        since.Start();timer.Start();
    }
    bool lowMemory;
    void Budget(bool low){
        if(low==lowMemory||core==null||closed)return;
        lowMemory=low;
        try{core.MemoryUsageTargetLevel=low?CoreWebView2MemoryUsageTargetLevel.Low:CoreWebView2MemoryUsageTargetLevel.Normal;}
        catch(NotImplementedException){}catch(COMException){}catch(InvalidOperationException){}
    }
    void PointerEntered(){
        if(dropTarget!=null&&dropTarget.Active)return;
        hoverCheck.Start();
        // Start unfolding without waiting for Chromium's next batched pointer
        // move. The DOM handler is idempotent and routes the actual pointer.
        Send(new{type="enter"});
    }
    void PointerLeft(){
        if(dropTarget!=null&&dropTarget.Active)return;
        hoverCheck.Stop();Send(new{type="leave"});
    }
    void DisplayChanged(object s,EventArgs e){if(!closed)Dispatcher.BeginInvoke(new Action(ScreensChanged));}
    async void Initialize(object sender,RoutedEventArgs ev){
        Loaded-=Initialize;
        try{
            HwndSource.FromHwnd(new WindowInteropHelper(this).Handle).AddHook(CheckPointer);
            if(!checking)MakeTray();
            var environment=await CoreWebView2Environment.CreateAsync(null,Path.Combine(dataDir,"WebView"));
            if(closed)return;
            if(quiet)SetWindowRgn(new WindowInteropHelper(this).Handle,CreateRectRgn(0,0,0,0),false);
            if(!compat){
                try{
                    surface=new CompositionView(this);Content=surface;
                    surface.Entered+=PointerEntered;surface.Exited+=PointerLeft;
                    await surface.Start(environment);
                    if(closed)return;
                    core=surface.Core;
                    // Chromium owns the GPU visuals. WPF only paints the transparent hit mask.
                    HwndSource.FromHwnd(new WindowInteropHelper(this).Handle).CompositionTarget.RenderMode=RenderMode.SoftwareOnly;
                }catch(Exception e){
                    if(closed)return;
                    Log("DirectComposition fallback",e);
                    if(surface!=null)surface.Dispose();
                    surface=null;Content=null;compat=true;
                }
            }
            if(compat){
                view=new WebView2CompositionControl{
                    DefaultBackgroundColor=Drawing.Color.Transparent,AllowExternalDrop=false,Focusable=true
                };
#if DROP_FIXTURE
                Content=DropFixture.Wrap(view);
#else
                Content=view;
#endif
                await view.EnsureCoreWebView2Async(environment);
                if(closed)return;
                core=view.CoreWebView2;
            }
            if(checking||preview)LogLine("surface="+(compat?"WPF":"DirectComposition"));
            var cfg=core.Settings;
            cfg.AreDefaultContextMenusEnabled=false;cfg.AreDevToolsEnabled=false;
            cfg.IsStatusBarEnabled=false;cfg.IsZoomControlEnabled=false;
            cfg.AreBrowserAcceleratorKeysEnabled=false;cfg.AreHostObjectsAllowed=false;
            cfg.IsPinchZoomEnabled=false;cfg.IsSwipeNavigationEnabled=false;
            cfg.IsGeneralAutofillEnabled=false;cfg.IsPasswordAutosaveEnabled=false;
            string templates=Directory.Exists(Path.Combine(Folder,"shell"))?Path.Combine(Folder,"shell"):Path.Combine(Folder,"ui");
            string uiFolder=await System.Threading.Tasks.Task.Run(()=>plugins.PrepareUi(templates));
            if(closed)return;
            core.SetVirtualHostNameToFolderMapping("island.pp.local",uiFolder,CoreWebView2HostResourceAccessKind.Deny);
            core.NavigationStarting+=(s,e)=>{if(e.Uri!=Site)e.Cancel=true;};
            core.NavigationCompleted+=(s,e)=>{if(!e.IsSuccess&&!closed)Fail("界面文件加载失败",null);};
            core.NewWindowRequested+=(s,e)=>e.Handled=true;
            core.PermissionRequested+=(s,e)=>e.State=CoreWebView2PermissionState.Deny;
            core.DownloadStarting+=(s,e)=>e.Cancel=true;
            core.WebMessageReceived+=Receive;
            core.ProcessFailed+=(s,e)=>{
                if(closed)return;
                if(e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited&&!recovering){
                    recovering=true;ready=false;since.Restart();StopPlayer();core.Reload();
                }else if(e.ProcessFailedKind==CoreWebView2ProcessFailedKind.BrowserProcessExited)
                    Fail("WebView2 已停止，请重新打开灵动岛",null);
            };
            webViewPid=core.BrowserProcessId;
            core.Navigate(Site);
        }catch(Exception ex){Fail("请检查 Microsoft Edge WebView2 运行时和应用文件",ex);}
    }
    void Fail(string msg,Exception ex){
        if(closed)return;
        timer.Stop();exitCode=2;
        if(ex!=null)Log(msg,ex);else LogLine(msg);
        if(!checking&&!preview)MessageBox.Show(msg+(ex==null?"":"\n"+ex.Message),"PP 灵动岛",MessageBoxButton.OK,MessageBoxImage.Error);
        Close();
    }
    void Send(object obj){
        if(closed||!ready)return;
        if(!Dispatcher.CheckAccess()){
            if(!Dispatcher.HasShutdownStarted)Dispatcher.BeginInvoke(new Action(()=>Send(obj)));
            return;
        }
        try{core.PostWebMessageAsJson(json.Serialize(obj));}catch(Exception e){if(!closed)Log("post",e);}
    }
    void Receive(object sender,CoreWebView2WebMessageReceivedEventArgs ev){
        if(closed||ev.Source!=Site)return;
        try{
            var text=ev.WebMessageAsJson;
            if(text.Length>42000)return;
            var msg=json.Deserialize<Dictionary<string,object>>(text);
            string type=msg["type"] as string;
            if(type==null||text.Length>5000&&type!="translationRun")return;
            if(type=="hitAreas"){
                var rows=msg["rects"] as System.Collections.ArrayList;
                if(rows==null||rows.Count>6)return;
                var regions=new List<Rect>();
                foreach(object value in rows){
                    var row=value as System.Collections.ArrayList;
                    if(row==null||row.Count!=4)return;
                    int x=(int)row[0],y=(int)row[1],w=(int)row[2],h=(int)row[3];
                    if(x< -32||y< -32||x>1024||y>1024||w<1||h<1||w>1024||h>1024)return;
                    regions.Add(new Rect(x,y,w,h));
                }
                hitRects=regions.ToArray();
                glowRim=surface!=null&&regions.Count>0&&msg.ContainsKey("glow")&&true.Equals(msg["glow"]);
                watchOrb=regions.Count>0&&msg.ContainsKey("gaze")&&true.Equals(msg["gaze"]);
                if(!watchOrb)gazeX=gazeY=99;
                if(surface!=null)surface.SetAreas(hitRects);
                // During folding DirectComposition still draws the return path.
                // Keep its enclosing region until the final compact mask arrives.
                if(surface==null||!msg.ContainsKey("folding")||!(bool)msg["folding"])ApplyWindowRegion();
                return;
            }
            if(type=="bounds"){
                wantedW=Math.Max(456,Math.Min(912,(int)msg["width"]));
                wantedH=Math.Max(480,Math.Min(1000,(int)msg["height"]));
                Place();return;
            }
            if(type=="ready"){
                if(ready)return;
                ready=true;recovering=false;since.Restart();
                nextProxyScan=0;
                ProtectDesktopInput();
                var handle=new WindowInteropHelper(this).Handle;
                InitPlugins(handle);
                if(checking||preview)LogLine("ready: "+core.Environment.BrowserVersionString);
                SendScreens();Send(new{type="motion",enabled=motionEnabled});
                if(!checking)CheckFullscreen(true);
                if(!hidden)StartPlayer();
                return;
            }
            if(!ready)return;
            if(type=="pluginTheme"){
                liquidTheme=msg.ContainsKey("liquid")&&true.Equals(msg["liquid"]);
                if(pluginWindow!=null)pluginWindow.SetGlass(liquidTheme);
                return;
            }
            if(type=="focusTranslation"){
                Pixel pointer;
                if(!checking&&!preview&&!hidden&&!closed&&!pictureBusy&&IsVisible&&plugins.Has("translate")&&
                    GetCursorPos(out pointer)&&(WindowFromPoint(pointer)==new WindowInteropHelper(this).Handle||IsMouseOver)){
                    if(!IsActive)Activate();
                    if(surface!=null)surface.FocusBrowser();else if(view!=null)view.Focus();
                }
                return;
            }
            if(type=="storeOpen"){
                if(checking)return;
                var previous=msg.ContainsKey("previous")?msg["previous"] as System.Collections.IEnumerable:null;
                var older=previous==null?new string[0]:System.Linq.Enumerable.ToArray(System.Linq.Enumerable.OfType<string>(previous));
                Dispatcher.BeginInvoke(new Action(()=>OpenStore(older)));return;
            }
            if(type=="pasteFiles"&&transfer==null&&library!=null){PasteMemory();return;}
            if(type.StartsWith("memory",StringComparison.Ordinal)||type.StartsWith("translation",StringComparison.Ordinal)){
                if(!checking&&!preview)ToolsCommand(type,msg);return;
            }
            if(type=="resting"){if((bool)msg["idle"]&&gameHidden&&IsVisible)Hide();return;}
            if(type=="startupStatus"||type=="setStartup"){
                if(checking||preview){
                    Send(new{type="startupState",enabled=false,locked=true,note="预览模式不更改系统启动项。"});return;
                }
                SendStartupState(type=="setStartup",msg);return;
            }
            if(type.StartsWith("update",StringComparison.Ordinal)){
                if(checking||preview){
                    Send(new{type="updateState",current=ReleaseVersion.Number,state="idle",message="预览模式不下载更新。"});
                }else{
                    if(updates==null)updates=new ReleaseUpdater(dataDir,Send,()=>{
                        if(!closed&&!Dispatcher.HasShutdownStarted)Dispatcher.BeginInvoke(new Action(()=>Close()));
                    });
                    updates.Handle(type);
                }
                return;
            }
            if(type=="clearWeather"){if(weather!=null)weather.Cancel();return;}
            if(type=="homeWeather"&&plugins.Has("home")){
                int ticket=(int)msg["request"];
                if(checking||preview){Send(new{type="weatherResult",request=ticket,error="预览模式不读取位置"});return;}
                if(weather==null)weather=plugins.Create("home","Weather",(Action<object>)Send);
                Dispatcher.BeginInvoke(new Action(async ()=>{
                    if(!closed)await weather.Query(ticket,(bool)msg["auto"],msg["city"] as string,(bool)msg["explicit"]);
                }));
                return;
            }
            if(HandleScreenSettings(type,msg))return;
            if(type=="screenshot"||type=="viewPicture"||type=="dragPicture"){
                if(!checking&&!preview&&plugins.HasCapture){
                    var pictureId=msg.ContainsKey("item")?msg["item"] as string:null;
                    Dispatcher.BeginInvoke(new Action(()=>PictureAction(type,pictureId)));
                }
                return;
            }
            if(type=="pickFiles"||type=="chooseApp"||type=="saveFile"){
                Dispatcher.BeginInvoke(new Action(()=>{if(!closed&&apps!=null&&type=="chooseApp")apps.Handle(type,msg);else if(!closed&&transfer!=null)transfer.Handle(type,msg);}));
                return;
            }
            if(type.StartsWith("auth",StringComparison.Ordinal)){
                if(checking||preview||!plugins.Has("auth"))return;
                if(auth==null)auth=plugins.Create("auth","AuthCodes",dataDir,(Action<object>)Send);
                if(auth.Handle(type,msg))return;
                if(type=="authMail"&&mail==null){
                    object request;msg.TryGetValue("request",out request);
                    Send(new{type="authResult",request,error=true,message="邮箱服务未就绪，请检查本地存储。"});return;
                }
            }
            if(mail!=null&&mail.Handle(type,msg))return;
            if(launcher.Handle(type,msg))return;
            if(apps!=null&&apps.Handle(type,msg))return;
            if(transfer!=null&&transfer.Handle(type,msg))return;
            if(type=="openPlayer"&&!checking&&plugins.Has("music")){
                if(!(bool)plugins.Find("music","PlayerSession").GetMethod("OpenPlayer").Invoke(null,null))Send(new{type="playerError"});
                return;
            }
            if(type=="validated"&&checking){LogLine(text);return;}
            if(type=="probe"&&(checking||preview)){Inspect(msg,text);return;}
            if(player==null||!msg.ContainsKey("id")||!(msg["id"] is int))return;
            int id=(int)msg["id"];if(id<1)return;
            if(type=="control"){
                var action=msg["action"] as string;
                double ratio=-1;
                if(action=="seek"&&msg.ContainsKey("ratio")&&(msg["ratio"] is int||msg["ratio"] is decimal||msg["ratio"] is double))
                    ratio=Convert.ToDouble(msg["ratio"]);
                player.Control(id,action,msg["title"] as string,ratio,msg.ContainsKey("heartToken")?msg["heartToken"] as string:null);
            }
            if(type=="lyrics")player.Lyrics(id,msg["trackId"] as string);
        }catch(Exception ex){Log("message",ex);}
    }
    void ShowMailAlert(string account,string address,int count){
        if(closed||Dispatcher.HasShutdownStarted)return;
        Dispatcher.BeginInvoke(new Action(()=>{
            if(closed||tray==null)return;
            lastMailAccount=account;
            try{tray.ShowBalloonTip(6500,"PP 灵动岛 · 新邮件",address+" 收到 "+count+" 封新邮件。点击查看收件箱。",Forms.ToolTipIcon.Info);}
            catch(Exception ex){Log("mail notification",ex);}
        }));
    }
    void SendStartupState(bool change,Dictionary<string,object> msg){
        bool enabled=false,known=false;
        string note="";
        try{
            var startup=LoginStartup.Current(Assembly.GetExecutingAssembly().Location);
            enabled=startup.Enabled;known=true;
            object value;
            if(change&&msg.TryGetValue("enabled",out value)&&value is bool){
                startup.Set((bool)value);
                enabled=startup.Enabled;
                if(enabled!=(bool)value)note="未能更改开机自启，请重试。";
            }
        }catch(Exception e){
            Log("startup shortcut",e);
            note=known?"未能更改，请检查启动文件夹权限或同名快捷方式。":"无法读取启动项，请重新打开设置。";
        }
        Send(new{type="startupState",enabled,locked=!known,note});
    }
    void MakeTray(){
        menu=TrayRenderer.NewMenu();
        menu.Items.Add("展开灵动岛",null,(s,e)=>ShowIsland("expand"));
        if(plugins.Has("search"))menu.Items.Add("快捷启动",null,(s,e)=>ShowIsland("openSearch"));
        if(plugins.Has("share"))menu.Items.Add("文件互传",null,(s,e)=>ShowIsland("share"));
        menu.Items.Add("插件广场",null,(s,e)=>OpenStore(new string[0]));
        menu.Items.Add("设置",null,(s,e)=>ShowIsland("settings"));
        menu.Items.Add(new Forms.ToolStripSeparator());
        var motion=new Forms.ToolStripMenuItem("交互动效"){Checked=motionEnabled,CheckOnClick=true};
        motion.Click+=(s,e)=>{
            motionEnabled=motion.Checked;Send(new {type="motion",enabled=motionEnabled});SaveOptions();
        };menu.Items.Add(motion);
        edgeOption=new Forms.ToolStripMenuItem("浏览器在前台时也收起"){Checked=autoEdge,CheckOnClick=true};
        edgeOption.Click+=(s,e)=>{
            autoEdge=edgeOption.Checked;
            if(!SaveOptions()){autoEdge=!autoEdge;edgeOption.Checked=autoEdge;}
            SendScreens();CheckFullscreen(false);
        };menu.Items.Add(edgeOption);
        menu.Items.Add(new Forms.ToolStripSeparator());
        var visibility=new Forms.ToolStripMenuItem("暂时隐藏");
        visibility.Click+=(s,e)=>{
            if(hidden){ShowIsland("collapse");return;}
            hidden=true;Send(new{type="collapse"});Hide();StopPlayer();
        };
        menu.Opening+=(s,e)=>visibility.Text=hidden?"重新显示":"暂时隐藏";
        menu.Items.Add(visibility);
        menu.Items.Add("退出 PP 灵动岛",null,(s,e)=>Close());
        foreach(Forms.ToolStripItem item in menu.Items)if(item is Forms.ToolStripMenuItem)item.Padding=new Forms.Padding(4,6,18,6);
        tray=new Forms.NotifyIcon{
            Text="PP 灵动岛 · 右键设置和退出",Icon=Drawing.Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location),
            ContextMenuStrip=menu,Visible=true
        };
        tray.BalloonTipClicked+=(s,e)=>{
            if(lastMailAccount==null)return;
            if(hidden)ShowIsland("collapse");
            Activate();if(surface!=null)surface.FocusBrowser();else if(view!=null)view.Focus();
            Send(new{type="openInbox",account=lastMailAccount});
        };
        tray.MouseClick+=(s,e)=>{if(e.Button==Forms.MouseButtons.Left)ShowIsland("expand");};
    }
    void WriteOptions(string path){
        File.WriteAllText(path,"motion="+(motionEnabled?"on":"off")+"\nfullscreen="+(autoEdge?"on":"off")+"\nhideGame="+(hideGame?"on":"off")+"\nscreen="+pinnedKey);
    }
    bool SaveOptions(){
        try{
            WriteOptions(Path.Combine(dataDir,"options.txt"));
            return true;
        }catch(Exception e){Log("options",e);return false;}
    }
    Rect[] hitRects=new Rect[0];
    // WebView2 composition can leave a second top-level input window *behind*
    // the WPF host. Its rectangle covers the desktop even where our HWND has
    // no region. Both composition paths already forward input from the host.
    uint webViewPid;
    IntPtr proxyWindow;
    long nextProxyScan;
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern IntPtr FindWindowEx(IntPtr parent,IntPtr after,string cls,string title);
    [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)]static extern int SetWindowLong(IntPtr h,int index,int value);
    void ProtectDesktopInput(){
        const int ExStyle=-20,Layered=0x80000,NoActivate=0x8000000,ToolWindow=0x80,Transparent=0x20;
        const int required=Layered|NoActivate|ToolWindow;
        if(webViewPid==0||closed)return;
        uint pid;
        if(proxyWindow!=IntPtr.Zero){
            if(GetWindowThreadProcessId(proxyWindow,out pid)!=0&&pid==webViewPid&&
                (GetWindowLong(proxyWindow,ExStyle)&Transparent)!=0)return;
        }else if(since.ElapsedMilliseconds<nextProxyScan)return;
        // Some runtime versions need no separate HWND. Avoid a desktop scan
        // on every health tick in that case.
        nextProxyScan=since.ElapsedMilliseconds+(since.ElapsedMilliseconds<3000?500:10000);
        proxyWindow=IntPtr.Zero;
        Box host;
        if(!GetWindowRect(new WindowInteropHelper(this).Handle,out host))return;
        EnumWindows(delegate(IntPtr win,IntPtr unused){
            uint owner;
            if(GetWindowThreadProcessId(win,out owner)==0||owner!=webViewPid)return true;
            int style=GetWindowLong(win,ExStyle);
            if((style&required)!=required)return true;
            Box r;
            if(!GetWindowRect(win,out r)||Math.Abs(r.left-host.left)>1||Math.Abs(r.top-host.top)>1||
                Math.Abs(r.right-host.right)>1||Math.Abs(r.bottom-host.bottom)>1)return true;
            var cls=new System.Text.StringBuilder(64);
            GetClassName(win,cls,cls.Capacity);
            if(!cls.ToString().StartsWith("Chrome_WidgetWin_",StringComparison.Ordinal)||
                FindWindowEx(win,IntPtr.Zero,"Chrome_RenderWidgetHostHWND",null)==IntPtr.Zero)return true;
            if((style&Transparent)==0&&SetWindowLong(win,ExStyle,style|Transparent)==0){
                if(checking||preview)LogLine("WebView input proxy error "+Marshal.GetLastWin32Error());
                return true;
            }
            proxyWindow=win;
            return false;
        },IntPtr.Zero);
    }
    [DllImport("gdi32.dll")]static extern int CombineRgn(IntPtr dst,IntPtr a,IntPtr b,int op);
    [DllImport("gdi32.dll")]static extern bool DeleteObject(IntPtr obj);
    void ApplyWindowRegion(){
        if(quiet||closed||!IsLoaded)return;
        var handle=new WindowInteropHelper(this).Handle;
        if(handle==IntPtr.Zero)return;
        // HTTRANSPARENT alone only continues hit testing on the same thread.
        // Exclude the empty desktop at the HWND level, including the gaps
        // between the island and settings. All incoming rectangles are in DIPs.
        var dpi=VisualTreeHelper.GetDpi(this);
        var region=CreateRectRgn(0,0,0,0);
        if(region==IntPtr.Zero)return;
        try{
            for(int i=0;i<hitRects.Length;i++){
                var r=hitRects[i];
                // DirectComposition has a separate hit mask. Permit the luminous
                // fringe in the visual clip only. Keep WPF fallback clips exact.
                if(i==0&&glowRim)r.Inflate(15,15);
                var piece=CreateRectRgn((int)Math.Floor(r.X*dpi.DpiScaleX),(int)Math.Floor(r.Y*dpi.DpiScaleY),
                    (int)Math.Ceiling(r.Right*dpi.DpiScaleX),(int)Math.Ceiling(r.Bottom*dpi.DpiScaleY));
                if(piece==IntPtr.Zero)return;
                try{if(CombineRgn(region,region,piece,2)==0)return;}finally{DeleteObject(piece);}
            }
            // Windows takes ownership on success.
            if(SetWindowRgn(handle,region,true)!=0)region=IntPtr.Zero;
        }finally{if(region!=IntPtr.Zero)DeleteObject(region);}
    }
    IntPtr CheckPointer(IntPtr h,int msg,IntPtr wp,IntPtr lp,ref bool handled){
        if(msg!=0x84||!ready||!IsVisible)return IntPtr.Zero;
        long pos=lp.ToInt64();
        var pt=PointFromScreen(new Point((short)pos,(short)(pos>>16)));
        foreach(var rect in hitRects)if(rect.Contains(pt))return IntPtr.Zero;
        handled=true;return new IntPtr(-1);
    }
    void ShowIsland(string command){
        if(closed||pictureBusy)return;
        if(command=="screenshot"){
            if(!checking&&!preview)Dispatcher.BeginInvoke(new Action(()=>PictureAction(command,null)));
            return;
        }
        if(gameHidden){
            Send(new{type="fullscreen",enabled=true,hide=false});Show();
        }
        if(hidden){
            hidden=false;Place();Show();
            if(ready&&player==null)StartPlayer();
        }
        Place();Topmost=true;
        if(command=="search"||command=="openSearch"||command=="settings"||command=="todo"||command=="translate"||command=="translationLoading"){
            Activate();if(surface!=null)surface.FocusBrowser();else if(view!=null)view.Focus();
        }
        Send(new{type=command});
    }
    void StopPlayer(){if(player!=null){player.Dispose();player=null;}}
    void OnExit(object sender,EventArgs e){
        closed=true;timer.Stop();hoverCheck.Stop();screens.Stop();
        Microsoft.Win32.SystemEvents.DisplaySettingsChanged-=DisplayChanged;
        if(tray!=null){tray.Visible=false;tray.Icon.Dispose();tray.Dispose();}
        if(menu!=null)menu.Dispose();
        StopPlayer();
        if(dropTarget!=null)dropTarget.Dispose();
        if(pluginWindow!=null)pluginWindow.Close();
        if(apps!=null)apps.Dispose();
        if(launcher!=null)launcher.Dispose();
        CloseTools();
        if(transfer!=null)transfer.Dispose();
        if(updates!=null)updates.Dispose();
        if(weather!=null)weather.Dispose();
        if(mail!=null)mail.Dispose();
        if(surface!=null)surface.Dispose();
        if(view!=null)view.Dispose();
    }

    // Packaged smoke test: only inspect our own bounds and the presentation
    // state of this window. Never simulate input or send playback commands.
    [StructLayout(LayoutKind.Sequential)] struct Pixel{public int x,y;}
    [DllImport("user32.dll")]static extern bool GetCursorPos(out Pixel point);
    [DllImport("user32.dll")]static extern IntPtr WindowFromPoint(Pixel p);
    [DllImport("user32.dll")]static extern int GetWindowLong(IntPtr h,int n);
    bool Hit(double x,double y){
        var pt=PointToScreen(new Point(x,y));
        return WindowFromPoint(new Pixel{x=(int)pt.X,y=(int)pt.Y})==new WindowInteropHelper(this).Handle;
    }
    void Inspect(Dictionary<string,object> msg,string text){
        string mode=msg["mode"] as string;
        int h=(int)msg["height"],w=(int)msg["width"];
        bool center=!quiet&&Hit(Width/2,mode=="edge"?2:12+Math.Min(25,h/2));
        bool pass=!Hit(6,Height-10)&&!Hit(8,35);
        bool top=(GetWindowLong(new WindowInteropHelper(this).Handle,-20)&8)!=0;
        if(surface!=null){
            double mid=surface.ActualWidth/2;
            double y=(int)msg["edgeTop"]/VisualTreeHelper.GetDpi(this).DpiScaleY+h/2;
            bool covered=VisualTreeHelper.HitTest(surface,new Point(mid,y))!=null;
            bool outside=VisualTreeHelper.HitTest(surface,new Point(4,30))==null;
            if((mode=="edge"||mode=="compact")&&!(bool)msg["settings"])
                outside=outside&&VisualTreeHelper.HitTest(surface,new Point(mid,y+h/2+38))==null;
            if(quiet)center=covered;
            pass=pass&&covered&&outside;
        }
        LogLine(text+" center="+center+" pass="+pass+" top="+top);
        if((bool)msg["ready"]&&top&&(center||quiet)&&pass){
            if((int)msg["apps"]>0)catalogOK=true;
            if((bool)msg["qr"])qrOK=true;
            if(mode=="compact"&&w>100&&h==46)compactOK=true;
            if(mode=="open"&&h>=200&&Math.Abs(h/6.0-(int)msg["menu"])<=1&&(int)msg["controls"]==5)openOK=true;
            if((bool)msg["settings"])settingsOK=true;
            if(mode=="edge"&&w==86&&h==7&&(int)msg["edgeTop"]==2)edgeOK=true;
            if((bool)msg["maxed"]&&mode=="compact")peekOK=true;
            if((bool)msg["maxed"]&&mode=="open")dwellOK=true;
            if(mode=="open"&&(string)msg["page"]=="share"&&(int)msg["files"]==2)dropOK=true;
        }
    }
    async void CheckFiles(){downloadOK=await transfer.VerifyDownload();}
    async void CheckPluginShell(){
        try{
            string ok=await core.ExecuteScriptAsync("!!document.getElementById('ppStore')&&visibleModules.length>0");
            exitCode=ok=="true"?0:3;LogLine("plugin shell ready="+ok);
        }catch(Exception ex){exitCode=3;LogLine(ex.Message);}
        Close();
    }
    void Tick(object sender,EventArgs args){
        long ms=since.ElapsedMilliseconds;
        if(!ready){if(ms>22000)Fail("界面未能正常初始化",null);return;}
        // Recheck the cached handle if WebView2 recreated its backing window.
        ProtectDesktopInput();
        if(player!=null)player.Health();

        if(preview){
            if(ms>180000){Close();return;}
            if(!hidden)Send(new{type="probe"});
        }
        if(!checking)return;
        if(nextTest==0&&ms>=1700&&(!plugins.Has("share")||!plugins.Has("search")||!plugins.Has("music"))){
            nextTest=-1;CheckPluginShell();return;
        }
        if(nextTest==0&&ms>=1700){
            if(quiet)displaysOK=VerifyDisplays();
            Send(new{type="music"});nextTest++;
        }
        if(nextTest==1&&ms>=4100){Send(new{type="settings"});nextTest++;}
        if(nextTest==2&&ms>=6100){Send(new{type="collapse"});nextTest++;}
        if(nextTest==3&&ms>=6950){Send(new{type="fullscreen",enabled=true});nextTest++;}
        if(nextTest==4&&ms>=8300){Send(new{type="enter"});nextTest++;}
        if(nextTest==5&&ms>=11500){Send(new{type="leave"});Send(new{type="fullscreen",enabled=false});nextTest++;}
        if(nextTest==6&&ms>=12400){
            nextTest++;
            var data=new Forms.DataObject();
            data.SetData(Forms.DataFormats.FileDrop,new[]{Path.Combine(Folder,"LICENSE.txt"),Path.Combine(Folder,"NOTICE.txt")});
            var files=(System.Runtime.InteropServices.ComTypes.IDataObject)data;
            uint effect=7;
            dropTarget.DragEnter(files,0,0,ref effect);
            for(int i=0;i<8;i++)dropTarget.DragOver(0,0,ref effect);
            dropTarget.Drop(files,0,0,ref effect);
            LogLine("File drop effect="+effect);
        }
        if(nextTest==7&&ms>=13200){
            nextTest++;
            transfer.CheckLocal();
            CheckFiles();
        }
        if(ms>=15900){
            LogLine("catalog="+catalogOK+" qr="+qrOK+" download="+downloadOK);
            LogLine("compact="+compactOK+" open="+openOK+" settings="+settingsOK+" edge="+edgeOK+" peek="+peekOK+" dwell="+dwellOK+" drop="+dropOK);
            exitCode=displaysOK&&compactOK&&openOK&&settingsOK&&edgeOK&&peekOK&&dwellOK&&dropOK&&catalogOK&&qrOK&&downloadOK?0:3;
            Close();return;
        }
        Send(new{type="probe"});
    }
}
