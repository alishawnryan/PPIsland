using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;

// Each run owns its own immutable payload. Only the WebView2 profile persists.
internal static class Pack {
    [STAThread]
    public static int Main(string[] args){
        bool checking=Array.IndexOf(args,"--check")>=0;
        string folder=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "PPIsland-ThemePreview","Run-"+Guid.NewGuid().ToString("N"));
        try{
            Directory.CreateDirectory(folder);
            using(var input=Assembly.GetExecutingAssembly().GetManifestResourceStream("viewer.zip"))
            using(var archive=new ZipArchive(input,ZipArchiveMode.Read)){
                archive.ExtractToDirectory(folder);
            }
            var start=new ProcessStartInfo(Path.Combine(folder,"ThemeShow.exe"),checking?"--check":""){
                WorkingDirectory=folder,UseShellExecute=false,CreateNoWindow=checking
            };
            using(var app=Process.Start(start)){
                app.WaitForExit();return app.ExitCode;
            }
        }catch{
            if(!checking)MessageBox.Show("无法启动独立预览，请检查本地临时目录的访问权限。","PP 灵动岛");
            return 5;
        }finally{
            try{Directory.Delete(folder,true);}catch(IOException){}catch(UnauthorizedAccessException){}
        }
    }
}
