using System;
using System.IO;
using System.Net;
using System.Threading;
using System.Text;
using System.Threading.Tasks;
using System.Linq;
class TransferCheck {
    static void Main(string[] args){
        Console.OutputEncoding=new UTF8Encoding(false);
        var ready=new AutoResetEvent(false);
        var file=ShareItem.Memory("星光 文档.bin",Enumerable.Range(0,65539).Select(n=>(byte)(n%251)).ToArray());
        var local=new LanAddress{IP=IPAddress.Loopback,Mask=IPAddress.Parse("255.0.0.0")};
        if(local.Allows(IPAddress.Parse("10.1.2.3")))throw new Exception("subnet");
        var snippet=ShareItem.Text("  山风🌙\n</textarea><b>保留原文</b> & 42  ");
        var document=ShareItem.Memory("文字片段-080000.txt",Encoding.UTF8.GetBytes("原始文件"));
        var share=new ShareSession(new[]{file,snippet,document},obj=>{var json=new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(obj);if(json.Contains("inbox")){Console.WriteLine(json);ready.Set();}});
        try{
            if(args.Length==0)share.Local(local);
            else{
                ShareSession.CheckRelay(args[0],args[1]).GetAwaiter().GetResult();
                try{ShareSession.CheckRelay(args[0],args[1]+"x").GetAwaiter().GetResult();throw new Exception("wrong key accepted");}
                catch(UnauthorizedAccessException){}
                share.Remote(args[0],args[1]).GetAwaiter().GetResult();
            }
            Console.WriteLine(share.Link);
            if(Console.ReadLine()!="receive")throw new Exception("aborted");
            ready.Reset();share.Poll();
            if(args.Length>0&&!ready.WaitOne(8000))throw new Exception("poll");
            var entry=share.Find(Console.ReadLine());
            if(entry==null)throw new Exception("missing incoming file");
            string dest=Path.Combine(Path.GetTempPath(),"PP-"+ShareItem.RandomId()+".txt");
            try{
                share.SaveToFile(entry,dest).GetAwaiter().GetResult();
                Console.WriteLine(Convert.ToBase64String(File.ReadAllBytes(dest)));
            }finally{File.Delete(dest);}
        }finally{share.Dispose();share.Revoked.Wait();}
    }
}
