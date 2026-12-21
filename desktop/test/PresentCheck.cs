using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

// Only read one known swatch inside our own non-activating test surface.
// The mouse stays untouched. A tiny block switches between muted grey tones.
internal class PresentCheck:Window {
    [DllImport("user32.dll")]static extern IntPtr GetDC(IntPtr hwnd);
    [DllImport("user32.dll")]static extern int ReleaseDC(IntPtr hwnd,IntPtr dc);
    [DllImport("gdi32.dll")]static extern uint GetPixel(IntPtr dc,int x,int y);
    [DllImport("dwmapi.dll")]static extern int DwmFlush();
    [StructLayout(LayoutKind.Sequential)]struct Pt{public int x,y;}
    [DllImport("user32.dll")]static extern IntPtr WindowFromPoint(Pt point);
    static readonly Stopwatch elapsed=Stopwatch.StartNew();
    CoreWebView2 core;
#if !DIRECT
    WebView2CompositionControl old;
#endif
    [DllImport("user32.dll")]static extern IntPtr SendMessage(IntPtr hwnd,int message,IntPtr wp,IntPtr lp);
#if DIRECT
    CompositionView fast;
#endif
    [STAThread]static int Main(string[] args){
        var app=new Application();
        return app.Run(new PresentCheck());
    }
    PresentCheck(){
        WindowStyle=WindowStyle.None;ResizeMode=ResizeMode.NoResize;
        Width=128;Height=96;Left=75;Top=SystemParameters.WorkArea.Height-155;
        AllowsTransparency=true;Background=Brushes.Transparent;ShowActivated=false;ShowInTaskbar=false;
        Topmost=true;Loaded+=Run;
    }
    async void Run(object sender,RoutedEventArgs args){
        int code=1;
        try{
            IntPtr h=new WindowInteropHelper(this).Handle;
            var env=await CoreWebView2Environment.CreateAsync(null,System.IO.Path.GetFullPath("desktop/obj/PresentProfile"));
#if DIRECT
            fast=new CompositionView(this);Content=fast;
            await fast.Start(env);core=fast.Core;
            fast.SetAreas(new[]{new Rect(0,0,26,26)});
#else
            old=new WebView2CompositionControl{DefaultBackgroundColor=System.Drawing.Color.Transparent};
            Content=old;await old.EnsureCoreWebView2Async(env);core=old.CoreWebView2;
#endif
            var ready=new TaskCompletionSource<bool>();
            core.NavigationCompleted+=(s,e)=>ready.TrySetResult(true);
            core.NavigateToString(@"<body style='margin:0;background:transparent'><div id='swatch' style='width:26px;height:26px;background:#242b39;border-radius:6px'></div>
            <script>function paint(i){swatch.style.backgroundColor=i%2?'#3e4659':'#242b39'}</script></body>");
            if(await Task.WhenAny(ready.Task,Task.Delay(3500))!=ready.Task)throw new Exception("load failed");
            await Task.Delay(275);
            var pt=PointToScreen(new Point(13,13));
            var target=new Pt{x=(int)pt.X,y=(int)pt.Y};
            if(WindowFromPoint(target)!=h||WindowFromPoint(new Pt{x=target.x+68,y=target.y+44})==h)
                throw new Exception("invalid hit area");
            var delays=new List<double>();
            for(int i=1;i<=12;i++){
                var start=elapsed.Elapsed.TotalMilliseconds;
                await core.ExecuteScriptAsync("paint("+i+")");
                bool seen=false;
                while(elapsed.Elapsed.TotalMilliseconds-start<250){
                    await Task.Run(()=>DwmFlush());
                    if(WindowFromPoint(target)!=h)throw new Exception("test surface obscured");
                    var dc=GetDC(IntPtr.Zero);
                    uint color=GetPixel(dc,target.x,target.y);
                    ReleaseDC(IntPtr.Zero,dc);
                    int red=(int)(color&255),blue=(int)((color>>16)&255);
                    if(Math.Abs(red-(i%2==1?62:36))<=4&&Math.Abs(blue-(i%2==1?89:57))<=4){seen=true;break;}
                }
                if(!seen)throw new Exception("test surface not presented");
                delays.Add(elapsed.Elapsed.TotalMilliseconds-start);await Task.Delay(20);
            }
            delays.Sort();
            Console.WriteLine("Visible host swatch, round trip ms median={0:F1}, p90={1:F1}, max={2:F1}",delays[6],delays[10],delays[11]);
#if DIRECT
            if(delays[6]>30)throw new Exception("median presentation round trip exceeds 30 ms on the 165 Hz test monitor");
            await core.ExecuteScriptAsync("window.moves=0;swatch.onpointermove=()=>moves++;");
            SendMessage(h,0x200,IntPtr.Zero,new IntPtr(13|(13<<16)));
            await Task.Delay(100);
            if(await core.ExecuteScriptAsync("moves>0")!="true")throw new Exception("mouse move did not arrive");
            Console.WriteLine("Pointer, transparency and redraw verified");
#endif
            code=0;
        }catch(Exception e){Console.Error.WriteLine(e);}
        finally{
#if DIRECT
            if(fast!=null)fast.Dispose();
#else
            if(old!=null)old.Dispose();
#endif
            Application.Current.Shutdown(code);
        }
    }
}
