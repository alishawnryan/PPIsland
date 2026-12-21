using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Collections.Generic;
using IAccessible=Accessibility.IAccessible;
using NativeUI;

internal static class PlaybackBar {
    [DllImport("user32.dll")]static extern bool GetClientRect(IntPtr hwnd,out tagRECT rect);
    [DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsChild(IntPtr owner,IntPtr child);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint options);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern bool PostMessage(IntPtr h,uint msg,IntPtr w,IntPtr l);
    static IntPtr widget,render;
    static string Class(IntPtr h){
        var name=new StringBuilder(128);GetClassName(h,name,128);return name.ToString();
    }
    static long retry;
    static readonly System.Diagnostics.Stopwatch clock=System.Diagnostics.Stopwatch.StartNew();
    // CloudMusic collapses its CEF child to 0 x 0 when the top-level window
    // is minimized. Use the size of the retained drawing surface. Never show,
    // move, activate, resize or restore the user's top-level player window.
    public static void Prepare(IntPtr win,bool diagnostic){
        if(win!=owner){Reset();owner=win;retry=0;}
        tagRECT rect;
        if(render!=IntPtr.Zero&&IsWindow(render)&&IsChild(win,render)&&GetClientRect(render,out rect)&&rect.right>=400)return;
        if(!diagnostic&&clock.ElapsedMilliseconds<retry)return;
        Reset(); retry=clock.ElapsedMilliseconds+1800;
        IntPtr browser=IntPtr.Zero;int width=0,height=0;
        EnumChildWindows(win,(h,state)=>{
            string name=Class(h);tagRECT r;GetClientRect(h,out r);
            if(diagnostic)Console.WriteLine(name+" size="+r.right+"x"+r.bottom);
            if(name=="CefBrowserWindow"&&r.right==0&&r.bottom==0)browser=h;
            if(name=="Chrome_WidgetWin_0")widget=h;
            if(name=="Chrome_RenderWidgetHostHWND"&&r.right>=400)render=h;
            if(name=="Intermediate D3D Window"&&r.right>=400&&r.bottom>=250){width=r.right;height=r.bottom;}
            return true;
        },IntPtr.Zero);
        if(render==IntPtr.Zero&&browser!=IntPtr.Zero&&width>=400&&width<=16384&&height<=16384&&IsIconic(win)&&
           IsChild(win,browser)&&Class(win)=="OrpheusBrowserHost"&&GetClientRect(browser,out rect)&&rect.right==0&&rect.bottom==0){
            bool ok=SetWindowPos(browser,IntPtr.Zero,0,0,width,height,0x0002|0x0004|0x0010|0x0200|0x4000);
            if(diagnostic)Console.WriteLine("minimized viewport "+width+"x"+height+" pending="+ok);
            retry=clock.ElapsedMilliseconds+120;
        }
    }
    static IAccessible previous,toggle,next;
    static int controlNodes;
    static void Controls(IAccessible a,tagRECT bounds,int depth){
        if(depth>11||++controlNodes>260||a==null||(previous!=null&&toggle!=null&&next!=null))return;
        int x,y,w,h;a.accLocation(out x,out y,out w,out h,0);
        int near=bounds.bottom-y;
        if(depth>2&&(near<0||near-h>180||x>=bounds.right||x+w<bounds.left))return;
        if(w>10&&w<120&&h>10&&h<110&&near>15&&near<168){
            int role=Convert.ToInt32(a.get_accRole(0));
            if(role==43||role==57){
                string label=a.get_accName(0);
                if(label=="pre"||label=="上一首")previous=a;
                else if(label=="next"||label=="下一首")next=a;
                else if(label=="play"||label=="pause"||label=="播放"||label=="暂停")toggle=a;
                return;
            }
        }
        if(depth>2&&w<130&&h<100)return;
        foreach(var child in Children(a))Controls(child,bounds,depth+1);
    }
    static void Reset(){
        track=toggle=previous=next=null;widget=render=IntPtr.Zero;
    }
    static IAccessible Document(){
        var id=typeof(IAccessible).GUID;IAccessible a;
        return render!=IntPtr.Zero&&AccessibleObjectFromWindow(render,0xfffffffc,ref id,out a)==0?a:null;
    }
    public static string ControlName(string action){
        try{
            if(toggle==null){
                var a=Document();if(a==null)return null;
                int x,y,w,h;a.accLocation(out x,out y,out w,out h,0);
                var box=new tagRECT{left=x,top=y,right=x+w,bottom=y+h};
                controlNodes=0;Controls(a,box,0);
            }
            var btn=action=="prev"?previous:action=="next"?next:toggle;
            return btn==null?null:btn.get_accName(0);
        }catch{previous=toggle=next=null;return null;}
    }
    public static bool Command(string action,bool check){
        string label=ControlName(action);
        if(label==null)return false;
        if(action=="prev"&&label!="pre"&&label!="上一首"||action=="next"&&label!="next"&&label!="下一首")return false;
        if(action=="play"||action=="pause"){
            bool pause=label=="pause"||label=="暂停",play=label=="play"||label=="播放";
            if(!play&&!pause)return false;
            if(action=="play"&&pause||action=="pause"&&play)return true;
        }else if(action!="next"&&action!="prev")return false;
        var button=action=="prev"?previous:action=="next"?next:toggle;
        try{
            if(action=="play"||action=="pause"){
                // UIA Invoke may activate CloudMusic. Only hit its identified
                // transport widget, with no focus change or global media key.
                var doc=Document();tagRECT rc;
                if(doc==null||!IsChild(owner,widget)||!IsChild(owner,render)||Class(widget)!="Chrome_WidgetWin_0"||
                   Class(owner)!="OrpheusBrowserHost"||!GetClientRect(widget,out rc))return false;
                int x,y,w,h,bx,by,bw,bh;
                doc.accLocation(out x,out y,out w,out h,0);
                button.accLocation(out bx,out by,out bw,out bh,0);
                int cx=bx-x+bw/2,cy=by-y+bh/2;
                if(bw<10||bh<10||bw>120||bh>110||cx<1||cx>=rc.right||cy<1||cy>=rc.bottom||h-cy>180||h-cy<10)return false;
                if(check)return true;
                var pt=new IntPtr((cy<<16)|cx);
                return PostMessage(widget,0x200,IntPtr.Zero,pt)&&PostMessage(widget,0x201,new IntPtr(1),pt)&&PostMessage(widget,0x202,IntPtr.Zero,pt);
            }
            if(!check)button.accDoDefaultAction(0);
            return true;
        }catch{previous=toggle=next=null;return false;}
    }
    static bool SeekPoint(IntPtr win,double fraction,out IntPtr point,bool diagnostic){
        point=IntPtr.Zero;
        if(!IsChild(win,widget)||!IsChild(win,render)||Class(widget)!="Chrome_WidgetWin_0"||
            Class(win)!="OrpheusBrowserHost"||track==null||fraction<0||fraction>1||Double.IsNaN(fraction))return false;
        var doc=Document();if(doc==null)return false;
        int x,y,w,h,bx,by,bw,bh;
        doc.accLocation(out x,out y,out w,out h,0);
        track.accLocation(out bx,out by,out bw,out bh,0);
        tagRECT rc;if(!GetClientRect(widget,out rc))return false;
        if(diagnostic)Console.WriteLine("seek surface="+w+"x"+h+" host="+rc.right+"x"+rc.bottom+" track="+(bx-x)+","+(by-y)+" "+bw+"x"+bh);
        if(Math.Abs(w-rc.right)>6||Math.Abs(h-rc.bottom)>6||bw<400||Math.Abs(bw-w)>8||Math.Abs(bx-x)>6||
           bh<1||bh>16||y+h-by<45||y+h-by>215)return false;
        int col=Math.Min(rc.right-2,Math.Max(1,bx-x+(int)Math.Round(bw*fraction)));
        int row=by-y+bh/2;
        point=new IntPtr((row<<16)|col);
        return true;
    }
    public static bool Seek(IntPtr win,double fraction,bool check){
        IntPtr point;
        if(!SeekPoint(win,fraction,out point,false))return false;
        if(check)return true;
        // The verified CEF widget owns the progress bar. Deliver its normal
        // seek gesture in client coordinates, leaving the desktop pointer alone.
        return PostMessage(widget,0x200,IntPtr.Zero,point)&&PostMessage(widget,0x201,new IntPtr(1),point)
            &&PostMessage(widget,0x202,IntPtr.Zero,point);
    }
    public static bool Ready(IntPtr win){
        return track!=null&&IsChild(win,widget)&&IsChild(win,render);
    }
    public static void Inspect(IntPtr win){
        IntPtr point;Console.WriteLine("seek="+SeekPoint(win,.5,out point,true));
        foreach(var c in new[]{"prev","play","next"})Console.WriteLine("background "+c+"="+ControlName(c));
    }
    delegate bool EnumProc(IntPtr window, IntPtr param);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr hwnd,EnumProc f,IntPtr param);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,StringBuilder b,int cap);
    [DllImport("oleacc.dll")] static extern int AccessibleObjectFromWindow(IntPtr win,uint objectId, ref Guid iid,[MarshalAs(UnmanagedType.Interface)]out IAccessible result);
    [DllImport("oleacc.dll")] static extern int AccessibleChildren(IAccessible parent,int first,int count,[Out,MarshalAs(UnmanagedType.LPArray,SizeParamIndex=2)]object[] result,out int found);
    static IEnumerable<IAccessible> Children(IAccessible a){
        int n=Math.Min(a.accChildCount,150),found;
        var cs=new object[n];
        if(n>0&&AccessibleChildren(a,0,n,cs,out found)>=0){
            for(int i=0;i<found;i++)if(cs[i] is IAccessible)yield return (IAccessible)cs[i];
        }
    }

    // In CloudMusic 3.x, the narrow, full-width track sits directly above the
    // lower player strip. The fill starts at its left edge, chorus markers do not.
    // Cache the track itself, not the fill (which can be recreated on seek).
    static IAccessible track;
    static IntPtr owner;
    static int seen;
    static bool Visit(IAccessible e,tagRECT box,int depth) {
        if(depth>24||seen++>240)return false;
        int x,y,w,h;
        e.accLocation(out x,out y,out w,out h,0);
        int gap=box.bottom-y, full=box.right-box.left;
        if(w>=full-8 && Math.Abs(x-box.left)<=4 && h>=1 && h<=16 && gap>45 && gap<215 && e.accChildCount>=1){
            track=e;
            return true;
        }
        // Includes the inset main content container and the full-screen lyric view.
        if(depth>2 && (w<full*0.5 || h<18 || gap<40 || gap-h>210))return false;
        foreach(var child in Children(e))if(Visit(child,box,depth+1))return true;
        return false;
    }
    static void Locate(IntPtr wnd,tagRECT rect){
        var windows=new List<IntPtr>();
        EnumChildWindows(wnd,(h,unused)=>{
            var name=new StringBuilder(260);
            GetClassName(h,name,260);
            if(name.ToString()=="Chrome_RenderWidgetHostHWND")windows.Add(h);
            return true;
        },IntPtr.Zero);
        foreach(var h in windows){
            IAccessible a;
            var g=typeof(IAccessible).GUID;
            if(AccessibleObjectFromWindow(h,0xfffffffc,ref g,out a)!=0||a==null)continue;
            // The outer window can be reduced to an icon. Its child document
            // can still expose the original playback bar in its own coordinates.
            int x,y,w,height;
            a.accLocation(out x,out y,out w,out height,0);
            if(w>=400&&height>=250){
                rect.left=x;rect.top=y;rect.right=x+w;rect.bottom=y+height;
            }
            seen=0;
            if(Visit(a,rect,0))break;
        }
    }
    public static double? Read(IntPtr wnd,tagRECT rect,bool minimized,bool diagnostic){
        if(owner!=wnd){track=null;owner=wnd;}
        if(!minimized&&rect.right-rect.left<400)return null;
        try{
            if(track==null)Locate(wnd,rect);
            if(track==null)return null;
            int x,y,w,h;
            track.accLocation(out x,out y,out w,out h,0);
            if(w<400||(!minimized&&(Math.Abs(w-(rect.right-rect.left))>10||Math.Abs(rect.left-x)>5))||h<1||h>16){
                track=null;return null;
            }
            int? fill=null;
            foreach(var child in Children(track)){
                int l,t,cw,ch;
                child.accLocation(out l,out t,out cw,out ch,0);
                if(Math.Abs(l-x)>1||Math.Abs(t-y)>1||Math.Abs(ch-h)>1||cw<0||cw>w)continue;
                if(fill==null||cw<fill.Value)fill=cw;
            }
            if(diagnostic)Console.WriteLine("position "+fill+" / "+w);
            if(!fill.HasValue){track=null;return null;}
            return (double)fill.Value/w;
        }catch(COMException){track=null;return null;}
    }
}
