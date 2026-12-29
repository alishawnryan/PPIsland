using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

// The desktop UI never receives a path, the full playlist or any account data.
internal sealed class PlayingList {
    readonly string path=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "NetEase","CloudMusic","webdata","file","playingList");
    string title;
    long timestamp;
    long size=-1;
    long checkAt;
    readonly Stopwatch watch=Stopwatch.StartNew();
    public sealed class Artist { public string name {get;set;} }
    public sealed class Song {
        public string name {get;set;}
        public Artist[] artists {get;set;}
        public long id {get;set;}
        public long duration {get;set;}
    }
    public sealed class Entry { public Song track {get;set;} }
    public sealed class Data { public Entry[] list {get;set;} }
    public sealed class Track {
        public string provider="netease";
        public string id,name,artist;
        public long duration;
    }
    Track current;
    static string Normalize(string t){
        return Regex.Replace(t.Normalize(NormalizationForm.FormKC).ToLowerInvariant(),@"[\s/&、,·]+","");
    }
    public static Track Find(string text,string windowTitle){
        var parsed=new JavaScriptSerializer { MaxJsonLength=64*1024*1024 }.Deserialize<Data>(text);
        if(parsed==null||parsed.list==null)return null;
        Track result=null;
        string expected=Normalize(windowTitle);
        foreach(var row in parsed.list){
            var song=row==null?null:row.track;
            if(song==null||song.artists==null||String.IsNullOrEmpty(song.name)||song.id<=0||song.duration<=0)continue;
            string artist=string.Join(" / ",song.artists.Where(a=>a!=null&&!String.IsNullOrEmpty(a.name)).Select(a=>a.name));
            if(String.IsNullOrEmpty(artist)||Normalize(song.name+" - "+artist)!=expected)continue;
            string id=song.id.ToString(System.Globalization.CultureInfo.InvariantCulture);
            if(result!=null&&result.id!=id)return null;
            result=new Track{id=id,name=song.name,artist=artist,duration=song.duration};
        }
        return result;
    }
    public Track Match(string windowTitle){
        long now=watch.ElapsedMilliseconds;
        if(title==windowTitle&&now<checkAt)return current;
        checkAt=now+1000;
        try{
            var f=new FileInfo(path);
            if(!f.Exists||f.Length>64*1024*1024)throw new IOException();
            if(title==windowTitle&&f.LastWriteTimeUtc.Ticks==timestamp&&size==f.Length)return current;
            using(var s=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete))
            using(var r=new StreamReader(s,Encoding.UTF8,true))current=Find(r.ReadToEnd(),windowTitle);
            timestamp=f.LastWriteTimeUtc.Ticks;size=f.Length;
        }catch{current=null;size=-1;}
        title=windowTitle;
        return current;
    }
}

