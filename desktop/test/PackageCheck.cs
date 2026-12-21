using System;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Collections.Generic;

// Filesystem-only staging test. It never creates user shortcuts or uninstall entries.
static class PackageCheck {
    static string Hash(string path){
        using(var s=File.OpenRead(path))
        using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(s));
    }
    static void Check(bool ok,string message){
        if(!ok)throw new InvalidDataException(message);
    }
    [STAThread]static int Main(){
        string obj=AppDomain.CurrentDomain.BaseDirectory;
        string dir=Path.Combine(obj,"stage-test-"+Guid.NewGuid().ToString("N"));
        var names=new[]{"app","temp","previous"}.Select(n=>Path.Combine(dir,n)).ToArray();
        string app=names[0],stage=names[1],backup=names[2];
        try{
            string alternate=Path.Combine(dir,"自定义 磁盘","PPIsland");
            Check(Install.ResolveDestination(alternate)==alternate,"Editable path rejected");
            foreach(var unsafePath in new[]{"relative-folder",Path.GetPathRoot(obj),obj,@"C:relative"}){
                bool refused=false;
                try{Install.ResolveDestination(unsafePath);}catch(IOException){refused=true;}
                Check(refused,"Unexpected path accepted: "+unsafePath);
            }
            Console.WriteLine("Valid custom paths accepted and occupied or unsafe paths refused.");
            Install.Extract(stage);
            Install.ReplaceFiles(app,stage,backup);
            foreach(var file in Install.Files.Concat(new[]{"Uninstall.exe"}))
                Check(Hash(Path.Combine(app,file))==Hash(Path.Combine(obj,"..","out",file)),"Content mismatch: "+file);
            Console.WriteLine("All desktop payload hashes match the built application.");
            string shortcut=Path.Combine(dir,"PP Island test.lnk");
            Install.Shortcut(shortcut,true);
            Check(File.Exists(shortcut),"No shortcut");
            Install.Shortcut(shortcut,false);
            Check(!File.Exists(shortcut),"Shortcut target did not match");
            Console.WriteLine("Windows shortcut created and matched in staging.");
            var saved=Path.Combine(app,"preserve.txt");File.WriteAllText(saved,"untouched");
            string exe=Path.Combine(app,"PPIsland.exe");
            File.WriteAllText(exe,"older");
            Install.Extract(stage);
            File.Delete(Path.Combine(stage,"Uninstall.exe"));
            bool failed=false;
            try{Install.ReplaceFiles(app,stage,backup);}
            catch(IOException){failed=true;}
            Check(failed&&File.ReadAllText(exe)=="older","Update rollback failed");
            Console.WriteLine("Incomplete update restored the previous executable.");
            Install.RemoveFiles(stage,true);
            Install.Extract(stage);
            Install.ReplaceFiles(app,stage,backup);
            Check(Hash(exe)==Hash(Path.Combine(obj,"..","out","PPIsland.exe")),"Update failed");
            Install.RemoveFiles(app,true);
            Check(File.ReadAllText(saved)=="untouched"&&!File.Exists(exe),"Uninstall changed other files");
            Console.WriteLine("Update and scoped removal passed, unrelated files intact.");
            File.Delete(saved);
            return 0;
        }catch(Exception ex){Console.Error.WriteLine(ex);return 1;}
        finally{
            foreach(string d in names)if(Directory.Exists(d))Install.RemoveFiles(d,true);
            if(Directory.Exists(dir)&&!Directory.EnumerateFileSystemEntries(dir).Any())Directory.Delete(dir);
        }
    }
}
