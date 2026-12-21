using System;
using System.Runtime.InteropServices;
using System.ComponentModel;
using System.IO;
using System.Reflection;
using System.Text;
using System.Threading;

// Chromium runs on a private, non-interactive Windows desktop. Never switch
// desktops or send keys to a user's browser or to the system input queue.
class FullscreenCheck {
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]struct Start{
        public int size;public string reserved,desktop,title;public int x,y,w,h,cols,rows,fill,flags;
        public short show,len;public IntPtr data,input,output,error;
    }
    [StructLayout(LayoutKind.Sequential)]struct Child{public IntPtr process,thread;public int pid,tid;}
    [StructLayout(LayoutKind.Sequential)]struct Rect{
        public int left,top,right,bottom;
        public override string ToString(){return String.Format("{0},{1}..{2},{3}",left,top,right,bottom);}
    }
    [StructLayout(LayoutKind.Sequential)]struct Monitor{public int size;public Rect screen,work;public uint flags;}
    delegate bool EnumProc(IntPtr hwnd,IntPtr p);
    [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)]static extern IntPtr CreateDesktop(string name,IntPtr dev,IntPtr dm,int flags,uint access,IntPtr sa);
    [DllImport("user32.dll")]static extern bool CloseDesktop(IntPtr h);
    [DllImport("user32.dll")]static extern bool EnumDesktopWindows(IntPtr d,EnumProc cb,IntPtr p);
    [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr h,StringBuilder name,int len);
    [DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")]static extern bool ShowWindowAsync(IntPtr h,int command);
    [DllImport("user32.dll")]static extern bool IsZoomed(IntPtr h);
    [DllImport("user32.dll")]static extern bool GetWindowRect(IntPtr h,out Rect rect);
    [DllImport("user32.dll")]static extern bool GetClientRect(IntPtr h,out Rect rect);
    [DllImport("user32.dll")]static extern int GetWindowLong(IntPtr h,int n);
    [DllImport("user32.dll")]static extern IntPtr MonitorFromWindow(IntPtr h,int flags);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern bool GetMonitorInfo(IntPtr h,ref Monitor monitor);
    [DllImport("user32.dll")]static extern bool PostMessage(IntPtr h,int m,IntPtr wp,IntPtr lp);
    [DllImport("user32.dll")]static extern bool SetProcessDpiAwarenessContext(IntPtr mode);
    [DllImport("dwmapi.dll")]static extern int DwmGetWindowAttribute(IntPtr h,int attr,out Rect r,int size);
    [DllImport("kernel32.dll",SetLastError=true,CharSet=CharSet.Unicode)]static extern bool CreateProcess(string app,StringBuilder cmd,IntPtr a,IntPtr b,bool inherit,int flags,IntPtr env,string dir,ref Start start,out Child child);
    [DllImport("kernel32.dll")]static extern uint WaitForSingleObject(IntPtr h,uint ms);
    [DllImport("kernel32.dll")]static extern bool CloseHandle(IntPtr h);
    static string assembly;
    static void Inspect(IntPtr h,bool expected){
        var mon=new Monitor{size=Marshal.SizeOf(typeof(Monitor))};
        if(!GetMonitorInfo(MonitorFromWindow(h,2),ref mon))throw new Exception("monitor");
        Rect win,frame,client;
        GetWindowRect(h,out win);GetClientRect(h,out client);
        DwmGetWindowAttribute(h,9,out frame,Marshal.SizeOf(typeof(Rect)));
        Console.WriteLine("Expected="+expected+" screen="+mon.screen+" work="+mon.work+" window="+win+" frame="+frame+" client="+client+" zoom="+IsZoomed(h)+" style="+GetWindowLong(h,-16).ToString("X"));
        if(assembly==null)return;
        var type=Assembly.LoadFrom(Path.GetFullPath(assembly)).GetType("Island",true);
        var box=Activator.CreateInstance(type.GetNestedType("Box",BindingFlags.NonPublic));
        foreach(var field in typeof(Rect).GetFields())box.GetType().GetField(field.Name).SetValue(box,field.GetValue(mon.screen));
        var check=type.GetMethod("Covers",BindingFlags.Static|BindingFlags.NonPublic);
        if((bool)check.Invoke(null,new object[]{h,box})!=expected)throw new Exception("incorrect fullscreen detection");
        var hide=type.GetMethod("HideForFullscreen",BindingFlags.Static|BindingFlags.NonPublic);
        if((bool)hide.Invoke(null,new object[]{h,true}))throw new Exception("browser mistaken for game");
        var shrink=type.GetMethod("ShouldShrinkForWindow",BindingFlags.Static|BindingFlags.NonPublic);
        if(shrink==null||!(bool)shrink.Invoke(null,new object[]{h,box,true}))throw new Exception("active browser did not shrink");
        if((bool)shrink.Invoke(null,new object[]{h,box,false})!=expected)throw new Exception("background browser affected normal mode");
    }
    static void F11(IntPtr hwnd){
        PostMessage(hwnd,0x100,new IntPtr(0x7a),new IntPtr(0x570001));
        PostMessage(hwnd,0x101,new IntPtr(0x7a),new IntPtr(unchecked((int)0xc0570001)));
        Thread.Sleep(850);
    }
    static int Main(string[] args){
        SetProcessDpiAwarenessContext(new IntPtr(-4));
        var name="PPIslandCheck"+Guid.NewGuid().ToString("N");
        IntPtr desk=CreateDesktop(name,IntPtr.Zero,IntPtr.Zero,0,0x1ff,IntPtr.Zero);
        if(desk==IntPtr.Zero)throw new Win32Exception();
        var child=new Child();var window=IntPtr.Zero;
        try{
            if(args.Length>1)assembly=args[1];
            var start=new Start{size=Marshal.SizeOf(typeof(Start)),desktop=name};
            var cmd=new StringBuilder("\""+args[0]+"\" --user-data-dir=\""+Path.GetFullPath("desktop/obj/BrowserCheckProfile")+"\" --no-first-run --no-default-browser-check --disable-background-networking --disable-component-update --disable-sync --start-maximized about:blank");
            if(!CreateProcess(args[0],cmd,IntPtr.Zero,IntPtr.Zero,false,0,IntPtr.Zero,null,ref start,out child))throw new Win32Exception();
            for(int i=0;i<90&&window==IntPtr.Zero;i++){
                Thread.Sleep(100);
                EnumDesktopWindows(desk,delegate(IntPtr h,IntPtr unused){
                    int pid;GetWindowThreadProcessId(h,out pid);
                    if(child.pid!=pid||!IsWindowVisible(h))return true;
                    var cls=new StringBuilder(64);GetClassName(h,cls,cls.Capacity);
                    if(cls.ToString()=="Chrome_WidgetWin_1"){window=h;return false;}
                    return true;
                },IntPtr.Zero);
            }
            if(window==IntPtr.Zero)throw new Exception("no private test window");
            Thread.Sleep(1100);
            ShowWindowAsync(window,9);Thread.Sleep(480);
            if(IsZoomed(window))throw new Exception("restore failed");
            Inspect(window,false);
            ShowWindowAsync(window,3);Thread.Sleep(480);
            if(!IsZoomed(window))throw new Exception("maximize failed");
            Inspect(window,false);
            F11(window);Inspect(window,true);
            F11(window);Inspect(window,false);
            return 0;
        }catch(Exception e){Console.Error.WriteLine(e);return 1;}
        finally{
            if(window!=IntPtr.Zero)PostMessage(window,0x10,IntPtr.Zero,IntPtr.Zero);
            if(child.process!=IntPtr.Zero){
                WaitForSingleObject(child.process,5000);CloseHandle(child.process);CloseHandle(child.thread);
            }
            CloseDesktop(desk);
        }
    }
}
