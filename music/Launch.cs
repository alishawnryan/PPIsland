using System;
using System.IO;
using System.Diagnostics;
using System.Text.RegularExpressions;
using System.Windows.Forms;
using System.Reflection;
[assembly: AssemblyTitle("PP 灵动岛 · 音乐联调")]
[assembly: AssemblyDescription("本机网易云音乐歌词与进度预览")]
internal static class Launch {
    [STAThread] static int Main(string[] args) {
        bool verify=args.Length==1&&args[0]=="--verify";
        try {
            var dir=AppDomain.CurrentDomain.BaseDirectory;
            var node=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"nodejs","node.exe");
            var js=Path.Combine(dir,"music","bridge.cjs");
            if(!File.Exists(node))throw new Exception("本地联调需要 Node.js 22 或更高版本。");
            if(!File.Exists(js)||!File.Exists(Path.Combine(dir,"music","PlayerTransport.exe"))||
               !File.Exists(Path.Combine(dir,"music","UIAutomationClient.dll"))||
               !File.Exists(Path.Combine(dir,"prototype","dimensions.js"))||
               !File.Exists(Path.Combine(dir,"PP灵动岛-交互样稿.html")))
                throw new Exception("请将启动程序、离线样稿、music 和 prototype 文件夹放在同一目录，并保留文件夹内的联调组件。");
            var spec=new ProcessStartInfo(node,"\""+js+"\""){
                UseShellExecute=false,RedirectStandardOutput=true,WorkingDirectory=dir,CreateNoWindow=true
            };
            using(var worker=Process.Start(spec)){
                var read=worker.StandardOutput.ReadLineAsync();
                if(!read.Wait(8000)||read.Result==null||!Regex.IsMatch(read.Result,@"^http://127\.0\.0\.1:\d{1,5}/[a-f0-9]{48}/$")){
                    if(!worker.HasExited)worker.Kill();
                    throw new Exception("本机同步服务未能启动，请检查联调文件是否齐全。");
                }
                if(verify){worker.Kill();return 0;}
                Process.Start(new ProcessStartInfo(read.Result){UseShellExecute=true});
            }
            return 0;
        } catch(Exception e){
            if(!verify)MessageBox.Show(e.Message,"PP 灵动岛 · 音乐联调",MessageBoxButtons.OK,MessageBoxIcon.Information);
            return 1;
        }
    }
}
