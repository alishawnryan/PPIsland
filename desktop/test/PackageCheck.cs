using System;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Collections.Generic;
using System.Reflection;
using System.Windows;
using System.Windows.Controls;

// Filesystem-only staging test. It never creates user shortcuts or uninstall entries.
static class PackageCheck {
    static string Hash(string path){
        using(var s=File.OpenRead(path))
        using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(s));
    }
    static void Check(bool ok,string message){
        if(!ok)throw new InvalidDataException(message);
    }
    static void CheckStartup(string dir,string exe){
        string folder=Path.Combine(dir,"登录 项"),file=Path.Combine(folder,"PP 灵动岛.lnk");
        var startup=new LoginStartup(folder,exe);
        Check(!startup.Enabled&&!Directory.Exists(folder),"Reading startup changed the filesystem");
        startup.Set(false);
        Check(!File.Exists(file),"Opt out created a shortcut");
        startup.Set(true);
        Check(File.Exists(file)&&WindowsShortcut.Matches(file,exe,"--startup"),"Incorrect login shortcut");
        var reload=new LoginStartup(folder,exe);
        Check(reload.Enabled,"Startup state lost on restart");
        string before=Hash(file);reload.Set(true);
        Check(Hash(file)==before&&Directory.GetFiles(folder).Length==1,"Duplicate or rewritten login item");
        string other=Path.Combine(dir,"新 位置","PPIsland.exe");
        var moved=new LoginStartup(folder,other);
        moved.MoveFrom(exe);
        Check(!startup.Enabled&&moved.Enabled,"Install move broke startup");
        moved.Set(false);
        Check(!File.Exists(file),"Login item survived opt out");
        startup.MoveFrom(other);
        Check(!File.Exists(file),"Migration re-enabled startup");
        WindowsShortcut.Save(file,exe,"");
        before=Hash(file);
        bool refused=false;
        try{startup.Set(true);}catch(IOException){refused=true;}
        startup.Set(false);moved.MoveFrom(exe);
        Check(refused&&!startup.Enabled&&Hash(file)==before,"Unrelated shortcut modified");
        File.Delete(file);Directory.Delete(folder);
        Console.WriteLine("Startup opt-in, restart, path change, removal and shortcut conflict passed.");
    }
    // Exercise the actual packaged dialog offscreen. Only explicit acceptance
    // may invoke the callback, and an error must still allow opting out.
    static void CheckStartupDialog(string installer){
        const BindingFlags flags=BindingFlags.Instance|BindingFlags.NonPublic;
        var type=Assembly.LoadFile(Path.GetFullPath(installer)).GetType("Setup",true);
        var prompt=type.GetConstructor(flags,null,new[]{typeof(bool),typeof(Action)},null);
        foreach(string mode in new[]{"fresh","decline","close","failure","update"}){
            int enabled=0;
            Action enable=delegate{
                if(mode=="failure")throw new IOException("Startup folder unavailable");
                enabled++;
            };
            var window=(Window)prompt.Invoke(new object[]{mode=="update",enable});
            var yes=(Button)type.GetField("confirm",flags).GetValue(window);
            var no=(Button)type.GetField("cancel",flags).GetValue(window);
            Check(no.IsCancel&&!yes.IsDefault&&enabled==0,"Unexpected startup default");
            if(mode=="close")window.Close();
            else if(mode=="decline")no.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            else yes.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            if(mode=="failure"){
                var message=(TextBlock)type.GetField("status",flags).GetValue(window);
                Check(message.Text.Contains("未能开启"),"Startup failure not shown");
                no.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            }
            Check(enabled==(mode=="fresh"||mode=="update"?1:0),"Startup consent "+mode);
        }
        Console.WriteLine("Post-install and upgrade prompts, decline, close and failed opt-in passed.");
    }
    [STAThread]static int Main(string[] args){
        string obj=AppDomain.CurrentDomain.BaseDirectory;
        string dir=Path.Combine(obj,"stage-test-"+Guid.NewGuid().ToString("N"));
        var names=new[]{"app","temp","previous"}.Select(n=>Path.Combine(dir,n)).ToArray();
        string app=names[0],stage=names[1],backup=names[2];
        try{
            if(args.Length!=0)CheckStartupDialog(args[0]);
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
                Check(Hash(Path.Combine(app,file))==Hash(Path.Combine(obj,"..","out",file.StartsWith("ui/")?"shell/"+file.Substring(3):file)),"Content mismatch: "+file);
            Console.WriteLine("All desktop payload hashes match the built application.");
            string shortcut=Path.Combine(dir,"PP Island test.lnk");
            Install.Shortcut(shortcut,true);
            Check(File.Exists(shortcut),"No shortcut");
            Install.Shortcut(shortcut,false);
            Check(!File.Exists(shortcut),"Shortcut target did not match");
            Console.WriteLine("Windows shortcut created and matched in staging.");
            var saved=Path.Combine(app,"preserve.txt");File.WriteAllText(saved,"untouched");
            string exe=Path.Combine(app,"PPIsland.exe");
            CheckStartup(dir,exe);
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
