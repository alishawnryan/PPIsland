using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Threading;
using Microsoft.Win32;

internal static class Install {
    public const string Version=ReleaseVersion.Number;
    public const string Product=WindowsShortcut.Product;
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
    public static readonly string[] Files=new string[]{"PPIsland.exe","PPIsland.exe.config",
        "Microsoft.Web.WebView2.Core.dll","Microsoft.Web.WebView2.Wpf.dll","WebView2Loader.dll","LICENSE.txt","NOTICE.txt",
        "ui/index.html","ui/island.css","ui/island.js"};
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

    static bool OwnLink(string file){
        return WindowsShortcut.Matches(file,Exe)||
            Previous!=null&&WindowsShortcut.Matches(file,Path.Combine(Previous,"PPIsland.exe"));
    }
    public static bool DesktopSelected{get{return !File.Exists(DesktopLink)||OwnLink(DesktopLink);}}
    internal static void Shortcut(string file,bool wanted){
        if(File.Exists(file)&&!OwnLink(file))return;
        if(!wanted){if(File.Exists(file))File.Delete(file);return;}
        WindowsShortcut.Save(file,Exe);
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
    // Known standalone dependencies from 0.6.4–0.6.6. Leave modified and unrelated files alone.
    static readonly Dictionary<string,string[]> LegacyModules=new Dictionary<string,string[]>{
        {"MailKit.dll",new[]{"D75D0F877A5478639A391CB51BE08A34C65D4A6C39484A7B77F4196E8942830E"}},
        {"Microsoft.Bcl.AsyncInterfaces.dll",new[]{"B5BEFAB67F602A4B971111A5D060A1372B46B9A6F22E03C0A717810F73476934"}},
        {"Microsoft.Bcl.Cryptography.dll",new[]{"8F7B9A6C529D0DDE3FC3B344894F22C57302DE320074C1E6CACED56BD399CCE4"}},
        {"Microsoft.Identity.Client.dll",new[]{"20B87BF332D910CA35F69E2FCBF735297DABCAF9FB5A2C57609C56EF9F35877B"}},
        {"Microsoft.IdentityModel.Abstractions.dll",new[]{"DE168BCBC53946DDCC19F466CC40E685C56B5461859667033CF83553CEBE4AD8"}},
        {"MimeKit.Core.dll",new[]{"B26AC5603CCE2B7B3FA4A2F0B77ABBD0ADECBB9725272730C43533303A2BEF14"}},
        {"Otp.NET.dll",new[]{"A37CA3A51AF70EA908F305F0CC312F42BAF2F3A421CA6C9173E3F0F533D58F79"}},
        {"PlayerTransport.exe",new[]{"4FF4743A89FF676517239BD995F07F3D613021F82D5BD800D3E838745C5A31E3","BC0888742828ADCCFE56598A18AC8BB5DCD774635D253A457682F4DE3C57E23C","F19AB8104526D43BC083CDDB48661D041A09726B983C91818969028F54FE9303"}},
        {"System.Buffers.dll",new[]{"2D78D770C9CB997199154AE8C018B9F1D1EFBC86729F7264DDE6DBAD2A12CAC3"}},
        {"System.Diagnostics.DiagnosticSource.dll",new[]{"D8FE434E340958428DD319AE253B21C4D23B7C5E4EBEC90ED77046DC963FCE9D"}},
        {"System.Formats.Asn1.dll",new[]{"01FF0B94E5A3350AF4DD7233570299145FD051E6B537EB97382AA6D416E849EA"}},
        {"System.IO.Pipelines.dll",new[]{"2134656FBB0A8700EBC0456F8A209AB6BB8FC937E968111467CF25835F6976AF"}},
        {"System.Memory.dll",new[]{"D5E8E4866F9CFA66F7765660F84B210198893E55335487AFE5EBDA342C0E913D"}},
        {"System.Numerics.Vectors.dll",new[]{"20C2FA81B8C70D651099D762954F285FD4F942E63B2D7217C145DAB8D4B2F4C9"}},
        {"System.Runtime.CompilerServices.Unsafe.dll",new[]{"08CBD7278B66F1E68425A82D4B97181A4130D93E3DD91831407ABA7212CCDACF"}},
        {"System.Text.Encodings.Web.dll",new[]{"C63279166AB2AA3D0B23AE718B46F6D209C7A49C8769601799C9BD086D3DC9FD"}},
        {"System.Text.Json.dll",new[]{"71A3E2E279CF870A8A7BF1EFB2483B76CD0383FBE515F4A1926B5A87E15332B3"}},
        {"System.Threading.Tasks.Extensions.dll",new[]{"AF4E13EF418FD89B432DE20CD1DFB7FA10A7179C8DD049C9856316E50C5949CA"}},
        {"UIAutomationClient.dll",new[]{"9FD010644E6F3372BFED9E3A9F557C663E9F4AEC8C57030A397AF9F8A2F7E9C5"}},
    };
    static void RetireModules(string directory){
        foreach(var entry in LegacyModules)try{
            string path=Path.Combine(directory,entry.Key);
            if(!File.Exists(path)||(File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)continue;
            string hash;
            using(var sha=SHA256.Create())
            using(var src=File.OpenRead(path))hash=BitConverter.ToString(sha.ComputeHash(src)).Replace("-","");
            if(entry.Value.Contains(hash))File.Delete(path);
        }catch(IOException){}catch(UnauthorizedAccessException){}
    }
    internal static void UpdatePayload(string directory){
        string parent=Directory.GetParent(directory).FullName;
        string stage=Path.Combine(parent,"PPIsland-stage-"+Guid.NewGuid().ToString("N"));
        string backup=Path.Combine(parent,"PPIsland-old-"+Guid.NewGuid().ToString("N"));
        bool committed=false;
        try {
            Extract(stage);
            ReplaceFiles(directory,stage,backup);committed=true;
            RetireModules(directory);
        }finally{
            Cleanup(stage,false);
            Cleanup(backup,!committed);
        }
    }
    public static bool Run(bool desktop,string path,bool preserveLinks=false){
        Base=ResolveDestination(path);
        VerifyAvailable();
        UpdatePayload(Base);
        bool moved=Previous!=null&&!String.Equals(Previous,Base,StringComparison.OrdinalIgnoreCase);
        if(moved)LoginStartup.Current(Exe).MoveFrom(Path.Combine(Previous,"PPIsland.exe"));
        int kb=(int)(All.Sum(n=>new FileInfo(Target(Base,n)).Length)/1024);
        bool ask;
        using(var key=Registry.CurrentUser.CreateSubKey(RegistryPath)){
            // Record only that the offer was shown. The user's Startup folder
            // is authoritative for the actual setting, including external removal.
            ask=!Installed||!Object.Equals(key.GetValue("StartupPrompted"),1);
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
        if(moved){
            var old=FileVersionInfo.GetVersionInfo(Path.Combine(Previous,"PPIsland.exe"));
            if(old.ProductName!=null&&old.ProductName.StartsWith(Product,StringComparison.Ordinal)){
                try{RemoveFiles(Previous,true);}catch(IOException){}catch(UnauthorizedAccessException){}
            }
        }
        return ask;
    }
    public static void MarkStartupPrompted(){
        using(var key=Registry.CurrentUser.OpenSubKey(RegistryPath,true)){
            if(key!=null)key.SetValue("StartupPrompted",1,RegistryValueKind.DWord);
        }
    }
    public static void Uninstall(){
        VerifyAvailable();
        if(!Installed)throw new IOException("找不到当前用户的安装记录。");
        LoginStartup.Current(Exe).Set(false);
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
