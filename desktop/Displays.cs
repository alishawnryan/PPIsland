using System;
using System.Runtime.InteropServices;
using System.Windows.Interop;
using System.Windows.Threading;
using System.Text;

internal sealed partial class Island {
    [StructLayout(LayoutKind.Sequential)] struct Box { public int left,top,right,bottom; }
    [StructLayout(LayoutKind.Sequential)] struct MonitorData {public int size; public Box screen,work; public uint flags;}
    [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(Pixel p,uint flags);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h,uint flags);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern bool GetMonitorInfo(IntPtr h,ref MonitorData info);
    [DllImport("shcore.dll")] static extern int GetDpiForMonitor(IntPtr h,int kind,out uint x,out uint y);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hwnd,IntPtr after,int x,int y,int w,int h,uint flags);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr GetShellWindow();
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h,uint flag);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out Box r);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h,out Box r);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h,ref Pixel p);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h,int attr,out Box r,int size);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,StringBuilder text,int length);
    readonly DispatcherTimer screens=new DispatcherTimer(DispatcherPriority.Background);
    IntPtr monitor;
    Box bounds,workArea;
    long scanAt;
    bool placing;
    IntPtr CursorDisplay(){
        Pixel p;return GetCursorPos(out p)?MonitorFromPoint(p,2):MonitorFromWindow(new WindowInteropHelper(this).Handle,1);
    }
    // Reuse the existing display check. Only transmit a quantized gaze to the
    // local view, never desktop coordinates. Idle/hidden views receive nothing.
    bool watchOrb,glowRim;
    int gazeX=99,gazeY=99;
    void UpdateGaze(Pixel cursor){
        if(!watchOrb||!motionEnabled||!ready||gameHidden||!IsVisible||hitRects.Length==0)return;
        var r=hitRects[0];
        var p=PointFromScreen(new System.Windows.Point(cursor.x,cursor.y));
        double dx=p.X-r.Left-8-Math.Min(43,Math.Max(24,r.Height-10))*.5;
        double dy=p.Y-r.Top-r.Height*.5;
        double scale=24/Math.Sqrt(74*74+dx*dx+dy*dy);
        int x=(int)Math.Round(dx*scale),y=(int)Math.Round(dy*scale);
        if(x==gazeX&&y==gazeY)return;
        gazeX=x;gazeY=y;
        Send(new {type="gaze",x,y});
    }
    void StartScreens(){
        SourceInitialized+=(s,e)=>Place();
        screens.Interval=TimeSpan.FromMilliseconds(33);
        screens.Tick+=(s,e)=>{
            if(closed||hidden||checking||preview||pictureBusy)return;
            bool follow=fixedDisplay==IntPtr.Zero&&(surface==null||!surface.Captured);
            Pixel cursor=new Pixel();
            bool hasCursor=(follow||watchOrb)&&GetCursorPos(out cursor);
            if(follow&&hasCursor&&MonitorFromPoint(cursor,2)!=monitor){Place();SendScreens();CheckFullscreen(true);}
            else if(since.ElapsedMilliseconds>=scanAt)CheckFullscreen(false);
            if(watchOrb&&hasCursor)UpdateGaze(cursor);
        };
        if(!preview&&!checking)screens.Start();
    }
    void Place(){
        if(closed||placing)return;
        IntPtr handle=new WindowInteropHelper(this).Handle;
        if(handle==IntPtr.Zero){Width=wantedW;Height=wantedH;return;}
        PositionOn(handle,TargetDisplay());
    }
    void PositionOn(IntPtr handle,IntPtr target){
        var info=new MonitorData{size=Marshal.SizeOf(typeof(MonitorData))};
        if(!GetMonitorInfo(target,ref info))return;
        if(monitor!=target){fullWindow=IntPtr.Zero;holdUntil=0;}
        monitor=target;bounds=info.screen;workArea=info.work;
        uint dpi,dy;
        if(GetDpiForMonitor(target,0,out dpi,out dy)!=0||dpi<48)dpi=96;
        int w=bounds.right-bounds.left,h=bounds.bottom-bounds.top;
        int width=Math.Min(w,(int)Math.Round(wantedW*dpi/96.0)),height=Math.Min(h,(int)Math.Round(wantedH*dpi/96.0));
        int top=bounds.top+(preview?Math.Max(0,Math.Min(300,h-height-30)):0);
        // Use virtual desktop pixels, including negative origins. Never activate a new screen.
        placing=true;
        try{
            int x=bounds.left+(w-width)/2;
            SetWindowPos(handle,IntPtr.Zero,x,top,width,height,0x0014);
            // WPF can accept WM_DPICHANGED's suggested rectangle during the first move.
            Box actual;
            if(GetWindowRect(handle,out actual)&&(actual.left!=x||actual.top!=top||actual.right!=x+width||actual.bottom!=top+height))
                SetWindowPos(handle,IntPtr.Zero,x,top,width,height,0x0014);
            if(surface!=null)surface.Reposition();
        }finally{placing=false;}
    }
    bool VerifyDisplays(){
        IntPtr handle=new WindowInteropHelper(this).Handle;
        int passed=0,full=0;
        var all=System.Windows.Forms.Screen.AllScreens;
        try{
            foreach(var screen in all){
                var r=screen.Bounds;
                var target=MonitorFromPoint(new Pixel{x=r.Left+r.Width/2,y=r.Top+r.Height/2},2);
                PositionOn(handle,target);
                // A never-shown borderless window exercises the same geometry
                // path as F11 and borderless games without focusing other apps.
                using(var test=new System.Windows.Forms.Form()){
                    test.FormBorderStyle=System.Windows.Forms.FormBorderStyle.None;
                    test.StartPosition=System.Windows.Forms.FormStartPosition.Manual;
                    test.ShowInTaskbar=false;test.Bounds=r;
                    var window=test.Handle;
                    SetWindowPos(window,IntPtr.Zero,bounds.left,bounds.top,bounds.right-bounds.left,bounds.bottom-bounds.top,0x14);
                    bool filled=Covers(window,bounds);
                    SetWindowPos(window,IntPtr.Zero,bounds.left,bounds.top,bounds.right-bounds.left,bounds.bottom-bounds.top-56,0x14);
                    if(filled&&!ShouldShrinkForWindow(window,bounds,true))full++;
                }
                Box actual;
                if(GetWindowRect(handle,out actual)&&MonitorFromWindow(handle,0)==target&&actual.top==bounds.top&&
                    Math.Abs(actual.left+actual.right-bounds.left-bounds.right)<=1)passed++;
                else LogLine("monitor mismatch "+bounds.left+","+bounds.top+".."+bounds.right+" actual "+actual.left+","+actual.top+".."+actual.right);
            }
        }finally{Place();}
        bool selected=VerifyScreenChoice();
        LogLine("monitor centers="+passed+"/"+all.Length+" fullscreen="+full+"/"+all.Length+" pinned/fallback="+selected);
        return selected&&passed==all.Length&&full==all.Length&&passed>0;
    }
    static bool Fills(Box rect,Box screen,int padding){
        return rect.left<=screen.left+padding&&rect.top<=screen.top+padding&&
            rect.right>=screen.right-padding&&rect.bottom>=screen.bottom-padding;
    }
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    delegate bool EnumerateWindow(IntPtr h,IntPtr unused);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumerateWindow visit,IntPtr data);
    [DllImport("dwmapi.dll",EntryPoint="DwmGetWindowAttribute")]
    static extern int ReadCloaked(IntPtr h,int attr,out int value,int size);
    static bool ShellSurface(IntPtr win){
        if(win==GetShellWindow())return true;
        var name=new StringBuilder(128);GetClassName(win,name,name.Capacity);
        switch(name.ToString()){
            case "WorkerW":case "Progman":case "Shell_TrayWnd":case "Shell_SecondaryTrayWnd":
            case "Windows.UI.Input.InputSite.WindowClass":case "tooltips_class32":case "SysShadow":
            case "MultitaskingViewFrame":case "XamlExplorerHostIslandWindow":return true;
        }
        return false;
    }
    static bool Covers(IntPtr win,Box bounds){
        if(win==IntPtr.Zero||IsIconic(win)||ShellSurface(win))return false;
        // Inspect *visible* bounds and the screen-space client independently.
        // Borderless games may overscan or retain WS_MAXIMIZE and WS_CAPTION.
        // A normal maximized window's invisible resize border isn't sufficient.
        Box frame,raw,client;
        bool measured=DwmGetWindowAttribute(win,9,out frame,Marshal.SizeOf(typeof(Box)))==0
            &&frame.right>frame.left&&frame.bottom>frame.top;
        bool hasFrame=(GetWindowLong(win,-16)&0x00c00000)==0x00c00000;
        bool framedMax=hasFrame&&IsZoomed(win);
        if(!framedMax&&measured&&Fills(frame,bounds,3))return true;
        if(!GetWindowRect(win,out raw)||!Fills(raw,bounds,3))return false;
        var origin=new Pixel();
        if(GetClientRect(win,out client)&&ClientToScreen(win,ref origin)){
            client.left+=origin.x;client.right+=origin.x;client.top+=origin.y;client.bottom+=origin.y;
            if(Fills(client,bounds,framedMax?1:3))return true;
        }
        return (!measured||Fills(frame,bounds,3))&&
            (!hasFrame||raw.left==bounds.left&&raw.top==bounds.top&&raw.right==bounds.right&&raw.bottom==bounds.bottom);
    }
    // Walk front to back on the island's monitor. A floating control, our own
    // settings window or a dialog can own focus while video is still fullscreen.
    static IntPtr FullscreenOn(IntPtr self,Box screen,Box work){
        IntPtr found=IntPtr.Zero;
        EnumWindows(delegate(IntPtr win,IntPtr unused){
            Box raw;
            if(win==self||!IsWindowVisible(win)||IsIconic(win)||!GetWindowRect(win,out raw))return true;
            if(!Fills(raw,work,3)&&!Fills(raw,screen,3))return true;
            int cloaked;
            if(ReadCloaked(win,14,out cloaked,4)==0&&cloaked!=0)return true;
            int ex=GetWindowLong(win,-20);
            // Skip click-through layered overlays (e.g. screen annotations).
            if((ex&0x80020)==0x80020||ShellSurface(win))return true;
            if(Covers(win,screen)){found=win;return false;}
            // An opaque maximized window hides fullscreen apps further down.
            Box visible;
            if((ex&0x800a0)==0&&DwmGetWindowAttribute(win,9,out visible,Marshal.SizeOf(typeof(Box)))==0&&
               Fills(visible,work,2))return false;
            return true;
        },IntPtr.Zero);
        return found;
    }
    // Use the owning executable, never the title or URL. Electron apps and
    // embedded WebView2 controls also use Chrome_WidgetWin_* window classes.
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
    static readonly System.Collections.Generic.HashSet<string> browsers=
        new System.Collections.Generic.HashSet<string>(StringComparer.OrdinalIgnoreCase){
            "chrome","msedge","firefox","chromium","brave","vivaldi","opera","opera_gx","opera_neon",
            "arc","zen","librewolf","floorp","waterfox","iexplore","maxthon","thorium","centbrowser",
            "360se","360chrome","360chromex","qqbrowser","sogouexplorer","quark","ucbrowser",
            "liebao","baidubrowser","2345explorer","slimjet","yandex","helium","comet"
        };
    static uint cachedPid;
    static IntPtr cachedBrowserWindow;
    static bool cachedBrowser;
    IntPtr lastBrowser;
    static bool BrowserWindow(IntPtr win){
        if(win==IntPtr.Zero||IsIconic(win))return false;
        uint pid;
        if(GetWindowThreadProcessId(win,out pid)==0||pid==0)return false;
        if(pid==cachedPid&&win==cachedBrowserWindow)return cachedBrowser;
        bool browser=false;
        try{
            using(var process=System.Diagnostics.Process.GetProcessById((int)pid)){
                var exe=process.ProcessName;
                browser=browsers.Contains(exe);
                if(String.Equals(exe,"browser",StringComparison.OrdinalIgnoreCase)){
                    var cls=new StringBuilder(128);GetClassName(win,cls,cls.Capacity);
                    browser=cls.ToString().StartsWith("Chrome_WidgetWin_",StringComparison.Ordinal);
                }
            }
        }catch(ArgumentException){return false;}
        catch(InvalidOperationException){return false;}
        catch(System.ComponentModel.Win32Exception){return false;}
        cachedPid=pid;cachedBrowserWindow=win;cachedBrowser=browser;
        return browser;
    }
    static bool ShouldShrinkForWindow(IntPtr win,Box screen,bool foreground){
        return foreground&&BrowserWindow(win)||Covers(win,screen);
    }
    static bool HideForFullscreen(IntPtr full,bool enabled){
        return enabled&&full!=IntPtr.Zero&&!BrowserWindow(full);
    }
    bool hideGame,gameHidden;
    IntPtr fullWindow,lastFront;
    long holdUntil;
    void CheckFullscreen(bool force){
        if(!ready||checking||hidden)return;
        long now=since.ElapsedMilliseconds;
        scanAt=now+100;
        var self=new WindowInteropHelper(this).Handle;
        var front=GetForegroundWindow();
        var active=IntPtr.Zero;
        if(autoEdge){
            if(front==self)active=lastBrowser;
            else if(BrowserWindow(front))active=front;
            else if(front!=IntPtr.Zero){
                var owner=GetAncestor(front,3);
                if(owner!=front&&BrowserWindow(owner))active=owner;
            }
        }
        // Fullscreen is mandatory and monitor-local, regardless of whether
        // the additional foreground-browser preference is enabled.
        var full=FullscreenOn(self,bounds,workArea);
        if(full!=IntPtr.Zero)holdUntil=now+220;
        else if(!force&&fullWindow!=IntPtr.Zero&&now<holdUntil)full=fullWindow;
        bool resumed=front!=IntPtr.Zero&&front!=self&&lastFront!=front&&(front==full||front==active);
        bool reenter=resumed||(full!=IntPtr.Zero&&full!=fullWindow)||
            (active!=IntPtr.Zero&&active!=lastBrowser);
        fullWindow=full;lastBrowser=active;lastFront=front;
        bool next=full!=IntPtr.Zero||active!=IntPtr.Zero;
        bool hide=HideForFullscreen(full,hideGame);
        if(next==edge&&hide==gameHidden&&!force&&!reenter)return;
        edge=next;
        if(gameHidden!=hide){
            gameHidden=hide;
            if(hide)Hide();
            else if(!hidden){Place();Show();}
        }
        if(next&&!hide)SetWindowPos(self,new IntPtr(-1),0,0,0,0,0x0013);
        Send(new{type="fullscreen",enabled=edge,reenter,hide});
    }
}
