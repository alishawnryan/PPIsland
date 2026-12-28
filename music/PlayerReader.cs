// Playback state, transport and current-track heart for CloudMusic only.
using System.Collections.Concurrent;
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using NativeUI;
internal static class PlayerReader {
    delegate bool EnumProc(IntPtr window, IntPtr param);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr param);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out int pid);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd,StringBuilder name,int size);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd,StringBuilder title,int cap);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    static readonly JavaScriptSerializer json=new JavaScriptSerializer();
    static bool diagnostic,validateOnly;
    static string lastTitle;
    static string Title(IntPtr h) {
        var sb=new StringBuilder(512);GetWindowText(h,sb,512);return sb.ToString();
    }
    static IUIAutomation ui=new CUIAutomation();
    static IUIAutomationCacheRequest cache=BuildRequest();
    static IUIAutomationCondition all=ui.CreateTrueCondition();
    static IUIAutomationCacheRequest BuildRequest(){
        var request=ui.CreateCacheRequest();
        foreach(int p in new int[]{30001,30003,30005,30011})request.AddProperty(p);
        return request;
    }

    static IUIAutomationElement root,play,list;
    static IntPtr active;
    static long refreshAt;
    static readonly Stopwatch clock=Stopwatch.StartNew();
    static string lastLine;
    static long readAt;
    static string Caption(){
        if(list==null)return null;
        var viewport=list.CurrentBoundingRectangle;
        int center=viewport.top+(int)((viewport.bottom-viewport.top)*.30);
        string line=null;
        var items=list.FindAllBuildCache(TreeScope.TreeScope_Descendants,all,cache);
        int count=items.Length, distance=45;
        for(int i=0;i<count;i++){
            var e=items.GetElement(i);
            if(e.CachedControlType==50020){
                var b=e.CachedBoundingRectangle;
                int d=Math.Abs((b.top+b.bottom)/2-center);
                if(d<distance && b.bottom>b.top && !String.IsNullOrEmpty(e.CachedName)){
                    distance=d;
                    line=e.CachedName;
                }
            }
            Marshal.ReleaseComObject(e);
        }
        Marshal.ReleaseComObject(items);
        return line;
    }
    static IUIAutomationElement ById(string id){
        var cond=ui.CreatePropertyCondition(30011,id);
        try{return root.FindFirst(TreeScope.TreeScope_Descendants,cond);}
        finally{Marshal.ReleaseComObject(cond);}
    }
    // Only a named heart in the same row as the NetEase minibar can be
    // acted on. The nearby 'collect' command opens a playlist picker.
    static IUIAutomationElement heart;
    static bool? liked;
    static string heartToken;
    static long readHeartAt;
    static void ForgetHeart(){
        heart=null;liked=null;readHeartAt=0;heartToken=null;
    }
    internal static bool? HeartLabel(string description){
        if(String.IsNullOrWhiteSpace(description))return null;
        string action=description.Split('(','（')[0].Trim();
        if(action=="喜欢"||action=="添加喜欢"||action=="添加到我喜欢的音乐")return false;
        if(action=="取消喜欢"||action=="已喜欢"||action=="取消我喜欢"||action=="从我喜欢的音乐中移除")return true;
        return null;
    }
    static bool InBar(tagRECT b,tagRECT anchor){
        int w=b.right-b.left,h=b.bottom-b.top;
        return w>=10&&w<80&&h>=10&&h<80&&b.right<anchor.left&&
            Math.Abs(b.top+b.bottom-anchor.top-anchor.bottom)<=44;
    }
    static IUIAutomationInvokePattern ReadHeart(bool fresh,out bool? state){
        state=null;
        try{
            if(root==null||play==null||play.CurrentAutomationId!="btn_pc_minibar_play")return null;
            var anchor=play.CurrentBoundingRectangle;
            if(fresh)heart=null;
            if(heart==null){
                var condition=ui.CreatePropertyCondition(30003,50006); // Image
                var icons=root.FindAllBuildCache(TreeScope.TreeScope_Descendants,condition,cache);
                try{
                    for(int i=0;i<icons.Length;i++){
                        var item=icons.GetElement(i);
                        string label=item.CachedName??"";
                        if((label.IndexOf("like",StringComparison.OrdinalIgnoreCase)>=0||label.Contains("喜欢"))&&
                           InBar(item.CachedBoundingRectangle,anchor)){
                            if(heart!=null){heart=null;return null;}
                            heart=item;
                        }else Marshal.ReleaseComObject(item);
                    }
                }finally{Marshal.ReleaseComObject(icons);Marshal.ReleaseComObject(condition);}
            }
            if(heart==null||!InBar(heart.CurrentBoundingRectangle,anchor)){heart=null;return null;}
            var child=heart.GetCurrentPattern(10018) as IUIAutomationLegacyIAccessiblePattern;
            var status=HeartLabel(child==null?null:child.CurrentDescription);
            if(!status.HasValue){heart=null;return null;}
            var button=ui.ControlViewWalker.GetParentElement(heart);
            if(button==null||button.CurrentControlType!=50000||button.CurrentIsEnabled!=1||
                !InBar(button.CurrentBoundingRectangle,anchor)||
                !(button.CurrentName??"").StartsWith(heart.CurrentName,StringComparison.OrdinalIgnoreCase)){
                heart=null;return null;
            }
            var invoke=button.GetCurrentPattern(10000) as IUIAutomationInvokePattern;
            if(invoke!=null)state=status;
            return invoke;
        }catch{heart=null;return null;}
    }
    static bool ChangeHeart(bool want,string token){
        if(token==null||token!=heartToken||!liked.HasValue||liked.Value==want)return false;
        bool? before;
        var invoke=ReadHeart(true,out before);
        if(invoke==null||before!=liked||before==want||Title(active)!=lastTitle)return false;
        if(validateOnly)return true;
        // Never retry a toggle. Only report success after observing the new
        // accessible state, including when the client replaces the icon.
        invoke.Invoke();
        heart=null;readHeartAt=0;
        for(int i=0;i<9;i++){
            Thread.Sleep(125);
            if(Title(active)!=lastTitle)return false;
            ReadHeart(false,out liked);
            if(liked==want)return Title(active)==lastTitle;
        }
        return false;
    }
    static object Read(){
        var owned=new HashSet<int>();
        foreach(var p in Process.GetProcessesByName("cloudmusic"))using(p){owned.Add(p.Id);}
        if(owned.Count==0){ForgetHeart();return null;}
        IntPtr win=IntPtr.Zero;int best=-1;
        EnumWindows((h,unused)=>{
            int pid;GetWindowThreadProcessId(h,out pid);
            if(!owned.Contains(pid))return true;
            string name=Title(h);
            if(!name.Contains(" - "))return true;
            var type=new StringBuilder(200);GetClassName(h,type,type.Capacity);
            if(diagnostic)Console.WriteLine("NetEase host="+type+" visible="+IsWindowVisible(h)+" iconic="+IsIconic(h));
            if(type.ToString()!="OrpheusBrowserHost")return true;
            int rank=(IsWindowVisible(h)?10:0)+(h==active?1:0);
            if(rank>best){best=rank;win=h;}
            return true;
        },IntPtr.Zero);
        if(win==IntPtr.Zero){ForgetHeart();return null;}
        string title=Title(win);
        if(active!=win||root==null){
            ForgetHeart();active=win; root=ui.ElementFromHandle(win);
            refreshAt=readAt=0; play=list=null; lastLine=null;
        }
        if(lastTitle!=title){
            ForgetHeart();lastTitle=title;lastLine=null;refreshAt=readAt=0;
        }
        if(heartToken==null)heartToken=Guid.NewGuid().ToString("N");
        bool hidden=!IsWindowVisible(win);
        bool minimized=IsIconic(win)||hidden;
        PlaybackBar.Prepare(win,diagnostic);
        if(clock.ElapsedMilliseconds>=refreshAt){
            play=ById("btn_pc_minibar_play");
            list=!minimized&&play!=null && play.CurrentControlType==50000?ById("mod_pc_lyric_record"):null;
            refreshAt=clock.ElapsedMilliseconds+(play==null?1800:list==null?18000:7500);
        }
        string state=null;
        if(play!=null){
            try{state=play.CurrentName;if(String.IsNullOrEmpty(state))refreshAt=0;}catch(COMException){play=null;list=null;refreshAt=0;}
        }
        if(state==null)state=PlaybackBar.ControlName("play");
        bool? playing=null;
        if(state=="pause"||state=="暂停")playing=true;
        if(state=="play"||state=="播放")playing=false;
        bool? audible=minimized&&playing==null||diagnostic ? PlayerActivity.Audible(owned):null;
        if(clock.ElapsedMilliseconds>=readAt || diagnostic){
            try{lastLine=minimized?null:Caption();}
            catch(COMException){list=null;lastLine=null;refreshAt=0;}
            readAt=clock.ElapsedMilliseconds+420;
        }
        if(diagnostic||clock.ElapsedMilliseconds>=readHeartAt){
            ReadHeart(false,out liked);
            readHeartAt=clock.ElapsedMilliseconds+(liked.HasValue?1150:4000);
            if(diagnostic)Console.WriteLine("NetEase heart: "+(!liked.HasValue?"unavailable":liked.Value?"liked":"not liked"));
        }
        var ratio=PlaybackBar.Read(win,root.CurrentBoundingRectangle,minimized,diagnostic);
        if(diagnostic){
            PlaybackBar.Inspect(win);
            foreach(string cmd in new[]{"prev","play","next"}){
                try{var target=Transport(cmd);Console.WriteLine(cmd+": "+(target==null?"missing":target.CurrentName+" enabled="+target.CurrentIsEnabled));}catch(Exception ex){Console.WriteLine(cmd+" "+ex.GetType().Name);}
            }
        }
        if(Title(win)!=title){ForgetHeart();return null;}
        bool seekable=ratio.HasValue&&PlaybackBar.Ready(win);
        return new {title,ratio,playing,audible,liked,heartToken=liked.HasValue?heartToken:null,line=diagnostic?null:lastLine,hasLine=lastLine!=null,minimized,hidden,seekable,validateOnly};
    }

    // The web page cannot choose a process, element or keyboard shortcut.
    // Use the player-specific transport accessible controls without bringing
    // the application forward or broadcasting global media keys.
    static IUIAutomationElement Transport(string cmd) {
        if(active==IntPtr.Zero||root==null||Title(active)!=lastTitle)return null;
        if(play==null)play=ById("btn_pc_minibar_play");
        if(play==null||play.CurrentAutomationId!="btn_pc_minibar_play")return null;
        if(cmd=="play"||cmd=="pause")return play;
        if(cmd!="prev"&&cmd!="next")return null;
        var tree=ui.ControlViewWalker;
        var target=cmd=="prev"?tree.GetPreviousSiblingElement(play):tree.GetNextSiblingElement(play);
        string label=cmd=="prev"?"pre":"next";
        if(target!=null&&target.CurrentName==label&&target.CurrentControlType==50000)return target;
        // Some versions wrap buttons in groups. Restrict the fallback to the
        // nearest matching button in the same playback strip.
        var cond=ui.CreatePropertyCondition(30005,label);
        var candidates=root.FindAll(TreeScope.TreeScope_Descendants,cond);
        var origin=play.CurrentBoundingRectangle;
        int best=240;
        IUIAutomationElement selected=null;
        for(int i=0;i<candidates.Length;i++){
            var e=candidates.GetElement(i);
            if(e.CurrentControlType!=50000)continue;
            var r=e.CurrentBoundingRectangle;
            int dx=(r.left+r.right-origin.left-origin.right)/2;
            int dy=(r.top+r.bottom-origin.top-origin.bottom)/2;
            if(Math.Abs(dy)>24||Math.Abs(dx)>=best||(cmd=="prev"?dx>=0:dx<=0))continue;
            selected=e;best=Math.Abs(dx);
        }
        return selected;
    }
    static bool Resume(){
        // If the player has a queue but has not published a title yet, only
        // use a positively identified playback button in its own CEF surface.
        try{
            var ids=new HashSet<int>();
            foreach(var p in Process.GetProcessesByName("cloudmusic"))using(p)ids.Add(p.Id);
            IntPtr host=IntPtr.Zero;
            EnumWindows((h,unused)=>{
                int pid;GetWindowThreadProcessId(h,out pid);
                if(!ids.Contains(pid))return true;
                var name=new StringBuilder(100);GetClassName(h,name,100);
                if(name.ToString()!="OrpheusBrowserHost")return true;
                host=h;return false;
            },IntPtr.Zero);
            if(host==IntPtr.Zero)return false;
            PlaybackBar.Prepare(host,false);
            return PlaybackBar.Command("play",validateOnly);
        }catch{return false;}
    }
    static bool Execute(string cmd){
        try{
            int pid;
            GetWindowThreadProcessId(active,out pid);
            using(var p=Process.GetProcessById(pid)){
                if(!String.Equals(p.ProcessName,"cloudmusic",StringComparison.OrdinalIgnoreCase))return false;
            }
            if(Title(active)!=lastTitle)return false;
            if(cmd.StartsWith("like:",StringComparison.Ordinal)||cmd.StartsWith("unlike:",StringComparison.Ordinal))
                return ChangeHeart(cmd[0]=='l',cmd.Substring(cmd.IndexOf(':')+1));
            if(cmd.StartsWith("seek:",StringComparison.Ordinal)){
                int units;
                return Int32.TryParse(cmd.Substring(5),out units)&&units>=0&&units<=1000000&&
                    PlaybackBar.Seek(active,units/1000000.0,validateOnly);
            }
            if(cmd=="play"||cmd=="pause")return PlaybackBar.Command(cmd,validateOnly);
            var target=Transport(cmd);
            if(target==null||target.CurrentIsEnabled==0)return PlaybackBar.Command(cmd,validateOnly);
            var invoke=target.GetCurrentPattern(10000) as IUIAutomationInvokePattern;
            // Desktop smoke test resolves the same buttons and patterns, but
            // must never change playback or move the user's queue.
            if(validateOnly)return invoke!=null||target.GetCurrentPattern(10018) is IUIAutomationLegacyIAccessiblePattern;
            if(invoke!=null)invoke.Invoke();
            else{
                var legacy=target.GetCurrentPattern(10018) as IUIAutomationLegacyIAccessiblePattern;
                if(legacy==null)return false;
                legacy.DoDefaultAction();
            }
            readAt=0;
            return true;
        }catch{refreshAt=0;return false;}
    }
    static readonly BlockingCollection<string> requests=new BlockingCollection<string>(2);
    static void ReadControls(){
        string line;
        while((line=Console.ReadLine())!=null)requests.TryAdd(line);
        requests.CompleteAdding();
    }
    [MTAThread] static void Main(string[] args){
        SetProcessDPIAware();
        Console.OutputEncoding=new UTF8Encoding(false);
        diagnostic=args.Contains("--inspect");
        validateOnly=args.Contains("--validate-controls");
        bool stream=args.Contains("--stream");
        if(!stream)diagnostic=true;
        PlayerActivity.Debug=diagnostic;
        bool controls=stream&&args.Contains("--controls");
        if(controls)new Thread(ReadControls){IsBackground=true}.Start();
        do {
            var w=Stopwatch.StartNew();
            object value=null;
            try{ value=Read(); }
            catch(Exception ex){if(diagnostic)Console.WriteLine(ex.GetType().Name);root=null;}
            Console.WriteLine(json.Serialize(value));
            if(diagnostic)Console.WriteLine(w.ElapsedMilliseconds+" ms");
            if(!stream)break;
            int delay=(int)Math.Max(45,(value==null?1000:200)-w.ElapsedMilliseconds);
            if(controls){
                string command;
                if(requests.TryTake(out command,delay)){
                    string[] fields=command.Split('|');
                    bool ok=fields.Length==2&&(fields[1]=="resume"?Resume():value!=null&&Execute(fields[1]));
                    Console.WriteLine(json.Serialize(new {ack=fields[0],ok}));
                }
                if(requests.IsCompleted)break;
            }else Thread.Sleep(delay);
        }while(true);
    }
}
