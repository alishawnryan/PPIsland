using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using Microsoft.Win32;

internal static class Install {
    public const string Version=ReleaseVersion.Number;
    public const string Product="PP 灵动岛";
    const string RegistryPath=@"Software\Microsoft\Windows\CurrentVersion\Uninstall\PPIsland";
    const string Removal="Uninstall.exe";
    public static readonly string Setup=Assembly.GetExecutingAssembly().Location;
    static readonly string Previous=FindInstalled();
    public static string Base {get;private set;}
    public static string Exe{get{return Path.Combine(Base,"PPIsland.exe");}}
    static Install(){Base=Previous??SuggestPath();}
    static string FindInstalled(){
        using(var key=Registry.CurrentUser.OpenSubKey(RegistryPath)){
            string value=key==null?null:key.GetValue("InstallLocation") as string;
            if(String.IsNullOrWhiteSpace(value)||!Path.IsPathRooted(value))return null;
            string folder=Path.GetFullPath(value).TrimEnd('\\');
            if(folder.Length<4||!File.Exists(Path.Combine(folder,Removal))||
               !File.Exists(Path.Combine(folder,"PPIsland.exe")))return null;
            return folder;
        }
    }
    static string SuggestPath(){
        string drive=Path.GetPathRoot(Setup);
        if(!String.IsNullOrEmpty(drive)&&drive.Length==3&&
           !drive.Equals(Path.GetPathRoot(Environment.SystemDirectory),StringComparison.OrdinalIgnoreCase)&&
           new DriveInfo(drive).DriveType==DriveType.Fixed)return Path.Combine(drive,"Programs","PPIsland");
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","PPIsland");
    }
    public static string ResolveDestination(string value){
        string input=(value??"").Trim().Trim('"').Replace('/','\\');
        if(input.Length<3||input[1]!=':'||input[2]!='\\'||!Char.IsLetter(input[0])||input.IndexOf(':',2)>=0)
            throw new IOException("请填写本地磁盘的完整安装目录。");
        string dest=Path.GetFullPath(input).TrimEnd('\\');
        if(dest.Length<4||dest.Length>205||File.Exists(dest)||!Directory.Exists(Path.GetPathRoot(dest)))
            throw new IOException("请选择可用的子目录，不能直接安装在盘符根目录。");
        ValidateFolder(dest);
        if(!String.Equals(Previous,dest,StringComparison.OrdinalIgnoreCase)){
            if(Previous!=null&&dest.StartsWith(Previous+"\\",StringComparison.OrdinalIgnoreCase))
                throw new IOException("请将新位置设在旧版程序目录之外。");
            if(Directory.Exists(dest)&&Directory.EnumerateFileSystemEntries(dest).Any())
                throw new IOException("该文件夹已有其他文件，请选择一个空目录或新建文件夹。");
        }
        return dest;
    }
    public static readonly string StartLink=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs),Product+".lnk");
    public static readonly string DesktopLink=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),Product+".lnk");
    public static readonly string[] Files=new string[]{"PPIsland.exe","PlayerTransport.exe","UIAutomationClient.dll",
        "Microsoft.Web.WebView2.Core.dll","Microsoft.Web.WebView2.Wpf.dll","WebView2Loader.dll","LICENSE.txt","NOTICE.txt",
        "ui/index.html","ui/island.css","ui/island.js"}.Concat(MailFiles.Names).ToArray();
    static readonly string[] All=Files.Concat(new[]{Removal}).ToArray();
    public static bool Installed { get{return Previous!=null;} }
    public static void VerifyAvailable(){
        EventWaitHandle running;
        if(EventWaitHandle.TryOpenExisting(@"Local\PPIsland.Moonlight",out running)||
           EventWaitHandle.TryOpenExisting(@"Local\PPIsland.Monthlight",out running)){
            running.Dispose();
            throw new InvalidOperationException("请先在系统托盘右键退出 PP 灵动岛，再重试。");
        }
        if(Directory.Exists(Base)){
            ValidateFolder(Base);
            if(!String.Equals(Previous,Base,StringComparison.OrdinalIgnoreCase)&&Directory.EnumerateFileSystemEntries(Base).Any())
                throw new IOException("安装目录已被其他文件占用，请先检查安装目录。");
        }
    }
    static void ValidateFolder(string folder){
        foreach(string d in new[]{folder,Path.Combine(folder,"ui")}){
            if(Directory.Exists(d)&&(File.GetAttributes(d)&FileAttributes.ReparsePoint)!=0)
                throw new IOException("应用目录中有重定向的文件夹，已停止操作。");
        }
    }
    static string Target(string dir,string name){
        var prefix=Path.GetFullPath(dir).TrimEnd('\\')+"\\";
        var file=Path.GetFullPath(Path.Combine(prefix,name));
        if(!file.StartsWith(prefix,StringComparison.OrdinalIgnoreCase)||!All.Contains(name))throw new InvalidDataException("安装包内容异常。");
        return file;
    }
    static Stream Resource(string name){
        var file=Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
        if(file==null)throw new InvalidDataException("安装包缺少文件。");
        return file;
    }
    public static void Extract(string dest){
        if(dest!=null){
            ValidateFolder(dest);Directory.CreateDirectory(Path.Combine(dest,"ui"));
        }
        using(var src=Resource("desktop.zip"))
        using(var sha=SHA256.Create()){
            using(var sum=new StreamReader(Resource("digest.txt"))){
                string hash=BitConverter.ToString(sha.ComputeHash(src)).Replace("-","");
                if(hash!=sum.ReadToEnd().Trim())throw new InvalidDataException("安装包校验失败。");
            }
            src.Position=0;
            using(var zip=new ZipArchive(src,ZipArchiveMode.Read)){
                if(zip.Entries.Count!=All.Length)throw new InvalidDataException("安装文件数量异常。");
                foreach(string name in All){
                    var item=zip.GetEntry(name);
                    if(item==null||item.Length==0||item.Length>16000000)throw new InvalidDataException("安装包缺少 "+name);
                    using(var input=item.Open()){
                        if(dest==null)input.CopyTo(Stream.Null);
                        else {
                            string outputPath=Target(dest,name);
                            using(var output=new FileStream(outputPath,FileMode.CreateNew,FileAccess.Write,FileShare.None))input.CopyTo(output);
                        }
                    }
                }
            }
        }
    }

    [ComImport,Guid("00021401-0000-0000-C000-000000000046")] class ShellLink {}
    [ComImport,Guid("000214F9-0000-0000-C000-000000000046"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ILink {
        void GetPath([MarshalAs(UnmanagedType.LPWStr),Out]StringBuilder path,int len,IntPtr data,int flags);
        void GetIDList(out IntPtr p);void SetIDList(IntPtr p);
        void GetDescription(IntPtr p,int n);
        void SetDescription([MarshalAs(UnmanagedType.LPWStr)]string desc);
        void GetWorkingDirectory(IntPtr p,int n);
        void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)]string dir);
        void GetArguments(IntPtr p,int n);void SetArguments([MarshalAs(UnmanagedType.LPWStr)]string args);
        void GetHotkey(out short n);void SetHotkey(short n);
        void GetShowCmd(out int n);void SetShowCmd(int n);
        void GetIconLocation(IntPtr p,int n,out int index);
        void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)]string p,int index);
        void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)]string p,int flags);
        void Resolve(IntPtr hwnd,int flags);
        void SetPath([MarshalAs(UnmanagedType.LPWStr)]string p);
    }
    static bool OwnLink(string file){
        if(!File.Exists(file))return false;
        var link=(ILink)new ShellLink();
        try{
            ((IPersistFile)link).Load(file,0);
            var target=new StringBuilder(32768);link.GetPath(target,target.Capacity,IntPtr.Zero,4);
            return String.Equals(target.ToString(),Exe,StringComparison.OrdinalIgnoreCase)||
                Previous!=null&&String.Equals(target.ToString(),Path.Combine(Previous,"PPIsland.exe"),StringComparison.OrdinalIgnoreCase);
        }catch{return false;}finally{Marshal.FinalReleaseComObject(link);}
    }
    public static bool DesktopSelected{get{return !File.Exists(DesktopLink)||OwnLink(DesktopLink);}}
    internal static void Shortcut(string file,bool wanted){
        if(File.Exists(file)&&!OwnLink(file))return;
        if(!wanted){if(File.Exists(file))File.Delete(file);return;}
        Directory.CreateDirectory(Path.GetDirectoryName(file));
        var link=(ILink)new ShellLink();
        try{
            link.SetPath(Exe);link.SetWorkingDirectory(Base);link.SetDescription(Product);
            link.SetIconLocation(Exe,0);((IPersistFile)link).Save(file,true);
        }finally{Marshal.FinalReleaseComObject(link);}
    }

    // Temporary scans or a closing process may briefly hold an EXE. Never
    // force-close another process or modify ACLs. Only retry sharing/access errors.
    static void RetryFile(string name,Action action){
        for(int attempt=0;;attempt++){
            try{action();return;}
            catch(Exception e){
                int code=e.HResult&65535;
                if(!(e is IOException||e is UnauthorizedAccessException)||
                    (code!=5&&code!=32&&code!=33))throw;
                if(attempt>=8){
                    string reason=code==5?"请确认对安装目录有写入权限。":"请关闭正在使用该文件的程序后重试。";
                    throw new IOException("无法更新 "+name+"。"+reason,e);
                }
                Thread.Sleep(Math.Min(400,60*(attempt+1)));
            }
        }
    }
    static FileAttributes Writable(string path){
        var flags=File.GetAttributes(path);
        if((flags&FileAttributes.ReparsePoint)!=0)throw new IOException("安装目录中有重定向文件。");
        if((flags&FileAttributes.ReadOnly)!=0)File.SetAttributes(path,flags&~FileAttributes.ReadOnly);
        return flags;
    }
    // Replacement is per manifest file. Keep the originals until the entire
    // set is committed. Restore read-only flags as part of failure recovery.
    public static void ReplaceFiles(string dir,string stage,string backup){
        ValidateFolder(dir);ValidateFolder(stage);ValidateFolder(backup);
        Directory.CreateDirectory(Path.Combine(dir,"ui"));
        Directory.CreateDirectory(Path.Combine(backup,"ui"));
        var written=new List<string>();
        var original=new Dictionary<string,FileAttributes>();
        try{
            foreach(string name in All){
                string src=Target(stage,name),dst=Target(dir,name),saved=Target(backup,name);
                bool existing=File.Exists(dst);
                RetryFile(name,delegate{
                    Writable(src);
                    if(existing){
                        if(!original.ContainsKey(name))original[name]=Writable(dst);
                        File.Replace(src,dst,saved);
                    }else File.Move(src,dst);
                });
                written.Add(name);
            }
        }catch(Exception problem){
            written.Reverse();
            bool incomplete=false;
            foreach(var name in written){
                var restore=Target(backup,name);var path=Target(dir,name);
                try{
                    RetryFile(name,delegate{
                        if(original.ContainsKey(name))File.Replace(restore,path,null);
                        else File.Delete(path);
                    });
                }catch{incomplete=true;}
            }
            foreach(var item in original){
                if((item.Value&FileAttributes.ReadOnly)==0)continue;
                try{File.SetAttributes(Target(dir,item.Key),item.Value);}catch{incomplete=true;}
            }
            if(incomplete)throw new IOException("未能完整恢复旧版，已保留备份目录 "+backup,problem);
            throw;
        }
    }
    // A cleanup error must not obscure the original failure or turn a
    // committed update into a failed one. Never discard a remaining backup.
    static void Cleanup(string folder,bool keepBackup){
        try{
            if(!Directory.Exists(folder))return;
            ValidateFolder(folder);
            if(keepBackup&&All.Any(n=>File.Exists(Target(folder,n))))return;
            RemoveFiles(folder,true);
        }catch(IOException){}catch(UnauthorizedAccessException){}
    }
    public static void RemoveFiles(string dir,bool includeSetup){
        ValidateFolder(dir);
        foreach(string file in includeSetup?All:Files){
            var path=Target(dir,file);
            if(File.Exists(path))RetryFile(file,delegate{Writable(path);File.Delete(path);});
        }
        foreach(string folder in new[]{Path.Combine(dir,"ui"),dir})
            if(Directory.Exists(folder)&&!Directory.EnumerateFileSystemEntries(folder).Any())Directory.Delete(folder);
    }
    internal static void UpdatePayload(string directory){
        string parent=Directory.GetParent(directory).FullName;
        string stage=Path.Combine(parent,"PPIsland-stage-"+Guid.NewGuid().ToString("N"));
        string backup=Path.Combine(parent,"PPIsland-old-"+Guid.NewGuid().ToString("N"));
        bool committed=false;
        try {
            Extract(stage);
            ReplaceFiles(directory,stage,backup);committed=true;
        }finally{
            Cleanup(stage,false);
            Cleanup(backup,!committed);
        }
    }
    public static void Run(bool desktop,string path,bool preserveLinks=false){
        Base=ResolveDestination(path);
        VerifyAvailable();
        UpdatePayload(Base);
        int kb=(int)(All.Sum(n=>new FileInfo(Target(Base,n)).Length)/1024);
        using(var key=Registry.CurrentUser.CreateSubKey(RegistryPath)){
            key.SetValue("InstallLocation",Base);
            key.SetValue("DisplayName",Product);
            key.SetValue("DisplayVersion",Version);
            key.SetValue("DisplayIcon",Exe+",0");
            key.SetValue("UninstallString","\""+Target(Base,Removal)+"\" --uninstall");
            key.SetValue("EstimatedSize",kb,RegistryValueKind.DWord);
            key.SetValue("NoModify",1,RegistryValueKind.DWord);
            key.SetValue("NoRepair",1,RegistryValueKind.DWord);
        }
        if(!preserveLinks){Shortcut(StartLink,true);Shortcut(DesktopLink,desktop);}
        if(Previous!=null&&!String.Equals(Previous,Base,StringComparison.OrdinalIgnoreCase)){
            var old=FileVersionInfo.GetVersionInfo(Path.Combine(Previous,"PPIsland.exe"));
            if(old.ProductName!=null&&old.ProductName.StartsWith(Product,StringComparison.Ordinal)){
                try{RemoveFiles(Previous,true);}catch(IOException){}catch(UnauthorizedAccessException){}
            }
        }
    }
    public static void Uninstall(){
        VerifyAvailable();
        if(!Installed)throw new IOException("找不到当前用户的安装记录。");
        Shortcut(DesktopLink,false);Shortcut(StartLink,false);
        RemoveFiles(Base,false);
        string self=Target(Base,Removal);
        if(String.Equals(self,Setup,StringComparison.OrdinalIgnoreCase)){
            // The mapped installer can be renamed on its own volume. Only this
            // one binary is left to the normal Windows temporary-file cleanup.
            var temp=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Temp");
            Directory.CreateDirectory(temp);
            File.Move(self,Path.Combine(temp,"PPIsland-"+Guid.NewGuid().ToString("N")+".tmp"));
        }else if(File.Exists(self))File.Delete(self);
        if(Directory.Exists(Base)&&!Directory.EnumerateFileSystemEntries(Base).Any())Directory.Delete(Base);
        Registry.CurrentUser.DeleteSubKey(RegistryPath,false);
    }
}
