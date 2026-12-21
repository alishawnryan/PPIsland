// Checks only the render-session meter belonging to the music player. No
// microphone access, audio capture, volume control, or media-service dependency.
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
internal static class PlayerActivity {
    [ComImport,Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class DeviceEnumerator {}
    [ComImport,Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IDevices{
        void Enumerate(int flow,int flags,out IEndpoints collection);
    }
    [ComImport,Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IEndpoints{void Count(out int n);void Item(int i,out IDevice endpoint);}
    [ComImport,Guid("D666063F-1587-4E43-81F1-B948E807363F"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IDevice{void Activate(ref Guid id,int flags,IntPtr arg,[MarshalAs(UnmanagedType.IUnknown)]out object result);}
    [ComImport,Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IManager{
        void SessionControl();
        void SimpleVolume();
        void Sessions(out ISessions result);
    }
    [ComImport,Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ISessions{
        void Count(out int n);
        void Item(int i,[MarshalAs(UnmanagedType.IUnknown)]out object session);
    }
    [ComImport,Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ISession {
        void State(out int state);
        void Slot1();void Slot2();void Slot3();void Slot4();void Slot5();void Slot6();
        void Slot7();void Slot8();void Slot9();void Slot10();
        void ProcessId(out int pid);
    }
    [ComImport,Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMeter {void Peak(out float peak);}
    public static bool Debug;
    static void Log(string msg){if(Debug)Console.WriteLine(msg);}
    static void Free(object o){if(o!=null)Marshal.ReleaseComObject(o);}
    static object cached;
    static long recheck;
    static bool? Scan(IDevice endpoint,HashSet<int> pids){
        var managerId=typeof(IManager).GUID;
        object manager=null;
        ISessions sessions=null;
        bool? signal=null;
        try{
            endpoint.Activate(ref managerId,23,IntPtr.Zero,out manager);
            ((IManager)manager).Sessions(out sessions);
            int n;sessions.Count(out n);Log("session count="+n);
            for(int i=0;i<n;i++){
                object item=null;
                try{
                    sessions.Item(i,out item);
                    int pid,state;
                    var session=(ISession)item;
                    session.ProcessId(out pid);
                    if(!pids.Contains(pid))continue;
                    session.State(out state);Log("player state="+state);
                    signal=false;
                    if(state!=1)continue;
                    float peak;
                    ((IMeter)item).Peak(out peak);
                    if(peak>0.00001f){
                        cached=item;item=null;
                        recheck=DateTime.UtcNow.AddSeconds(8).Ticks;
                        return true;
                    }
                }catch(COMException e){Log("audio: "+e.ErrorCode.ToString("X"));}finally{Free(item);}
            }
        }finally{Free(sessions);Free(manager);}
        return signal;
    }
    internal static bool? Audible(HashSet<int> pids){
        IDevices devices=null; IEndpoints endpoints=null;
        bool? result=null;
        try{
            if(cached!=null){
                try{
                    int pid,state;
                    var session=(ISession)cached;
                    session.ProcessId(out pid);session.State(out state);
                    if(state==1&&pids.Contains(pid)&&DateTime.UtcNow.Ticks<recheck){
                        float peak;((IMeter)cached).Peak(out peak);
                        return peak>0.00001f;
                    }
                }catch(COMException){}
                Free(cached);cached=null;
            }
            if(DateTime.UtcNow.Ticks<recheck&&recheck-DateTime.UtcNow.Ticks<=5000000L)return false;
            recheck=DateTime.UtcNow.AddMilliseconds(500).Ticks;
            devices=(IDevices)new DeviceEnumerator();
            devices.Enumerate(0,1,out endpoints);
            int count;endpoints.Count(out count);Log("endpoint count="+count);
            for(int i=0;i<count;i++){
                IDevice endpoint=null;
                try{
                    endpoints.Item(i,out endpoint);
                    var found=Scan(endpoint,pids);
                    if(found==true)return true;
                    if(found.HasValue)result=found;
                }catch(COMException e){Log("audio: "+e.ErrorCode.ToString("X"));}finally{Free(endpoint);}
            }
        }catch(COMException e){Log("audio: "+e.ErrorCode.ToString("X"));}catch(InvalidCastException e){Log("audio cast: "+e.HResult.ToString("X"));}
        finally{Free(endpoints);Free(devices);}
        return result;
    }
}
