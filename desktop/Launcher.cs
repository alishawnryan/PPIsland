using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows.Interop;
using System.Web.Script.Serialization;
using Microsoft.Win32;
using Forms=System.Windows.Forms;

internal sealed class Launcher:IDisposable {
    sealed class Entry {
        public string id,name,alias,path;
        public bool modern;
        public object Public(){return new{id,name,alias};}
    }
    readonly string storage;
    readonly Action<object> post;
    readonly Action<string> show;
    readonly HwndSource source;
    readonly JavaScriptSerializer json=new JavaScriptSerializer();
    readonly Dictionary<string,Entry> catalog=new Dictionary<string,Entry>();
    readonly List<string> extras=new List<string>();
    readonly HashSet<string> icons=new HashSet<string>();
    readonly Dictionary<string,int> wanted=new Dictionary<string,int>();
    readonly Dictionary<string,int> ids=new Dictionary<string,int>();
    static readonly string[] actions={"search","music","todo","share","settings","slot1","slot2","slot3","slot4","slot5","slot6","screenshot","translate"};
    readonly bool checking;
    volatile bool closed;
    int nextId=1024;
    bool scanning,fallback,recording;
    [DllImport("user32.dll",SetLastError=true)]static extern bool RegisterHotKey(IntPtr h,int id,uint mods,uint key);
    [DllImport("user32.dll")]static extern bool UnregisterHotKey(IntPtr h,int id);
    public Launcher(IntPtr hwnd,string dir,Action<object> send,Action<string> open,bool test){
        source=HwndSource.FromHwnd(hwnd);storage=dir;post=send;show=open;checking=test;
        source.AddHook(Hook);
        try{
            foreach(var path in File.ReadAllLines(Path.Combine(storage,"apps.txt")))
                if(IsApp(path)&&File.Exists(path))extras.Add(path);
        }catch{}
        var keys=new Dictionary<string,int>{{"search",288}};
        try{keys=json.Deserialize<Dictionary<string,int>>(File.ReadAllText(Path.Combine(storage,"keys.json")))??keys;}catch{}
        // Migrate old profiles in memory. An explicit 0 means the shortcut was cleared.
        const int altS=256+(int)Forms.Keys.S;
        if(!keys.ContainsKey("screenshot"))keys["screenshot"]=keys.ContainsValue(altS)?0:altS;
        const int altT=256+(int)Forms.Keys.T;
        if(!keys.ContainsKey("translate"))keys["translate"]=keys.ContainsValue(altT)?0:altT;
        foreach(var a in actions)if(keys.ContainsKey(a)&&Valid(keys[a]))Bind(a,keys[a],true);
        int search;
        if(wanted.TryGetValue("search",out search)&&search==288&&!ids.ContainsKey("search"))
            fallback=Bind("search",800);
    }
    static bool Valid(int value){
        int k=value%256,m=value/256;
        return value==0||m>=1&&m<=7&&(m&3)!=0&&(k==32||k>=48&&k<=57||k>=65&&k<=90||k>=112&&k<=123);
    }
    bool Bind(string action,int value,bool initial=false){
        int current;
        if(!actions.Contains(action)||!Valid(value))return false;
        if(wanted.TryGetValue(action,out current)&&current==value&&ids.ContainsKey(action))return true;
        if(value!=0&&wanted.Any(p=>p.Key!=action&&p.Value==value))return false;
        int id=++nextId;
        if(nextId>=0xBFFF)nextId=1024;
        if(value!=0&&!checking&&!RegisterHotKey(source.Handle,id,(uint)(value/256|0x4000),(uint)(value%256))){
            if(initial)wanted[action]=value;
            return false;
        }
        if(ids.TryGetValue(action,out current)&&!checking)UnregisterHotKey(source.Handle,current);
        ids.Remove(action);wanted[action]=value;
        if(value!=0)ids[action]=id;
        return true;
    }
    IntPtr Hook(IntPtr h,int msg,IntPtr wp,IntPtr lp,ref bool handled){
        if(msg==0x312){
            var action=ids.FirstOrDefault(pair=>pair.Value==wp.ToInt32()).Key;
            if(action!=null){
                handled=true;
                if(recording){
                    recording=false;
                    Keys("该组合键已分配，原设置保持不变");
                }else show(action);
            }
        }
        return IntPtr.Zero;
    }
    void Keys(string note){
        var conflicts=wanted.Where(pair=>pair.Value!=0&&!ids.ContainsKey(pair.Key)).Select(p=>p.Key).ToArray();
        post(new{type="shortcuts",keys=wanted,conflicts,note,fallback});
    }
    void Change(string action,int value){
        int old;wanted.TryGetValue(action,out old);
        if(!Bind(action,value)){Keys("组合键已被占用，原设置保持不变");return;}
        try{
            var saved=new Dictionary<string,int>(wanted);
            if(fallback&&action!="search")saved["search"]=288;
            File.WriteAllText(Path.Combine(storage,"keys.json"),json.Serialize(saved));
            if(action=="search")fallback=false;
            Keys("已保存，立即生效");
        }
        catch{Bind(action,old);Keys("保存失败，请检查目录权限");}
    }
    static string Initials(string name){
        int[] points={45217,45253,45761,46318,46826,47010,47297,47614,48119,49062,49324,49896,50371,50614,50622,50906,51387,51446,52218,52698,52980,53689,54481,55290};
        const string letters="ABCDEFGHJKLMNOPQRSTWXYZ";
        var result=new StringBuilder();var gb=Encoding.GetEncoding(936);
        foreach(char c in name){
            if(c<128){if(Char.IsLetterOrDigit(c))result.Append(c);continue;}
            var bytes=gb.GetBytes(new[]{c});if(bytes.Length!=2)continue;
            int v=bytes[0]*256+bytes[1];
            for(int i=0;i<letters.Length;i++)if(v>=points[i]&&v<points[i+1]){result.Append(letters[i]);break;}
        }
        return result.ToString();
    }
    static bool IsApp(string p){
        string ext=Path.GetExtension(p).ToLowerInvariant();
        return (ext==".exe"||ext==".lnk")&&Path.IsPathRooted(p)&&!p.StartsWith(@"\\");
    }
    static Entry Describe(string path,string name=null,bool modern=false){
        name=name??Path.GetFileNameWithoutExtension(path);
        string id;
        using(var sha=SHA256.Create())id=BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(path.ToUpperInvariant())),0,12).Replace("-","");
        string alt=modern?path.Split('!').Last():Path.GetFileNameWithoutExtension(path);
        if(name.Contains("网易云"))alt+=" netease cloudmusic wangyiyun wyy";
        if(name.Contains("微信"))alt+=" wx wechat weixin";
        if(name.Contains("Photoshop"))alt+=" ps";
        if(name.Contains("Visual Studio Code"))alt+=" vscode vsc";
        if(name.Contains("Chrome"))alt+=" 谷歌浏览器";
        return new Entry{path=path,id=id,name=name,alias=alt+" "+Initials(name),modern=modern};
    }
    static IEnumerable<string> Links(string dir,int depth){
        string[] paths,dirs;
        try{paths=Directory.GetFiles(dir,"*.lnk");dirs=depth>0?Directory.GetDirectories(dir):new string[0];}catch{yield break;}
        foreach(var path in paths)yield return path;
        foreach(var d in dirs){
            try{if((File.GetAttributes(d)&FileAttributes.ReparsePoint)!=0)continue;}catch{continue;}
            foreach(var p in Links(d,depth-1))yield return p;
        }
    }
    static List<Entry> Scan(string[] custom){
        var data=new List<Entry>();
        foreach(string path in custom)if(File.Exists(path))data.Add(Describe(path));
        foreach(var p in new[]{"explorer.exe|文件资源管理器","System32\\notepad.exe|记事本","System32\\calc.exe|计算器","System32\\mspaint.exe|画图"}){
            var parts=p.Split('|');string path=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),parts[0]);
            if(File.Exists(path))data.Add(Describe(path,parts[1]));
        }
        foreach(var folder in new[]{Environment.SpecialFolder.Programs,Environment.SpecialFolder.CommonPrograms,Environment.SpecialFolder.DesktopDirectory,Environment.SpecialFolder.CommonDesktopDirectory}){
            string dir=Environment.GetFolderPath(folder);
            foreach(string path in Links(dir,folder==Environment.SpecialFolder.Programs||folder==Environment.SpecialFolder.CommonPrograms?6:0)){
                if(!IsApp(path))continue;
                var name=Path.GetFileNameWithoutExtension(path);
                if(name.Contains("卸载")||name.IndexOf("uninstall",StringComparison.OrdinalIgnoreCase)>=0)continue;
                data.Add(Describe(path));
            }
        }
        foreach(var root in new[]{Registry.CurrentUser,Registry.LocalMachine}){
            try{
                using(var registry=root.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\App Paths")){
                    if(registry==null)continue;
                    foreach(string app in registry.GetSubKeyNames()){
                        try{
                            using(var sub=registry.OpenSubKey(app)){
                                var path=Environment.ExpandEnvironmentVariables((sub.GetValue(null,"") as string).Trim('"'));
                                if(IsApp(path)&&File.Exists(path))data.Add(Describe(path));
                            }
                        }catch{}
                    }
                }
            }catch{}
        }
        // Windows Store packages have no conventional Start Menu shortcut.
        try{
            dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application"));
            dynamic folder=shell.NameSpace("shell:AppsFolder");
            foreach(dynamic entry in folder.Items()){
                string path=entry.Path;
                if(!String.IsNullOrEmpty(path)&&System.Text.RegularExpressions.Regex.IsMatch(path,@"^[a-zA-Z0-9._-]+![a-zA-Z0-9._-]+$"))
                    data.Add(Describe(path,(string)entry.Name,true));
            }
            Marshal.ReleaseComObject(folder);Marshal.ReleaseComObject(shell);
        }catch{}
        return data.Where(a=>!String.IsNullOrWhiteSpace(a.name)).GroupBy(a=>a.name,StringComparer.OrdinalIgnoreCase).Select(g=>g.First()).Take(4000).ToList();
    }
    void Refresh(){
        if(scanning)return;
        scanning=true;
        string[] paths=extras.ToArray();
        var ui=source.Dispatcher;
        var thread=new Thread(()=>{
            var data=new List<Entry>();
            try{data=Scan(paths);}catch(Exception e){Island.Log("programs",e);}
            if(closed)return;
            ui.BeginInvoke(new Action(()=>{
                if(closed)return;
                scanning=false;catalog.Clear();
                foreach(var row in data)catalog[row.id]=row;
                foreach(var extra in extras){var row=Describe(extra);catalog[row.id]=row;}
                post(new{type="catalog",apps=catalog.Values.Select(a=>a.Public()).ToArray()});
            }));
        });
        thread.IsBackground=true;thread.SetApartmentState(ApartmentState.STA);thread.Start();
    }
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
    struct FileInfoNative{
        public IntPtr icon;public int index;public uint attributes;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=260)]public string display;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=80)]public string type;
    }
    [DllImport("shell32.dll",CharSet=CharSet.Unicode)]static extern IntPtr SHGetFileInfo(string path,uint attributes,out FileInfoNative info,uint size,uint flags);
    [DllImport("user32.dll")]static extern bool DestroyIcon(IntPtr h);
    void Icons(string list){
        var rows=list.Split(',').Distinct().Take(12).Where(id=>catalog.ContainsKey(id)&&!icons.Contains(id)).Select(id=>catalog[id]).ToArray();
        foreach(var row in rows)icons.Add(row.id);
        if(rows.Length==0)return;
        var ui=source.Dispatcher;
        ThreadPool.QueueUserWorkItem(delegate{
            foreach(var item in rows){
                if(closed)return;
                string value="";
                try{
                    FileInfoNative info;
                    if(!item.modern&&SHGetFileInfo(item.path,0,out info,(uint)Marshal.SizeOf(typeof(FileInfoNative)),0x100)!=IntPtr.Zero&&info.icon!=IntPtr.Zero){
                        try{
                            using(var image=System.Drawing.Icon.FromHandle(info.icon).ToBitmap())
                            using(var buffer=new MemoryStream()){
                                image.Save(buffer,System.Drawing.Imaging.ImageFormat.Png);
                                value="data:image/png;base64,"+Convert.ToBase64String(buffer.ToArray());
                            }
                        }finally{DestroyIcon(info.icon);}
                    }
                }catch{}
                if(!closed)ui.BeginInvoke(new Action(()=>{
                    post(new{type="appIcon",item=item.id,value});
                }));
            }
        });
    }
    public void Initialize(){Keys("");icons.Clear();Refresh();}
    public bool Handle(string type,Dictionary<string,object> msg){
        switch(type){
            case "icons":Icons((string)msg["items"]);return true;
            case "refreshApps":Refresh();return true;
            case "recording":recording=(bool)msg["active"];return true;
            case "setKey":recording=false;if(!checking)Change((string)msg["action"],(int)msg["value"]);return true;
            case "chooseApp":
                if(checking)return true;
                try{
                    using(var dialog=new Forms.OpenFileDialog{Filter="程序和快捷方式|*.exe;*.lnk",RestoreDirectory=true,Title="固定常用程序"}){
                        if(dialog.ShowDialog()!=Forms.DialogResult.OK||!IsApp(dialog.FileName))return true;
                        var app=Describe(dialog.FileName);
                        if(!extras.Contains(app.path)){extras.Add(app.path);File.WriteAllLines(Path.Combine(storage,"apps.txt"),extras);}
                        catalog[app.id]=app;post(new{type="chosenApp",app=app.Public()});
                    }
                }catch{post(new{type="tip",text="无法添加此程序"});}
                finally{post(new{type="dialogClosed"});}
                return true;
            case "launchApp":
                Entry entry;
                if(checking||!catalog.TryGetValue((string)msg["item"],out entry))return true;
                try{
                    var info=entry.modern?new ProcessStartInfo("explorer.exe",@"shell:AppsFolder\"+entry.path):new ProcessStartInfo(entry.path);
                    if(!entry.modern&&entry.path.EndsWith(".exe",StringComparison.OrdinalIgnoreCase))info.WorkingDirectory=Path.GetDirectoryName(entry.path);
                    info.UseShellExecute=true;
                    using(Process.Start(info)){}
                    post(new{type="launched"});
                }catch{post(new{type="tip",text="程序启动失败，请刷新或重新固定"});}
                return true;
        }
        return false;
    }
    public void Dispose(){
        closed=true;source.RemoveHook(Hook);
        foreach(int n in ids.Values)if(!checking)UnregisterHotKey(source.Handle,n);
    }
}
