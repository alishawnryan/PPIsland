using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Security.Cryptography;

// Exercise actual release binaries without invoking a registered install,
// opening the user's application, creating shortcuts, or touching its settings.
class UpgradeCheck {
    static readonly BindingFlags flags=BindingFlags.Static|BindingFlags.Public|BindingFlags.NonPublic;
    static object Call(Type type,string name,params object[] values){
        try{return type.GetMethod(name,flags).Invoke(null,values);}
        catch(TargetInvocationException e){throw e.InnerException;}
    }
    static string Hash(string file){
        using(var input=File.OpenRead(file))
        using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(input));
    }
    static void Stage(Type installer,string dir){
        Call(installer,"Extract",dir);
        string removal=Path.Combine(dir,"Uninstall.exe");
        if(!File.Exists(removal))File.Copy(installer.Assembly.Location,removal);
    }
    static void Check(bool ok,string reason){if(!ok)throw new Exception(reason);}
    static void TryCase(Type previous,Type next,string mode){
        string root=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"upgrade-"+Guid.NewGuid().ToString("N"));
        string app=Path.Combine(root,"Example","Tools","PPIsland");
        string stage=app+"-stage-"+Guid.NewGuid().ToString("N"),backup=app+"-old-"+Guid.NewGuid().ToString("N");
        string keep=Path.Combine(app,"personal.txt"),old=Path.Combine(app,"Uninstall.exe"),src=Path.Combine(stage,"Uninstall.exe");
        var records=new[]{"options.txt","keys.json","apps.txt","network.dat","Memory/test/item.ppmem","Memory/test/item.ppmem.star","memory.paused","translation.bin","Mail/sample.dat","Mail/sample.cursor","Authenticator/sample.dat","WebView/Local Storage/prefs.json"}.Select(f=>Path.Combine(app,f)).ToArray();
        FileStream hold=null;Thread release=null;
        try{
            Stage(previous,app);Stage(next,stage);
            File.WriteAllText(keep,"preserved");
            foreach(var file in records){
                Directory.CreateDirectory(Path.GetDirectoryName(file));
                File.WriteAllBytes(file,Guid.NewGuid().ToByteArray());
            }
            var stored=records.ToDictionary(f=>f,f=>new{digest=Hash(f),time=File.GetLastWriteTimeUtc(f)});
            string[] names=((string[])next.GetField("Files",flags).GetValue(null)).Concat(new[]{"Uninstall.exe"}).Distinct().ToArray();
            var hashes=names.ToDictionary(f=>f,f=>Hash(Path.Combine(stage,f)));
            var prior=names.Where(f=>File.Exists(Path.Combine(app,f))).ToDictionary(f=>f,f=>Hash(Path.Combine(app,f)));
            if(mode=="readonly-new")File.SetAttributes(src,FileAttributes.ReadOnly);
            if(mode=="readonly-old")File.SetAttributes(old,FileAttributes.ReadOnly);
            if(mode.StartsWith("lock")){
                hold=File.Open(mode=="lock-stage"?src:old,FileMode.Open,FileAccess.Read,FileShare.Read);
                if(mode!="lock-forever"){
                    release=new Thread(()=>{Thread.Sleep(360);hold.Dispose();});release.Start();
                }
            }
            Exception problem=null;
            try{
                if(mode=="normal"){
                    Call(next,"UpdatePayload",app);
                    if(!names.Contains("MailKit.dll")&&prior.ContainsKey("PPIsland.exe"))
                        Check(!File.Exists(Path.Combine(app,"MailKit.dll"))&&!File.Exists(Path.Combine(app,"PlayerTransport.exe")),"Old plugin binaries retained");
                    Check(!Directory.EnumerateDirectories(Path.GetDirectoryName(app),"PPIsland-*").Any(d=>d!=stage),"Unexpected staging residue");
                }else Call(next,"ReplaceFiles",app,stage,backup);
            }
            catch(Exception e){problem=e;}
            if(release!=null)release.Join();
            if(hold!=null)hold.Dispose();
            if(problem!=null){
                foreach(var key in hashes.Keys.Except(prior.Keys))Check(!File.Exists(Path.Combine(app,key)),"New module left behind on rollback");
                foreach(var pair in prior)Check(Hash(Path.Combine(app,pair.Key))==pair.Value,"Failed rollback "+pair.Key);
                if(mode!="lock-forever")throw problem;
                Check(problem.Message.Contains("Uninstall.exe"),"Missing target in lock error");
            }else{
                Check(mode!="lock-forever","Permanent lock ignored");
                foreach(var pair in hashes)Check(Hash(Path.Combine(app,pair.Key))==pair.Value,"Incomplete upgrade "+pair.Key);
            }
            foreach(var file in stored)Check(Hash(file.Key)==file.Value.digest&&File.GetLastWriteTimeUtc(file.Key)==file.Value.time,"User data changed: "+file.Key);
            Check(File.ReadAllText(keep)=="preserved","Unrelated file changed");
            Console.WriteLine(mode+" passed");
        }finally{
            if(release!=null)release.Join();
            if(hold!=null)hold.Dispose();
            if(File.Exists(keep))File.Delete(keep);
            foreach(var record in records)if(File.Exists(record))File.Delete(record);
            foreach(var name in new[]{"Memory/test","Memory","Mail","Authenticator","WebView/Local Storage","WebView"}){
                var dir=Path.Combine(app,name);if(Directory.Exists(dir)&&!Directory.EnumerateFileSystemEntries(dir).Any())Directory.Delete(dir);
            }
            foreach(var d in new[]{stage,backup,app}){
                string file=Path.Combine(d,"Uninstall.exe");
                if(File.Exists(file))File.SetAttributes(file,FileAttributes.Normal);
                if(Directory.Exists(d))Call(next,"RemoveFiles",d,true);
            }
            foreach(var d in new[]{Path.Combine(root,"Example","Tools"),Path.Combine(root,"Example"),root})
                if(Directory.Exists(d)&&!Directory.EnumerateFileSystemEntries(d).Any())Directory.Delete(d);
        }
    }
    static int Main(string[] args){
        var old=Assembly.LoadFile(Path.GetFullPath(args[0])).GetType("Install",true);
        var next=Assembly.LoadFile(Path.GetFullPath(args[1])).GetType("Install",true);
        int errors=0;
        foreach(var mode in new[]{"normal","readonly-new","readonly-old","lock-stage","lock-old","lock-forever"}){
            try{TryCase(old,next,mode);}catch(Exception e){Console.Error.WriteLine(mode+": "+e.Message);errors++;}
        }
        return errors;
    }
}
