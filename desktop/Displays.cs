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
    Box bounds;
    long scanAt;
    bool placing;
    IntPtr CursorDisplay(){
        Pixel p;return GetCursorPos(out p)?MonitorFromPoint(p,2):MonitorFromWindow(new WindowInteropHelper(this).Handle,1);
    }
    void StartScreens(){
        SourceInitialized+=(s,e)=>Place();
        screens.Interval=TimeSpan.FromMilliseconds(33);
        screens.Tick+=(s,e)=>{
            if(closed||hidden||checking||preview||surface!=null&&surface.Captured)return;
            if(fixedDisplay==IntPtr.Zero&&CursorDisplay()!=monitor){Place();SendScreens();CheckFullscreen(true);}
            else if(since.ElapsedMilliseconds>=scanAt)CheckFullscreen(false);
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
        monitor=target;bounds=info.screen;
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
    static bool Covers(IntPtr win,Box bounds){
        if(win==IntPtr.Zero||win==GetShellWindow()||IsIconic(win))return false;
        var name=new StringBuilder(128);GetClassName(win,name,name.Capacity);
        switch(name.ToString()){
            case "WorkerW":case "Progman":case "Shell_TrayWnd":case "Shell_SecondaryTrayWnd":return false;
        }
        // Chrome and Edge can keep WS_MAXIMIZE during F11 and video playback.
        // A normal maximized frame may overhang the monitor by its resize border.
        Box frame,raw;
        bool measured=DwmGetWindowAttribute(win,9,out frame,Marshal.SizeOf(typeof(Box)))==0
            &&frame.right>frame.left&&frame.bottom>frame.top;
        bool captioned=IsZoomed(win)&&(GetWindowLong(win,-16)&0x00c00000)==0x00c00000;
        if(!captioned&&measured&&Fills(frame,bounds,2))return true;
        if(!GetWindowRect(win,out raw)||!Fills(raw,bounds,2))return false;
        if(captioned&&(raw.left!=bounds.left||raw.top!=bounds.top||
           raw.right!=bounds.right||raw.bottom!=bounds.bottom))return false;
        // DWM can briefly report the previous inset frame during a mode change.
        Box client;var origin=new Pixel();
        if(!GetClientRect(win,out client)||!ClientToScreen(win,ref origin))return false;
        client.left+=origin.x;client.right+=origin.x;client.top+=origin.y;client.bottom+=origin.y;
        return Fills(client,bounds,captioned?0:2);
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
    void CheckFullscreen(bool force){
        if(!ready||checking||hidden)return;
        scanAt=since.ElapsedMilliseconds+125;
        if(!autoEdge&&!edge&&!force)return;
        var self=new WindowInteropHelper(this).Handle;
        var front=GetForegroundWindow();
        // Foreground browser mode follows the active app even when the island
        // is pinned to another monitor. Geometry-only fullscreen stays local.
        bool own=front==self;
        bool relevant=front!=IntPtr.Zero&&!own&&(MonitorFromWindow(front,2)==monitor||BrowserWindow(front));
        var active=IntPtr.Zero;
        bool next=false;
        if(autoEdge&&own){
            // Opening a setting, a search result or media controls should keep
            // the panel in place. Re-arm collapse when the browser regains focus.
            next=edge;
        }else if(autoEdge){
            if(!relevant){
                var mid=new Pixel{x=(bounds.left+bounds.right)/2,y=(bounds.top+bounds.bottom)/2};
                front=GetAncestor(WindowFromPoint(mid),2);
            }
            if(front==self)next=edge;
            else if(front!=IntPtr.Zero){
                var owner=GetAncestor(front,3);
                if(owner!=IntPtr.Zero&&owner!=self&&owner!=front&&MonitorFromWindow(owner,2)==monitor){
                    if(relevant&&BrowserWindow(owner))front=owner;
                    else next=Covers(owner,bounds);
                }
                next=next||ShouldShrinkForWindow(front,bounds,relevant);
                if(relevant&&BrowserWindow(front))active=front;
            }
        }
        bool reenter=active!=IntPtr.Zero&&lastBrowser!=active;
        lastBrowser=active;
        if(next==edge&&!force&&!reenter)return;
        edge=next;
        if(next)SetWindowPos(self,new IntPtr(-1),0,0,0,0,0x0013);
        Send(new{type="fullscreen",enabled=edge,reenter});
    }
}
