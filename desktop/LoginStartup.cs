using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;

// The installer and desktop app use the same Shell link implementation.
internal static class WindowsShortcut {
    internal const string Product="PP 灵动岛";
    [ComImport,Guid("00021401-0000-0000-C000-000000000046")] class ShellLink {}
    [ComImport,Guid("000214F9-0000-0000-C000-000000000046"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ILink {
        void GetPath([MarshalAs(UnmanagedType.LPWStr),Out]StringBuilder path,int len,IntPtr data,int flags);
        void GetIDList(out IntPtr p);void SetIDList(IntPtr p);
        void GetDescription(IntPtr p,int n);
        void SetDescription([MarshalAs(UnmanagedType.LPWStr)]string desc);
        void GetWorkingDirectory(IntPtr p,int n);
        void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)]string dir);
        void GetArguments([MarshalAs(UnmanagedType.LPWStr),Out]StringBuilder args,int len);void SetArguments([MarshalAs(UnmanagedType.LPWStr)]string args);
        void GetHotkey(out short n);void SetHotkey(short n);
        void GetShowCmd(out int n);void SetShowCmd(int n);
        void GetIconLocation(IntPtr p,int n,out int index);
        void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)]string p,int index);
        void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)]string p,int flags);
        void Resolve(IntPtr hwnd,int flags);
        void SetPath([MarshalAs(UnmanagedType.LPWStr)]string p);
    }
    internal static bool Matches(string file,string exe,string arguments=null){
        if(!File.Exists(file))return false;
        var link=(ILink)new ShellLink();
        try{
            ((IPersistFile)link).Load(file,0);
            var target=new StringBuilder(32768);
            link.GetPath(target,target.Capacity,IntPtr.Zero,4);
            if(!String.Equals(target.ToString(),exe,StringComparison.OrdinalIgnoreCase))return false;
            if(arguments==null)return true;
            var args=new StringBuilder(32768);
            link.GetArguments(args,args.Capacity);
            return args.ToString()==arguments;
        }catch(COMException){return false;}finally{Marshal.FinalReleaseComObject(link);}
    }
    internal static void Save(string file,string exe,string arguments=""){
        Directory.CreateDirectory(Path.GetDirectoryName(file));
        var link=(ILink)new ShellLink();
        try{
            link.SetPath(exe);link.SetWorkingDirectory(Path.GetDirectoryName(exe));
            link.SetArguments(arguments);link.SetDescription(Product);
            link.SetIconLocation(exe,0);((IPersistFile)link).Save(file,true);
        }finally{Marshal.FinalReleaseComObject(link);}
    }
}

// The shortcut itself is the saved preference. Never re-create one removed
// outside the app, or take over a user's similarly named shortcut.
internal sealed class LoginStartup {
    const string Argument="--startup";
    readonly string file,exe;
    internal static LoginStartup Current(string exe){
        return new LoginStartup(Environment.GetFolderPath(Environment.SpecialFolder.Startup,
            Environment.SpecialFolderOption.DoNotVerify),exe);
    }
    internal LoginStartup(string folder,string exe){
        if(String.IsNullOrEmpty(folder)||!Path.IsPathRooted(folder))throw new IOException("找不到 Windows 启动文件夹。");
        this.exe=exe;
        file=Path.Combine(folder,WindowsShortcut.Product+".lnk");
    }
    internal bool Enabled {get{return WindowsShortcut.Matches(file,exe,Argument);}}
    internal void Set(bool enabled){
        if(Enabled==enabled)return;
        if(!enabled){File.Delete(file);return;}
        if(File.Exists(file))throw new IOException("启动文件夹中已有同名快捷方式，未覆盖。");
        Write(null);
    }
    internal void MoveFrom(string previous){
        if(!String.Equals(previous,exe,StringComparison.OrdinalIgnoreCase)&&WindowsShortcut.Matches(file,previous,Argument))
            Write(previous);
    }
    void Write(string previous){
        string temp=Path.Combine(Path.GetDirectoryName(file),"PPIsland-"+Guid.NewGuid().ToString("N")+".lnk");
        try{
            WindowsShortcut.Save(temp,exe,Argument);
            if(!WindowsShortcut.Matches(temp,exe,Argument))throw new IOException("无法验证自启快捷方式。");
            if(previous==null)File.Move(temp,file);
            else if(WindowsShortcut.Matches(file,previous,Argument))File.Replace(temp,file,null);
        }finally{if(File.Exists(temp))File.Delete(temp);}
    }
}
