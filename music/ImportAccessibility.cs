using System;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.IO;
// Import the Windows-supplied type library, without registering anything.
class ImportAccessibility : ITypeLibImporterNotifySink {
    [DllImport("oleaut32.dll",CharSet=CharSet.Unicode,PreserveSig=false)]
    static extern void LoadTypeLibEx(string file, int regkind, out ITypeLib library);
    public Assembly ResolveRef(object o) {return null;}
    public void ReportEvent(ImporterEventKind k, int code, string message) {}
    public static int Main(){
        if(File.Exists("UIAutomationClient.dll"))return 0;
        try {
        ITypeLib lib;
        LoadTypeLibEx(Path.Combine(Environment.SystemDirectory,"UIAutomationCore.dll"),2,out lib);
        var asm=new TypeLibConverter().ConvertTypeLibToAssembly(lib,"UIAutomationClient.dll",TypeLibImporterFlags.None,new ImportAccessibility(),null,null,"NativeUI",null);
        asm.Save("UIAutomationClient.dll");
        return 0;
        }catch(Exception e){
            Console.Error.WriteLine("Import failed: {0} (0x{1:X8})",e.GetType().Name,e.HResult);
            return 1;
        }
    }
}