internal sealed class PlayerSession:IDisposable {
    delegate bool WindowVisitor(IntPtr hwnd,IntPtr param);
    [DllImport("user32.dll")]static extern bool EnumWindows(WindowVisitor visitor,IntPtr param);
    [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr handle,out int pid);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr handle,StringBuilder text,int capacity);
    [DllImport("user32.dll")]static extern bool ShowWindowAsync(IntPtr handle,int command);
    [DllImport("user32.dll")]static extern bool IsIconic(IntPtr handle);
    [DllImport("user32.dll")]static extern bool SetForegroundWindow(IntPtr handle);
    public static bool OpenPlayer(){
        // Only the dedicated source button is allowed to bring up this window.
        try{
            var ids=new HashSet<int>();
            foreach(var p in Process.GetProcessesByName("cloudmusic"))using(p)ids.Add(p.Id);
            IntPtr host=IntPtr.Zero;
            EnumWindows((h,state)=>{
                int pid;GetWindowThreadProcessId(h,out pid);
                if(!ids.Contains(pid))return true;
                var name=new StringBuilder(96);GetClassName(h,name,name.Capacity);
                if(name.ToString()!="OrpheusBrowserHost")return true;
                host=h;return false;
            },IntPtr.Zero);
            if(host!=IntPtr.Zero){
                ShowWindowAsync(host,IsIconic(host)?9:5);SetForegroundWindow(host);return true;
            }
        }catch{}
        const string path=@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\cloudmusic.exe";
        foreach(var hive in new[]{Microsoft.Win32.Registry.CurrentUser,Microsoft.Win32.Registry.LocalMachine}){
            try{
                using(var key=hive.OpenSubKey(path)){
                    var exe=key==null?null:(key.GetValue(null) as string);
                    if(String.IsNullOrWhiteSpace(exe))continue;
                    exe=exe.Trim('"');
                    if(!File.Exists(exe)||!Path.IsPathRooted(exe)||!String.Equals(Path.GetFileName(exe),"cloudmusic.exe",StringComparison.OrdinalIgnoreCase))continue;
                    using(var started=Process.Start(new ProcessStartInfo(exe){UseShellExecute=false,WorkingDirectory=Path.GetDirectoryName(exe)}))return true;
                }
            }catch{}
        }
        return false;
    }
    readonly string transportFolder;
    readonly Action<object> send;
    readonly PlayingList list=new PlayingList();
    readonly HttpClient http;
    readonly bool validateOnly;
    readonly Stopwatch watch=Stopwatch.StartNew();
    readonly object gate=new object();
    Process worker;
    volatile bool closed;
    string title,trackId,heartToken;
    bool? liked;
    long last,command;
    int commandId;
    public PlayerSession(Action<object> callback,bool check=false,string folder=null){
        transportFolder=folder??AppDomain.CurrentDomain.BaseDirectory;
        send=callback;
        validateOnly=check;
        http=new HttpClient(new HttpClientHandler{
            AllowAutoRedirect=false,UseCookies=false,AutomaticDecompression=DecompressionMethods.Deflate|DecompressionMethods.GZip
        }){Timeout=TimeSpan.FromSeconds(7),MaxResponseContentBufferSize=2097152};
        http.DefaultRequestHeaders.Referrer=new Uri("https://music.163.com/");
        http.DefaultRequestHeaders.UserAgent.ParseAdd("Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
        var thread=new Thread(ReadLoop){IsBackground=true,Name="PP • NetEase"};
        thread.Start();
    }
    void ReadLoop(){
        var serializer=new JavaScriptSerializer();
        while(!closed){
            try{
                string file=Path.Combine(transportFolder,"PlayerTransport.exe");
                string args=validateOnly?"--stream --controls --validate-controls":"--stream --controls";
                var start=new ProcessStartInfo(file,args){
                    UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardOutput=true,
                    StandardOutputEncoding=new UTF8Encoding(false),WorkingDirectory=transportFolder
                };
                using(var p=Process.Start(start)){
                    try {
                        lock(gate){if(closed)return;worker=p;last=watch.ElapsedMilliseconds;}
                        string line;
                        while(!closed&&(line=p.StandardOutput.ReadLine())!=null){
                            if(line.Length>16384)continue;
                            var raw=serializer.Deserialize<Dictionary<string,object>>(line);
                            if(raw!=null&&raw.ContainsKey("ack")){
                                int id;
                                if(Int32.TryParse(Convert.ToString(raw["ack"]),out id)){
                                    lock(gate){if(commandId!=id)continue;commandId=0;}
                                    send(new {type="reply",id,ok=Object.Equals(raw["ok"],true)});
                                }
                                continue;
                            }
                            var name=raw==null?null:raw["title"] as string;
                            var track=name==null?null:list.Match(name);
                            lock(gate){
                                title=name;trackId=track==null?null:track.id;last=watch.ElapsedMilliseconds;
                                heartToken=raw!=null&&raw.ContainsKey("heartToken")?raw["heartToken"] as string:null;
                                liked=raw!=null&&raw.ContainsKey("liked")?raw["liked"] as bool?:null;
                            }
                            send(new {type="sample",raw,track});
                        }
                    } finally{
                        lock(gate){worker=null;title=trackId=heartToken=null;liked=null;commandId=0;}
                        try{if(!p.HasExited)p.Kill();}catch{}
                    }
                }
            }catch(Exception ex){Island.Log("reader",ex);}
            if(!closed){
                send(new {type="sample",raw=(object)null});
                Thread.Sleep(1800);
            }
        }
    }
    public void Health(){
        lock(gate){
            if(worker==null||watch.ElapsedMilliseconds-last<12500)return;
            try{if(!worker.HasExited)worker.Kill();}catch{}
        }
    }
    public async void Control(int id,string action,string expected,double ratio,string token=null){
        bool resume=action=="play"&&String.IsNullOrEmpty(expected);
        if(action=="play"||action=="pause"){
            lock(gate){
                if(!resume&&(title!=expected||watch.ElapsedMilliseconds-last>3100)){send(new{type="reply",id,ok=false,stale=true});return;}
            }
            if(await BackgroundPlayer.TryPlay(action=="play",validateOnly,expected)&&!validateOnly){
                if(!closed)send(new{type="reply",id,ok=true});
                return;
            }
        }
        lock(gate){
            bool changeHeart=(action=="like"||action=="unlike")&&token!=null&&token==heartToken&&
                liked.HasValue&&liked.Value!=(action=="like");
            if(!closed&&worker!=null&&(resume||title!=null&&title==expected)&&watch.ElapsedMilliseconds-last<3100&&
               (changeHeart||action=="play"||action=="pause"||action=="prev"||action=="next"||action=="seek"&&ratio>=0&&ratio<=1)&&
               (commandId==0||watch.ElapsedMilliseconds-command>4400)){
                try{
                    commandId=id;command=watch.ElapsedMilliseconds;
                    if(resume)action="resume";
                    if(changeHeart)action+=":"+heartToken;
                    if(action=="seek")action="seek:"+((int)Math.Round(ratio*1000000)).ToString(System.Globalization.CultureInfo.InvariantCulture);
                    worker.StandardInput.WriteLine(id.ToString()+"|"+action);
                    worker.StandardInput.Flush();
                    return;
                }catch{commandId=0;}
            }
        }
        send(new {type="reply",id,ok=false,stale=true});
    }
    public async void Lyrics(int id,string value){
        bool allowed;
        lock(gate)allowed=value!=null&&value==trackId&&Regex.IsMatch(value,@"^[0-9]{1,16}$");
        if(allowed){
            try{
                var body=await http.GetStringAsync("https://music.163.com/api/song/lyric?id="+value+"&lv=-1&tv=-1&kv=-1");
                if(!closed)send(new {type="reply",id,ok=true,body});
                return;
            }catch(Exception ex){if(!closed)Island.Log("lyrics",ex);}
        }
        if(!closed)send(new {type="reply",id,ok=false});
    }
    public void Dispose(){
        closed=true;
        http.Dispose();
        lock(gate){
            if(worker==null)return;
            try{worker.StandardInput.Close();}catch{}
            try{if(!worker.HasExited)worker.Kill();}catch{}
        }
    }
}
