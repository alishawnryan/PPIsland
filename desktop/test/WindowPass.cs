using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

// The consumer and the island have separate HWNDs, processes and input queues.
// No cursor motion or input injection on the user's desktop.
class WindowPass {
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]struct Start{
        public int size; public string reserved,desktop,title; public int x,y,w,h,cols,rows,fill,flags;
        public short show,len; public IntPtr data,input,output,error;
    }
    [StructLayout(LayoutKind.Sequential)]struct Child{public IntPtr process,thread;public int pid,tid;}
    [StructLayout(LayoutKind.Sequential)]struct Box{public int left,top,right,bottom;}
    delegate bool EnumProc(IntPtr hwnd,IntPtr p);
    [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)]static extern IntPtr CreateDesktop(string name,IntPtr a,IntPtr b,int flags,uint access,IntPtr c);
    [DllImport("user32.dll")]static extern bool CloseDesktop(IntPtr h);
    [DllImport("user32.dll",SetLastError=true)]static extern bool SetThreadDesktop(IntPtr h);
    [DllImport("user32.dll")]static extern bool EnumDesktopWindows(IntPtr d,EnumProc cb,IntPtr p);
    [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
    [DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")]static extern bool GetWindowRect(IntPtr h,out Box r);
    [DllImport("user32.dll")]static extern int GetWindowRgnBox(IntPtr h,out Box r);
    [DllImport("user32.dll")]static extern IntPtr WindowFromPoint(Point p);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr h,StringBuilder name,int capacity);
    [DllImport("user32.dll")]static extern IntPtr SendMessage(IntPtr h,int m,IntPtr wp,IntPtr lp);
    [DllImport("user32.dll")]static extern bool PostMessage(IntPtr h,int m,IntPtr wp,IntPtr lp);
    [DllImport("user32.dll")]static extern bool SetProcessDpiAwarenessContext(IntPtr mode);
    [DllImport("user32.dll")]static extern uint GetDpiForWindow(IntPtr h);
    [DllImport("kernel32.dll",SetLastError=true,CharSet=CharSet.Unicode)]static extern bool CreateProcess(string app,StringBuilder cmd,IntPtr a,IntPtr b,bool inherit,int flags,IntPtr env,string dir,ref Start start,out Child child);
    [DllImport("kernel32.dll")]static extern uint WaitForSingleObject(IntPtr h,uint ms);
    [DllImport("kernel32.dll")]static extern bool CloseHandle(IntPtr h);
    static void Probe(string exe,string name,IntPtr desk,string variant){
        var start=new Start{size=Marshal.SizeOf(typeof(Start)),desktop=name};
        Child child;
        if(!CreateProcess(exe,new StringBuilder("\""+exe+"\" --check "+variant),IntPtr.Zero,IntPtr.Zero,false,0,IntPtr.Zero,null,ref start,out child))throw new Win32Exception();
        IntPtr island=IntPtr.Zero;
        try{
            using(var target=new Form{FormBorderStyle=FormBorderStyle.None,StartPosition=FormStartPosition.Manual})
            using(var menu=new ContextMenuStrip()){
                menu.Items.Add("Refresh");menu.Items.Add("New folder");
                target.ContextMenuStrip=menu;
                var watch=Stopwatch.StartNew();
                string[] stages={"compact","open","settings","collapsed again","fullscreen line","peek","dwell open"};
                int step=0;
                while(watch.ElapsedMilliseconds<20000){
                    Application.DoEvents();
                    EnumDesktopWindows(desk,delegate(IntPtr wnd,IntPtr p){
                        int pid;Box r;GetWindowThreadProcessId(wnd,out pid);
                        if(pid==child.pid&&IsWindowVisible(wnd)&&GetWindowRect(wnd,out r)&&r.right-r.left>=400)island=wnd;
                        return true;
                    },IntPtr.Zero);
                    if(island!=IntPtr.Zero){
                        Box r;GetWindowRect(island,out r);
                        var scale=GetDpiForWindow(island)/96.0;
                        int x=(r.left+r.right)/2;
                        target.Bounds=Rectangle.FromLTRB(r.left,r.top,r.right,r.bottom);
                        if(!target.Visible)target.Show();
                        Box clip;
                        bool open=step==1||step==6,settings=step==2,line=step==4;
                        // Moon Arc can draw another 15 DIPs past the visible control.
                        // Its input boundary must still end at the compact edge.
                        double bottom=GetWindowRgnBox(island,out clip)>1?clip.bottom/scale:0;
                        bool shape=settings?bottom>420:open?bottom>200&&bottom<330:
                            line?bottom>0&&bottom<16:bottom>36&&bottom<=76;
                        int middle=line?5:settings?355:open?120:26;
                        if(shape&&WindowFromPoint(new Point(x,r.top+(int)(middle*scale)))==island){
                            // Explorer's desktop is at the bottom of the z-order. A newly
                            // shown test form above WebView2 can mask its invisible HWND.
                            Thread.Sleep(100);target.SendToBack();Application.DoEvents();
                            int[] points=settings?new[]{320,380}:open?new[]{340,380,470}:
                                line?new[]{20,60,140,250,380,470}:new[]{60,61,63,67,69,71,74,82,140,250,380,470};
                            foreach(int y in points){
                                Point pt=new Point(settings?r.left+2:x,r.top+(int)(y*scale));
                                var recipient=WindowFromPoint(pt);
                                if(recipient!=target.Handle){
                                    var cls=new StringBuilder(128);
                                    GetClassName(recipient,cls,cls.Capacity);
                                    throw new Exception(stages[step]+" outside point "+y+" blocked by "+cls);
                                }
                                if(y==points[points.Length-1]){
                                    var client=target.PointToClient(pt);
                                    var lp=new IntPtr((client.Y<<16)|(client.X&65535));
                                    SendMessage(recipient,0x204,new IntPtr(2),lp);
                                    SendMessage(recipient,0x205,IntPtr.Zero,lp);
                                    Application.DoEvents();
                                    if(!menu.Visible)throw new Exception("No native context menu");
                                    menu.Close();Application.DoEvents();
                                }
                            }
                            Console.WriteLine("OK "+variant+" "+stages[step]+", island center, "+points.Length+" outside targets and native context menu");
                            if(++step==stages.Length)return;
                        }
                    }
                    Thread.Sleep(30);
                }
                throw new Exception("Could not verify "+stages[step]);
            }
        }finally{
            if(island!=IntPtr.Zero)PostMessage(island,0x10,IntPtr.Zero,IntPtr.Zero);
            WaitForSingleObject(child.process,3500);CloseHandle(child.process);CloseHandle(child.thread);
        }
    }
    static int Main(string[] args){
        SetProcessDpiAwarenessContext(new IntPtr(-4));
        string name="PPPass"+Guid.NewGuid().ToString("N");
        var desk=CreateDesktop(name,IntPtr.Zero,IntPtr.Zero,0,0x1ff,IntPtr.Zero);
        if(desk==IntPtr.Zero)throw new Win32Exception();
        Exception problem=null;
        try{
            var t=new Thread(()=>{
                try{
                    if(!SetThreadDesktop(desk))throw new Win32Exception();
                    Probe(Path.GetFullPath(args[0]),name,desk,args.Length>1?args[1]:"");
                }catch(Exception e){problem=e;}
            });
            t.Start();t.Join();
            if(problem!=null){Console.Error.WriteLine(problem);return 1;}return 0;
        }finally{CloseDesktop(desk);}
    }
}
