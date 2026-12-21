using System;
using System.ComponentModel;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.IO;

// Real top-level windows on a private desktop. Never switch the user's desktop.
class FullscreenLayers {
    [DllImport("user32.dll",SetLastError=true,CharSet=CharSet.Unicode)]static extern IntPtr CreateDesktop(string name,IntPtr device,IntPtr mode,int flags,int access,IntPtr security);
    [DllImport("user32.dll")]static extern bool CloseDesktop(IntPtr desk);
    [DllImport("user32.dll",SetLastError=true)]static extern bool SetThreadDesktop(IntPtr desk);
    [DllImport("user32.dll")]static extern bool SetProcessDpiAwarenessContext(IntPtr value);
    [DllImport("user32.dll",SetLastError=true,CharSet=CharSet.Unicode)]static extern IntPtr CreateWindowEx(int ex,string cls,string title,uint style,int x,int y,int w,int h,IntPtr owner,IntPtr menu,IntPtr module,IntPtr param);
    [DllImport("user32.dll")]static extern bool SetWindowPos(IntPtr h,IntPtr insert,int x,int y,int w,int height,int flags);
    [DllImport("user32.dll")]static extern bool ShowWindow(IntPtr h,int state);
    [DllImport("user32.dll")]static extern bool DestroyWindow(IntPtr h);
    static Type island;
    static object Area(int x,int y,int w,int h){
        var t=island.GetNestedType("Box",BindingFlags.NonPublic);
        var o=Activator.CreateInstance(t);
        t.GetField("left").SetValue(o,x);t.GetField("top").SetValue(o,y);
        t.GetField("right").SetValue(o,x+w);t.GetField("bottom").SetValue(o,y+h);return o;
    }
    static IntPtr Window(int x,int y,int w,int h){
        var window=CreateWindowEx(0,"STATIC","Layer",0x90000000,x,y,w,h,IntPtr.Zero,IntPtr.Zero,IntPtr.Zero,IntPtr.Zero);
        if(window==IntPtr.Zero)throw new Win32Exception();
        return window;
    }
    static void Check(IntPtr expected,string note){
        var scan=island.GetMethod("FullscreenOn",BindingFlags.Static|BindingFlags.NonPublic);
        var actual=(IntPtr)scan.Invoke(null,new[]{(object)IntPtr.Zero,Area(-1200,20,1200,840),Area(-1200,20,1200,796)});
        if(actual!=expected)throw new Exception(note+" expected "+expected+" got "+actual);
        var hide=island.GetMethod("HideForFullscreen",BindingFlags.NonPublic|BindingFlags.Static);
        if((bool)hide.Invoke(null,new object[]{actual,false})||
            (bool)hide.Invoke(null,new object[]{actual,true})!=(expected!=IntPtr.Zero))
            throw new Exception("incorrect game hiding: "+note);
        Console.WriteLine("OK "+note);
    }
    static void Run(){
        var z=IntPtr.Zero;
        var movie=Window(-1200,20,1200,840);
        var overlay=Window(-840,320,460,180);
        try{
            Check(movie,"fullscreen behind focused overlay");
            SetWindowPos(movie,z,-1204,15,1208,850,0x14);
            Check(movie,"overscan");
            SetWindowPos(movie,z,-1198,22,1196,836,0x14);
            Check(movie,"inset by 2px");
            ShowWindow(movie,0);Check(z,"hidden");
            ShowWindow(movie,5);ShowWindow(movie,6);Check(z,"minimized");
            ShowWindow(movie,9);
            SetWindowPos(movie,z,0,0,1920,1080,0x14);Check(z,"different screen");
            SetWindowPos(movie,z,-1200,20,1200,796,0x14);Check(z,"work area only");
            SetWindowPos(movie,z,-1200,20,2400,840,0x14);Check(movie,"spans displays");
            var scan=island.GetMethod("FullscreenOn",BindingFlags.Static|BindingFlags.NonPublic);
            if((IntPtr)scan.Invoke(null,new[]{(object)movie,Area(-1200,20,1200,840),Area(-1200,20,1200,796)})!=z)
                throw new Exception("Island counted itself.");
        }finally{DestroyWindow(overlay);DestroyWindow(movie);}
    }
    static int Main(string[] args){
        SetProcessDpiAwarenessContext(new IntPtr(-4));
        island=Assembly.LoadFrom(Path.GetFullPath(args[0])).GetType("Island",true);
        var desk=CreateDesktop("PPIslandLayers"+Guid.NewGuid().ToString("N"),IntPtr.Zero,IntPtr.Zero,0,0x1ff,IntPtr.Zero);
        if(desk==IntPtr.Zero)throw new Win32Exception();
        Exception problem=null;
        try{
            var t=new Thread(()=>{
                try{if(!SetThreadDesktop(desk))throw new Win32Exception();Run();}
                catch(Exception ex){problem=ex;}
            });
            t.Start();t.Join();
            if(problem!=null){Console.Error.WriteLine(problem);return 1;}
            return 0;
        }finally{CloseDesktop(desk);}
    }
}
