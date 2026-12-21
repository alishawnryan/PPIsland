using System;
using System.Runtime.InteropServices;
using System.IO;

// Modern Windows shell folder dialog. Let Windows provide keyboard navigation,
// pinned locations, the address bar and the user's current shell theme.
internal static class FolderPicker {
    [ComImport,Guid("42F85136-DB7E-439C-85F1-E4075D135FC8"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IFileDialog {
        [PreserveSig]int Show(IntPtr owner);
        void SetFileTypes(uint n,IntPtr types);
        void SetFileTypeIndex(uint i);
        void GetFileTypeIndex(out uint i);
        void Advise(IntPtr events,out uint cookie);
        void Unadvise(uint cookie);
        void SetOptions(uint flags);
        void GetOptions(out uint flags);
        void SetDefaultFolder(IShellItem item);
        void SetFolder(IShellItem item);
        void GetFolder(out IShellItem item);
        void GetCurrentSelection(out IShellItem item);
        void SetFileName([MarshalAs(UnmanagedType.LPWStr)]string name);
        void GetFileName(out IntPtr name);
        void SetTitle([MarshalAs(UnmanagedType.LPWStr)]string title);
        void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)]string label);
        void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)]string label);
        void GetResult(out IShellItem item);
    }
    [ComImport,Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellItem {
        void BindToHandler(IntPtr context,ref Guid handler,ref Guid iid,out IntPtr item);
        void GetParent(out IShellItem item);
        void GetDisplayName(uint mode,[MarshalAs(UnmanagedType.LPWStr)]out string name);
    }
    [DllImport("shell32.dll",CharSet=CharSet.Unicode,ExactSpelling=true)]
    static extern int SHCreateItemFromParsingName(string path,IntPtr bind,ref Guid iid,out IShellItem result);
    internal static string Select(IntPtr owner,string current){
        var cls=Type.GetTypeFromCLSID(new Guid("DC1C5A9C-E88A-4DDE-A5A1-60F82A20AEF7"));
        var dialog=(IFileDialog)Activator.CreateInstance(cls);
        IShellItem start=null,result=null;
        try{
            uint options;dialog.GetOptions(out options);
            dialog.SetOptions(options|0x20|0x40|0x800|0x8|0x2000000);
            dialog.SetTitle("选择安装位置 · 自动创建 PPIsland 子目录");
            dialog.SetOkButtonLabel("选择位置");
            Guid iid=typeof(IShellItem).GUID;
            if(Directory.Exists(current)&&SHCreateItemFromParsingName(current,IntPtr.Zero,ref iid,out start)==0)dialog.SetFolder(start);
            int status=dialog.Show(owner);
            if(status==unchecked((int)0x800704C7))return null;
            Marshal.ThrowExceptionForHR(status);
            dialog.GetResult(out result);
            string path;result.GetDisplayName(0x80058000,out path);
            return path;
        }finally{
            if(result!=null)Marshal.ReleaseComObject(result);
            if(start!=null)Marshal.ReleaseComObject(start);
            Marshal.ReleaseComObject(dialog);
        }
    }
}
