using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;

// Own the drop target for our layered HWND. Swapping visual elements inside
// WebView2 cannot revoke the drag effect or make Explorer lose the target.
[ComVisible(true),Guid("00000122-0000-0000-C000-000000000046"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IIslandDropTarget {
    [PreserveSig]int DragEnter([MarshalAs(UnmanagedType.Interface)]IDataObject data,uint keys,long point,ref uint effect);
    [PreserveSig]int DragOver(uint keys,long point,ref uint effect);
    [PreserveSig]int DragLeave();
    [PreserveSig]int Drop([MarshalAs(UnmanagedType.Interface)]IDataObject data,uint keys,long point,ref uint effect);
}
[ComVisible(true),ClassInterface(ClassInterfaceType.None)]
public sealed class IslandDrop: IIslandDropTarget, IDisposable {
    [DllImport("ole32.dll")]static extern int RegisterDragDrop(IntPtr h,[MarshalAs(UnmanagedType.Interface)]IIslandDropTarget target);
    [DllImport("ole32.dll")]static extern int RevokeDragDrop(IntPtr h);
    [DllImport("ole32.dll")]static extern int OleInitialize(IntPtr reserved);
    [DllImport("ole32.dll")]static extern void OleUninitialize();
    [DllImport("ole32.dll")]static extern void ReleaseStgMedium(ref STGMEDIUM data);
    [DllImport("shell32.dll",CharSet=CharSet.Unicode)]static extern uint DragQueryFile(IntPtr h,uint index,StringBuilder name,uint size);
    [DllImport("kernel32.dll")]static extern IntPtr GlobalLock(IntPtr h);
    [DllImport("kernel32.dll")]static extern bool GlobalUnlock(IntPtr h);
    [DllImport("kernel32.dll")]static extern UIntPtr GlobalSize(IntPtr h);
    static readonly short WebLink=unchecked((short)System.Windows.Forms.DataFormats.GetFormat("UniformResourceLocatorW").Id);
    const short Files=15,Text=13,Dib=8;
    readonly Action<object> send;
    IntPtr window;
    short kind;
    bool inside;
    internal bool Exporting {get;set;}
    public bool Active {get{return inside;}}
    readonly Func<IEnumerable<ShareItem>,bool> transfer;
#if !PP_CORE
    internal IslandDrop(IntPtr hwnd,Action<object> target,FileTransfers files):this(hwnd,target,files.Add){}
#endif
    internal IslandDrop(IntPtr hwnd,Action<object> target,Func<IEnumerable<ShareItem>,bool> files){
        transfer=files;
        send=target;
        Marshal.ThrowExceptionForHR(OleInitialize(IntPtr.Zero));
        int hr=RegisterDragDrop(hwnd,this);
        if(hr==unchecked((int)0x80040101)){
            // Replace a default target only on the app's own top-level HWND.
            RevokeDragDrop(hwnd);hr=RegisterDragDrop(hwnd,this);
        }
        if(hr<0){OleUninitialize();Marshal.ThrowExceptionForHR(hr);}
        window=hwnd;
    }
    static FORMATETC Format(short value){
        return new FORMATETC{cfFormat=value,dwAspect=DVASPECT.DVASPECT_CONTENT,lindex=-1,tymed=TYMED.TYMED_HGLOBAL,ptd=IntPtr.Zero};
    }
    static short Supported(IDataObject data){
        foreach(short id in new short[]{Files,Dib,WebLink,Text}){
            var f=Format(id);
            if(data.QueryGetData(ref f)==0)return id;
        }
        return 0;
    }
    public int DragEnter(IDataObject data,uint keys,long point,ref uint effect){
        try{kind=Exporting?(short)0:Supported(data);}catch{kind=0;}
        return DragOver(keys,point,ref effect);
    }
    public int DragOver(uint keys,long point,ref uint effect){
        // Never return MOVE. A local preview must not remove source files.
        effect=kind!=0&&(effect&1)!=0?1u:0u;
        if(effect!=0&&!inside){
            inside=true;
            send(new{type="dragEnter"});
        }
        return 0;
    }
    public int DragLeave(){
        if(inside)send(new{type="dragLeave"});
        inside=false;kind=0;
        return 0;
    }
    static List<ShareItem> Read(IDataObject data,short type){
        var f=Format(type);
        STGMEDIUM storage;
        data.GetData(ref f,out storage);
        var result=new List<ShareItem>();
        try{
            var h=storage.unionmember;
            if(h==IntPtr.Zero||storage.tymed!=TYMED.TYMED_HGLOBAL)return result;
            if(type==Files){
                uint count=DragQueryFile(h,UInt32.MaxValue,null,0);
                if(count>32)throw new IOException();
                for(uint i=0;i<count;i++){
                    uint size=DragQueryFile(h,i,null,0);
                    if(size==0||size>32767)continue;
                    var path=new StringBuilder((int)size+1);
                    if(DragQueryFile(h,i,path,size+1)==0)continue;
                    result.Add(ShareItem.Disk(path.ToString()));
                }
            }else if(type==Text||type==WebLink){
                if(GlobalSize(h).ToUInt64()>16*1024*1024)throw new IOException();
                int max=(int)(GlobalSize(h).ToUInt64()/2);
                IntPtr ptr=GlobalLock(h);
                if(ptr!=IntPtr.Zero){
                    try{
                        string value=Marshal.PtrToStringUni(ptr,max);
                        int end=value.IndexOf('\0');
                        if(end>=0)value=value.Substring(0,end);
                        if(value.Length>0)result.Add(ShareItem.Text(value));
                    }finally{GlobalUnlock(h);}
                }
            }else if(type==Dib){
                using(var image=new System.Windows.Forms.DataObject(data).GetImage())result.Add(LocalPictures.InputImage(image));
            }
        }finally{ReleaseStgMedium(ref storage);}
        return result;
    }
    public int Drop(IDataObject data,uint keys,long point,ref uint effect){
        try{
            if(inside&&(effect&1)!=0&&kind!=0){
                var items=Read(data,kind);
                if(transfer(items)){
                    inside=false;kind=0;effect=1;
                    return 0;
                }
            }
        }catch(Exception e){Island.Log("drop",e);send(new{type="tip",text="无法添加，请检查文件是否可读，文件夹请先压缩"});}
        effect=0;return DragLeave();
    }
    public void Dispose(){
        if(window!=IntPtr.Zero){RevokeDragDrop(window);window=IntPtr.Zero;OleUninitialize();}
    }
}
