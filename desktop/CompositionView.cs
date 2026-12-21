using System;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using Microsoft.Web.WebView2.Core;

// Visual-only DirectComposition device. The Windows SDK declares these first
// five device entries, in this order, in dcomp.h. No texture copy is needed.
[ComImport,Guid("C37EA93A-E7AA-450D-B16F-9746CB0407F3"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface ICompositionDevice {
    void Commit();
    void WaitForCommitCompletion();
    void GetFrameStatistics(IntPtr stats);
    void CreateTargetForHwnd(IntPtr window,[MarshalAs(UnmanagedType.Bool)]bool above,out IWindowTarget target);
    void CreateVisual(out IRootVisual visual);
}
[ComImport,Guid("eacdd04c-117e-4e17-88f4-d1b12b0e3d89"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IWindowTarget { void SetRoot(IRootVisual visual); }
[ComImport,Guid("4d93059d-097b-4651-9a60-f0f25116e2f3"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IRootVisual { }

internal sealed class CompositionView:FrameworkElement,IDisposable {
    [DllImport("dcomp.dll",PreserveSig=false)]
    static extern void DCompositionCreateDevice(IntPtr dxgi,ref Guid iid,out ICompositionDevice device);
    [StructLayout(LayoutKind.Sequential)] struct PixelBox { public int x,y,right,bottom; }
    [DllImport("user32.dll")]static extern bool GetClientRect(IntPtr hwnd,out PixelBox box);
    [DllImport("user32.dll")]static extern IntPtr SetCapture(IntPtr hwnd);
    [DllImport("user32.dll")]static extern IntPtr GetCapture();
    [DllImport("user32.dll")]static extern bool ReleaseCapture();
    [DllImport("user32.dll")]static extern bool ScreenToClient(IntPtr hwnd,ref System.Drawing.Point point);
    [DllImport("user32.dll")]static extern IntPtr SetCursor(IntPtr cursor);
    [DllImport("user32.dll")]static extern uint GetDpiForWindow(IntPtr hwnd);
    [DllImport("user32.dll")]static extern bool TrackMouseEvent(ref Track track);
    [StructLayout(LayoutKind.Sequential)]struct Track{
        public int size,flags;public IntPtr hwnd;public uint delay;
    }
    HwndSource source;
    bool tracking,focused;
    IntPtr cursor;
    public event Action Entered,Exited;
    public bool Captured {get{return GetCapture()==handle;}}
    readonly Window owner;
    readonly IntPtr handle;
    readonly Brush hitBrush=new SolidColorBrush(Color.FromArgb(2,0,0,0));
    Rect[] islands=new Rect[0];
    ICompositionDevice device;
    IWindowTarget target;
    IRootVisual root;
    CoreWebView2CompositionController controller;
    bool disposed;
    public CoreWebView2 Core {get{return controller.CoreWebView2;}}
    public CompositionView(Window window){
        owner=window;handle=new WindowInteropHelper(owner).Handle;
        hitBrush.Freeze();
    }
    public async Task Start(CoreWebView2Environment env){
        var iid=typeof(ICompositionDevice).GUID;
        DCompositionCreateDevice(IntPtr.Zero,ref iid,out device);
        device.CreateTargetForHwnd(handle,true,out target);
        device.CreateVisual(out root);
        target.SetRoot(root);
        var browser=await env.CreateCoreWebView2CompositionControllerAsync(handle);
        if(disposed){browser.Close();return;}
        controller=browser;
        controller.DefaultBackgroundColor=System.Drawing.Color.Transparent;
        controller.AllowExternalDrop=false;
        controller.ShouldDetectMonitorScaleChanges=false;
        cursor=controller.Cursor;
        controller.CursorChanged+=(s,e)=>{
            if(disposed||controller==null)return;
            cursor=controller.Cursor;
            if(tracking&&cursor!=IntPtr.Zero)SetCursor(cursor);
        };
        controller.GotFocus+=(o,e)=>focused=true;
        controller.LostFocus+=(o,e)=>focused=false;
        source=HwndSource.FromHwnd(handle);
        source.AddHook(Input);
        controller.RootVisualTarget=root;
        Reposition();
        controller.IsVisible=owner.IsVisible;
        device.Commit();
        owner.LocationChanged+=Moved;owner.SizeChanged+=Resized;owner.IsVisibleChanged+=Shown;
    }
    public void FocusBrowser(){
        if(controller!=null&&!disposed&&owner.IsVisible&&!focused)
            controller.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
    }
    [DllImport("user32.dll")]static extern bool GetCursorPos(out System.Drawing.Point point);
    public void ReleaseForDrag(){
        if(!Captured||disposed||controller==null)return;
        // OLE eats the eventual button-up. End the WebView pointer sequence first.
        System.Drawing.Point point;
        GetCursorPos(out point);ScreenToClient(handle,ref point);
        ReleaseCapture();
        controller.SendMouseInput(CoreWebView2MouseEventKind.LeftButtonUp,0,0,point);
    }
    public void EndVisit(){
        if(!tracking||disposed||controller==null||Captured)return;
        tracking=false;
        controller.SendMouseInput(CoreWebView2MouseEventKind.Leave,0,0,System.Drawing.Point.Empty);
        if(Exited!=null)Exited();
    }
    IntPtr Input(IntPtr h,int message,IntPtr wp,IntPtr lp,ref bool handled){
        if(controller==null||disposed||!owner.IsVisible)return IntPtr.Zero;
        const int Move=0x200,Wheel=0x20a,HWheel=0x20e,Leave=0x2a3,CursorMessage=0x20;
        if(message==CursorMessage&&(lp.ToInt64()&65535)==1){
            if(cursor!=IntPtr.Zero){SetCursor(cursor);handled=true;return new IntPtr(1);}
        }
        if(message==Leave){EndVisit();return IntPtr.Zero;}
        if(message<Move||message>HWheel)return IntPtr.Zero;
        long bits=lp.ToInt64(),keys=wp.ToInt64();
        var pt=new System.Drawing.Point((short)bits,(short)(bits>>16));
        bool wheel=message==Wheel||message==HWheel;
        if(wheel)ScreenToClient(handle,ref pt);
        if(!tracking){
            var track=new Track{size=Marshal.SizeOf(typeof(Track)),flags=2,hwnd=h};
            TrackMouseEvent(ref track);tracking=true;
            if(Entered!=null)Entered();
        }
        bool down=message==0x201||message==0x203||message==0x204||message==0x206||message==0x207||message==0x209;
        bool up=message==0x202||message==0x205||message==0x208;
        if(down){
            if(!owner.IsActive)owner.Activate();
            FocusBrowser();
            SetCapture(handle);
        }
        uint data=wheel?unchecked((uint)(short)(keys>>16)):message>=0x20b?(uint)((keys>>16)&65535):0;
        // The WebView2 mouse enums have the same values as WM_MOUSE* and MK_*.
        controller.SendMouseInput((CoreWebView2MouseEventKind)message,
            (CoreWebView2MouseEventVirtualKeys)(keys&0x7f),data,pt);
        if(up&&(keys&0x13)==0&&Captured)ReleaseCapture();
        handled=true;
        return IntPtr.Zero;
    }
    void Moved(object sender,EventArgs e){Reposition();}
    void Resized(object sender,SizeChangedEventArgs e){Reposition();}
    void Shown(object sender,DependencyPropertyChangedEventArgs e){
        if(controller!=null)controller.IsVisible=owner.IsVisible;
    }
    public void Reposition(){
        PixelBox r;
        if(disposed||controller==null||!GetClientRect(handle,out r)||r.right<=0||r.bottom<=0)return;
        double scale=GetDpiForWindow(handle)/96.0;
        if(scale>=.5&&Math.Abs(controller.RasterizationScale-scale)>.001)controller.RasterizationScale=scale;
        var bounds=new System.Drawing.Rectangle(0,0,r.right,r.bottom);
        if(controller.Bounds!=bounds)controller.Bounds=bounds;
        controller.NotifyParentWindowPositionChanged();
    }
    public void SetAreas(Rect[] rects){
        islands=rects;InvalidateVisual();
    }
    protected override void OnRender(DrawingContext dc){
        // Only a nearly transparent hit mask is part of the layered WPF bitmap.
        // DWM composes all visible content directly from Chromium above it.
        foreach(var r in islands){
            double radius=Math.Min(r.Height/2,r.Height<55?24:27);
            dc.DrawRoundedRectangle(hitBrush,null,r,radius,radius);
        }
    }
    static void Release(object obj){if(obj!=null&&Marshal.IsComObject(obj))Marshal.ReleaseComObject(obj);}
    public void Dispose(){
        if(disposed)return;
        disposed=true;
        if(source!=null&&!source.IsDisposed)source.RemoveHook(Input);
        if(Captured)ReleaseCapture();
        owner.LocationChanged-=Moved;owner.SizeChanged-=Resized;owner.IsVisibleChanged-=Shown;
        if(controller!=null){
            // WM_DESTROY can also arrive without a prior managed Closing event.
            try{controller.RootVisualTarget=null;}catch(InvalidOperationException){}catch(COMException){}
            try{controller.Close();}catch(InvalidOperationException){}catch(COMException){}
            controller=null;
        }
        try{if(target!=null){target.SetRoot(null);device.Commit();}}catch(COMException){}
        Release(root);Release(target);Release(device);
        root=null;target=null;device=null;
    }
}
