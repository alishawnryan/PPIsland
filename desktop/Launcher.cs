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
    readonly string storage;
    readonly Action<object> post;
    readonly Action<string> show;
    readonly HwndSource source;
    readonly JavaScriptSerializer json=new JavaScriptSerializer();
    readonly Dictionary<string,int> wanted=new Dictionary<string,int>();
    readonly Dictionary<string,int> ids=new Dictionary<string,int>();
    static readonly string[] actions={"search","music","todo","share","settings","slot1","slot2","slot3","slot4","slot5","slot6","screenshot","translate"};
    readonly bool checking;
    readonly Dictionary<string,int> inactive=new Dictionary<string,int>();
    int nextId=1024;
    bool fallback,recording;
    [DllImport("user32.dll",SetLastError=true)]static extern bool RegisterHotKey(IntPtr h,int id,uint mods,uint key);
    [DllImport("user32.dll")]static extern bool UnregisterHotKey(IntPtr h,int id);
    public Launcher(IntPtr hwnd,string dir,Action<object> send,Action<string> open,bool test,Func<string,bool> enabled=null){
        source=HwndSource.FromHwnd(hwnd);storage=dir;post=send;show=open;checking=test;
        source.AddHook(Hook);
        var keys=new Dictionary<string,int>{{"search",288}};
        try{keys=json.Deserialize<Dictionary<string,int>>(File.ReadAllText(Path.Combine(storage,"keys.json")))??keys;}catch{}
        // Migrate old profiles in memory. An explicit 0 means the shortcut was cleared.
        const int altS=256+(int)Forms.Keys.S;
        if(!keys.ContainsKey("screenshot"))keys["screenshot"]=keys.ContainsValue(altS)?0:altS;
        const int altT=256+(int)Forms.Keys.T;
        if(!keys.ContainsKey("translate"))keys["translate"]=keys.ContainsValue(altT)?0:altT;
        foreach(var a in actions)if(keys.ContainsKey(a)&&Valid(keys[a])){
            if(enabled==null||enabled(a))Bind(a,keys[a],true);
            else inactive[a]=keys[a];
        }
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
        if(!actions.Contains(action)||!Valid(value)||inactive.ContainsKey(action)||value!=0&&inactive.ContainsValue(value))return false;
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
            foreach(var pair in inactive)saved[pair.Key]=pair.Value;
            if(fallback&&action!="search")saved["search"]=288;
            File.WriteAllText(Path.Combine(storage,"keys.json"),json.Serialize(saved));
            if(action=="search")fallback=false;
            Keys("已保存，立即生效");
        }
        catch{Bind(action,old);Keys("保存失败，请检查目录权限");}
    }
    public void Initialize(){Keys("");}
    public bool Handle(string type,Dictionary<string,object> msg){
        if(type=="recording"){recording=(bool)msg["active"];return true;}
        if(type=="setKey"){recording=false;if(!checking)Change((string)msg["action"],(int)msg["value"]);return true;}
        return false;
    }
    public void Dispose(){
        source.RemoveHook(Hook);
        foreach(int n in ids.Values)if(!checking)UnregisterHotKey(source.Handle,n);
    }
}
