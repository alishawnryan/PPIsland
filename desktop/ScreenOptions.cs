using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Windows.Interop;
using Forms=System.Windows.Forms;

internal sealed partial class Island {
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
    struct DisplayDevice {
        public int size;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)]public string device;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=128)]public string description;
        public int flags;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=128)]public string id;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=128)]public string key;
    }
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern bool EnumDisplayDevices(string device,int index,ref DisplayDevice data,int flags);
    sealed class DisplayEntry {
        public string Id,Key;
        public IntPtr Handle;
        public int Number,Width,Height;
        public bool Primary;
    }
    DisplayEntry[] displayList=new DisplayEntry[0];
    string pinnedKey="";
    IntPtr fixedDisplay;
    Forms.ToolStripMenuItem edgeOption;
    void ReadDisplayOptions(string path){
        try{
            if(!File.Exists(path))return;
            foreach(string line in File.ReadAllLines(path)){
                if(line.StartsWith("screen=",StringComparison.Ordinal))pinnedKey=line.Substring(7);
                if(line.StartsWith("hideGame=",StringComparison.Ordinal))hideGame=line=="hideGame=on";
                if(line.StartsWith("fullscreen=",StringComparison.Ordinal))autoEdge=line!="fullscreen=off";
                if(line.StartsWith("motion=",StringComparison.Ordinal))motionEnabled=line!="motion=off";
            }
        }catch(Exception e){Log("options read",e);}
    }
    static IntPtr ScreenHandle(Forms.Screen screen){
        var b=screen.Bounds;
        return MonitorFromPoint(new Pixel{x=b.Left+b.Width/2,y=b.Top+b.Height/2},2);
    }
    void RefreshScreens(){
        // Persist the device interface when possible. DISPLAY numbers can change
        // after unplugging a monitor, and HMONITOR is valid only for this layout.
        displayList=Forms.Screen.AllScreens.Select((screen,index)=>{
            string id=screen.DeviceName,key=id;
            var dev=new DisplayDevice{size=Marshal.SizeOf(typeof(DisplayDevice))};
            if(EnumDisplayDevices(id,0,ref dev,1)&&!String.IsNullOrEmpty(dev.id))key=dev.id;
            int number;
            if(!Int32.TryParse(id.Substring(id.LastIndexOf('Y')+1),out number))number=index+1;
            return new DisplayEntry{Id=id,Key=key,Number=number,Handle=ScreenHandle(screen),
                Width=screen.Bounds.Width,Height=screen.Bounds.Height,Primary=screen.Primary};
        }).OrderBy(d=>d.Number).ToArray();
        ResolvePinned();
    }
    DisplayEntry Pinned(){
        return displayList.FirstOrDefault(d=>String.Equals(d.Key,pinnedKey,StringComparison.OrdinalIgnoreCase));
    }
    void ResolvePinned(){
        var d=Pinned();
        if(pinnedKey!=""&&d==null)d=displayList.FirstOrDefault(x=>x.Primary)??displayList.FirstOrDefault();
        fixedDisplay=d==null?IntPtr.Zero:d.Handle;
    }
    IntPtr TargetDisplay(){
        return fixedDisplay==IntPtr.Zero?CursorDisplay():fixedDisplay;
    }
    void SendScreens(string note=""){
        if(!ready)return;
        var pinned=Pinned();
        var current=displayList.FirstOrDefault(d=>d.Handle==monitor);
        Send(new{type="displaySettings",autoEdge,hideGame,note,
            pinned=pinned!=null?pinned.Id:pinnedKey==""?"":"disconnected",
            current=current==null?"":current.Id,
            screens=displayList.Select(d=>new{id=d.Id,number=d.Number,width=d.Width,height=d.Height,primary=d.Primary}).ToArray()});
    }
    void ScreensChanged(){
        if(closed)return;
        RefreshScreens();Place();SendScreens();CheckFullscreen(true);
    }
    bool HandleScreenSettings(string type,Dictionary<string,object> msg){
        if(type=="displayConfig"){SendScreens();return true;}
        if(type!="setDisplay")return false;
        string previous=pinnedKey;bool enabled=autoEdge,wasHidden=hideGame;
        object value;
        if(msg.TryGetValue("pinned",out value)&&value is string){
            string id=(string)value;
            var item=displayList.FirstOrDefault(d=>d.Id==id);
            if(id!=""&&item==null){SendScreens("屏幕已断开，请重新选择");return true;}
            pinnedKey=item==null?"":item.Key;
        }
        if(msg.TryGetValue("autoEdge",out value)&&value is bool)autoEdge=(bool)value;
        if(msg.TryGetValue("hideGame",out value)&&value is bool)hideGame=(bool)value;
        if(!checking&&!preview&&!SaveOptions()){
            pinnedKey=previous;autoEdge=enabled;hideGame=wasHidden;SendScreens("未能保存，已保留原设置");return true;
        }
        if(edgeOption!=null)edgeOption.Checked=autoEdge;
        ResolvePinned();Place();SendScreens();CheckFullscreen(true);
        return true;
    }
    bool VerifyScreenChoice(){
        var original=pinnedKey;var oldHide=hideGame;
        var path=Path.Combine(dataDir,"display-test-"+Guid.NewGuid().ToString("N")+".txt");
        try{
            foreach(var d in displayList){
                HandleScreenSettings("setDisplay",new Dictionary<string,object>{{"pinned",d.Id}});
                if(TargetDisplay()!=d.Handle||monitor!=d.Handle)return false;
                hideGame=true;WriteOptions(path);hideGame=false;
                pinnedKey="";ResolvePinned();
                ReadDisplayOptions(path);ResolvePinned();
                if(!hideGame||pinnedKey!=d.Key||TargetDisplay()!=d.Handle)return false;
            }
            pinnedKey="missing-fixture";ResolvePinned();
            if(TargetDisplay()!=displayList.First(d=>d.Primary).Handle||Pinned()!=null)return false;
            HandleScreenSettings("setDisplay",new Dictionary<string,object>{{"pinned",""}});
            return fixedDisplay==IntPtr.Zero;
        }finally{
            hideGame=oldHide;pinnedKey=original;ResolvePinned();Place();SendScreens();
            if(File.Exists(path))File.Delete(path);
        }
    }
}
