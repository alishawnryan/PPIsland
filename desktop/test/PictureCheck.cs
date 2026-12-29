using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Diagnostics;
using System.Threading;
using System.Windows.Forms;
using System.Windows.Interop;
using System.Web.Script.Serialization;

static class Island {
    internal static void Log(string operation,Exception error){throw error;}
}
internal static class PictureCheck {
    [DllImport("user32.dll",SetLastError=true,CharSet=CharSet.Unicode)]
    static extern IntPtr CreateWindowStation(string name,int flags,int access,IntPtr security);
    [DllImport("user32.dll",SetLastError=true)]static extern bool SetProcessWindowStation(IntPtr station);
    [DllImport("user32.dll")]static extern IntPtr GetProcessWindowStation();
    [DllImport("user32.dll",SetLastError=true,CharSet=CharSet.Unicode)]
    static extern IntPtr CreateDesktop(string name,IntPtr device,IntPtr mode,int flags,int access,IntPtr security);
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]struct Start{
        public int size;public string reserved,desktop,title;public int x,y,w,h,cols,rows,fill,flags;
        public short show,len;public IntPtr data,input,output,error;
    }
    [StructLayout(LayoutKind.Sequential)]struct Child{public IntPtr process,thread;public int pid,tid;}
    [DllImport("kernel32.dll",SetLastError=true,CharSet=CharSet.Unicode)]
    static extern bool CreateProcess(string app,StringBuilder cmd,IntPtr a,IntPtr b,bool inherit,int flags,IntPtr env,string dir,ref Start start,out Child child);
    [DllImport("user32.dll",SetLastError=true,CharSet=CharSet.Unicode)]
    static extern bool GetUserObjectInformation(IntPtr obj,int index,StringBuilder name,int bytes,out int needed);
    [DllImport("user32.dll")]static extern IntPtr SendMessage(IntPtr hwnd,int message,IntPtr key,IntPtr point);
    [DllImport("kernel32.dll")]static extern bool GetExitCodeProcess(IntPtr h,out int result);
    [DllImport("user32.dll")]static extern bool IsClipboardFormatAvailable(uint format);
    static void Check(bool ok,string why){if(!ok)throw new Exception(why);}
    static IntPtr At(int x,int y){return new IntPtr(x|(y<<16));}
    static void Select(Bitmap frame,bool cancel,bool modal=false,int extraTool=0){
        using(var form=new SnipWindow(frame,new Rectangle(0,0,frame.Width,frame.Height))){
            Action input=()=>{
                SendMessage(form.Handle,0x201,new IntPtr(1),At(402,230));
                SendMessage(form.Handle,0x200,new IntPtr(1),At(12,20));
                SendMessage(form.Handle,0x202,IntPtr.Zero,At(12,20));
                Check(form.DialogResult==DialogResult.None,"selection committed without confirmation");
                var bar=form.Toolbar;
                Action<int> tool=n=>{
                    var pt=At(bar.X+(n*2+1)*bar.Width/(2*SnipWindow.ToolCount),bar.Y+12);
                    SendMessage(form.Handle,0x201,new IntPtr(1),pt);
                    SendMessage(form.Handle,0x202,IntPtr.Zero,pt);
                };
                Action<int,int,int,int> stroke=(x,y,u,v)=>{
                    SendMessage(form.Handle,0x201,new IntPtr(1),At(x,y));
                    SendMessage(form.Handle,0x200,new IntPtr(1),At(u,v));
                    SendMessage(form.Handle,0x202,IntPtr.Zero,At(u,v));
                };
                if(extraTool!=0){
                    form.CreateTranslation=(render,close)=>{
                        using(var crop=render())Check(crop.Size==form.Selection.Size,"inline OCR crop");
                        var panel=new Button{Text="关闭",Size=new Size(330,160)};
                        panel.Click+=(s,e)=>close();
                        return panel;
                    };
                    tool(extraTool);
                    Check(form.RememberRequested==(extraTool==9),"screenshot action");
                    if(extraTool==10){
                        var old=form.Selection;
                        var panel=form.Controls.OfType<Button>().Single();
                        Check(form.DialogResult==DialogResult.None&&form.ClientRectangle.Contains(panel.Bounds),"translation closed crop");
                        SendMessage(form.Handle,0x100,new IntPtr(27),IntPtr.Zero);
                        Check(panel.IsDisposed&&form.DialogResult==DialogResult.None&&form.Selection==old,"Esc returns to screenshot");
                        tool(10);
                        Check(form.Controls.OfType<Button>().Count()==1,"reopen after Esc");
                        SendMessage(form.Handle,0x100,new IntPtr(27),IntPtr.Zero);
                        tool(SnipWindow.ToolCount-1);
                    }
                    return;
                }
                if(cancel){
                    tool(0);Check(form.Selection.IsEmpty,"reselect");
                    stroke(12,20,402,230);
                    SendMessage(form.Handle,0x100,new IntPtr(27),IntPtr.Zero);return;
                }
                tool(1);stroke(30,35,230,35);
                tool(2);stroke(42,72,230,100);
                tool(3);stroke(30,131,310,131);
                tool(4);stroke(50,165,50,165);
                form.Controls.OfType<TextBox>().Single().Text="测试文字";
                SendMessage(form.Handle,0x100,new IntPtr(13),IntPtr.Zero);
                using(var preview=new Bitmap(frame.Width,frame.Height)){
                    form.DrawToBitmap(preview,new Rectangle(Point.Empty,preview.Size));
                    if(!modal)preview.Save(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"editor.png"));
                }
                using(var edited=form.RenderCrop()){
                    Check(edited.Size==form.Selection.Size,"crop size");
                    foreach(int y in new[]{35,72,131})Check(edited.GetPixel(120-12,y-20).R>205,"missing pen/box/arrow");
                    Check(Enumerable.Range(148,33).Any(y=>Enumerable.Range(40,100).Any(x=>edited.GetPixel(x,y).R>205)),"missing text");
                    using(var pin=new PinnedShot(edited,Point.Empty)){
                        Check(pin.TopMost&&!pin.ShowInTaskbar,"pin mode");
                        if(modal){pin.Show(form);pin.Close();}
                    }
                }
                tool(6);
                using(var edited=form.RenderCrop())Check(!Enumerable.Range(148,33).Any(y=>Enumerable.Range(40,100).Any(x=>edited.GetPixel(x,y).R>205)),"undo text");
                tool(modal?7:SnipWindow.ToolCount-1);Check(form.PinRequested==modal,"pin action");
            };
            if(modal)form.Shown+=(s,e)=>form.BeginInvoke(input);else input();
            var result=modal?form.ShowDialog():form.DialogResult;
            Check(result==(cancel?DialogResult.Cancel:DialogResult.OK),"cancel or select");
            if(!cancel)Check(form.Selection==new Rectangle(12,20,390,210),"reverse crop");
        }
    }
    static void Keys(string dir){
        var flags=BindingFlags.NonPublic|BindingFlags.Instance;
        string action=null,keys=Path.Combine(dir,"keys.json");
        using(var source=new HwndSource(new HwndSourceParameters("test"){WindowStyle=0,Width=1,Height=1})){
            foreach(var profile in new[]{"{\"search\":800}","{\"todo\":339}","{\"todo\":340,\"screenshot\":0}","{\"translate\":0,\"screenshot\":0}","{\"screenshot\":0}","{\"screenshot\":577}"}){
                File.WriteAllText(keys,profile);
                using(var launcher=new Launcher(source.Handle,dir,x=>{},x=>action=x,true)){
                    var ids=(Dictionary<string,int>)typeof(Launcher).GetField("ids",flags).GetValue(launcher);
                    var wanted=(Dictionary<string,int>)typeof(Launcher).GetField("wanted",flags).GetValue(launcher);
                    if(profile.Contains("340")||profile.Contains("translate"))Check(!ids.ContainsKey("translate"),"translation shortcut conflict or cleared");
                    else Check(wanted["translate"]==340,"Alt T");
                    if(profile.Contains("search")){
                        Check(wanted["search"]==800&&wanted["screenshot"]==339,"default shortcut");
                        SendMessage(source.Handle,0x312,new IntPtr(ids["screenshot"]),new IntPtr((83<<16)|1));
                        Check(action=="screenshot","WM_HOTKEY");
                        SendMessage(source.Handle,0x312,new IntPtr(ids["translate"]),new IntPtr((84<<16)|1));
                        Check(action=="translate","translation WM_HOTKEY");
                    }else if(profile.Contains("577"))Check(wanted["screenshot"]==577,"custom key");
                    else Check(!ids.ContainsKey("screenshot"),"conflicting or cleared hotkey");
                    Check(File.ReadAllText(keys)==profile,"original bindings changed");
                }
            }
        }
    }
    static void Run(string dir){
        Check(SnipWindow.SelectionBounds(new Point(-48,-55),new Point(10,90),new Size(90,80))==new Rectangle(0,0,10,80),"clipping");
        Keys(dir);
        using(var frame=new Bitmap(560,320)){
            using(var g=Graphics.FromImage(frame))g.Clear(Color.FromArgb(44,103,169));
            Clipboard.SetText("cancel-sentinel");Select(frame,true);
            Check(Clipboard.GetText()=="cancel-sentinel","cancel replaced clipboard");
            Select(frame,false);Select(frame,false,false,9);Select(frame,false,false,10);
            using(var copy=frame.Clone(new Rectangle(0,0,frame.Width,frame.Height),System.Drawing.Imaging.PixelFormat.Format24bppRgb))
                LocalPictures.Copy(copy);
            Check(IsClipboardFormatAvailable(8),"missing CF_DIB");
            using(var bitmap=new Bitmap(Clipboard.GetImage())){
                Check(bitmap.Size==frame.Size&&bitmap.GetPixel(13,27).ToArgb()==frame.GetPixel(13,27).ToArgb(),"clipboard pixels");
            }
            var empty=new List<ShareItem>();
            var store=new LocalPictures(dir,x=>{});
            var first=store.Save(frame);var next=store.Save(frame);
            Check(first.FilePath!=next.FilePath&&File.Exists(first.FilePath),"overwrite");
            var thumb=LocalPictures.Thumbnail(first);
            using(var bytes=new MemoryStream(Convert.FromBase64String(thumb.Split(',')[1])))
            using(var image=Image.FromStream(bytes))Check(image.Width==288&&image.Height<=180,"thumbnail size");
            var drag=store.DragData(first);
            Check(drag.GetFileDropList()[0]==first.FilePath,"export file");
            var pasted=store.DragData(FileTransfers.Image(frame)).GetFileDropList();
            Check(File.ReadAllBytes(pasted[0]).SequenceEqual(File.ReadAllBytes(first.FilePath)),"pasted export");
            // Simulate the Windows consumer for CF_HDROP, including self-drop rejection.
            using(var target=new Form())
            using(var transfer=new FileTransfers(dir,x=>{},true))
            using(var drop=new IslandDrop(target.Handle,x=>{},transfer)){
                var data=(System.Runtime.InteropServices.ComTypes.IDataObject)drag;
                uint effect=3;
                drop.Exporting=true;drop.DragEnter(data,1,0,ref effect);
                Check(effect==0&&!drop.Active,"self-drop");
                drop.DragLeave();drop.Exporting=false;effect=3;
                drop.DragEnter(data,1,0,ref effect);Check(effect==1&&drop.Active,"CF_HDROP");
                drop.Drop(data,0,0,ref effect);Check(effect==1&&!drop.Active&&File.Exists(first.FilePath),"copy");
            }
            var json=new JavaScriptSerializer();string message="";
            var restored=new LocalPictures(dir,x=>{if(json.Serialize(x).Contains("screenshots"))message=json.Serialize(x);});
            File.WriteAllBytes(Path.Combine(dir,"Screenshots","unrelated.png"),new byte[]{1});
            restored.Initialize(empty);
            var files=json.Deserialize<Dictionary<string,object>>(message);
            var rows=(System.Collections.ArrayList)files["items"];Check(rows.Count==2,"restart persistence");
            var item=restored.Find((string)((Dictionary<string,object>)rows[0])["id"]);
            restored.Delete(item,new List<ShareItem>{item});
            Check(File.Exists(item.FilePath),"deleted staged file");
            restored.Delete(item,empty);Check(!File.Exists(item.FilePath),"delete");
            restored.Delete(first,empty);
            Check(File.Exists(Path.Combine(dir,"Screenshots","unrelated.png")),"deleted foreign image");
            Check(Clipboard.ContainsImage(),"staging touched clipboard");
        }
    }
    static int Main(string[] args){
        try{return StartTest(args);}catch(Exception ex){Console.Error.WriteLine(ex.GetType().Name+" "+ex.Message);return 1;}
    }
    static int StartTest(string[] args){
        // A desktop alone shares the user's clipboard. Create a separate noninteractive
        // window station first. Never take a screen capture or touch the user's input.
        string log=Path.Combine(args[0],"test.log");
        if(args.Length==2){
            try{
                var stationName=new StringBuilder(128);int size;
                if(args[1]!="overlay")Check(GetUserObjectInformation(GetProcessWindowStation(),2,stationName,256,out size)
                    &&stationName.ToString()==args[1]&&args[1].StartsWith("PPTest"),"test station not isolated");
                Exception error=null;
                var thread=new Thread(()=>{try{
                    if(args[1]=="overlay"){
                        // On a separate desktop with a synthetic frame. No clipboard or screen read.
                        using(var frame=new Bitmap(560,320)){Select(frame,true,true);Select(frame,false,true);}
                    }else Run(args[0]);
                }catch(Exception ex){error=ex;}});
                thread.SetApartmentState(ApartmentState.STA);thread.Start();thread.Join();
                if(error!=null){File.WriteAllText(log,error.ToString());return 1;}
                return 0;
            }catch(Exception ex){File.WriteAllText(log,ex.ToString());return 1;}
        }
        var original=GetProcessWindowStation();
        var name="PPTest"+Guid.NewGuid().ToString("N");
        var station=CreateWindowStation(name,0,0xf037f,IntPtr.Zero);
        if(station==IntPtr.Zero||!SetProcessWindowStation(station))throw new Win32Exception();
        Check(original!=station&&GetProcessWindowStation()!=original,"private station required");
        var desk=CreateDesktop("Test",IntPtr.Zero,IntPtr.Zero,0,0x1ff,IntPtr.Zero);
        if(desk==IntPtr.Zero)throw new Win32Exception();
        if(!SetProcessWindowStation(original))throw new Win32Exception();
        ChildTest(args[0],name+@"\Test",name,log);
        var overlay=CreateDesktop(name,IntPtr.Zero,IntPtr.Zero,0,0x1ff,IntPtr.Zero);
        if(overlay==IntPtr.Zero)throw new Win32Exception();
        ChildTest(args[0],name,"overlay",log);
        Console.WriteLine("Isolated selection overlay, clipboard, WM_HOTKEY, PNG, OLE Copy, restart and deletion passed");
        return 0;
    }
    static void ChildTest(string dir,string desktop,string name,string log){
        var start=new Start{size=Marshal.SizeOf(typeof(Start)),desktop=desktop};
        var exe=Assembly.GetExecutingAssembly().Location;Child child;
        var cmd=new StringBuilder("\""+exe+"\" \""+dir+"\" "+name);
        if(!CreateProcess(exe,cmd,IntPtr.Zero,IntPtr.Zero,false,0x08000000,IntPtr.Zero,null,ref start,out child))
            throw new Win32Exception();
        using(var process=Process.GetProcessById(child.pid)){
            if(!process.WaitForExit(12000)){process.Kill();throw new TimeoutException("private test timed out");}
            int code;if(!GetExitCodeProcess(child.process,out code)||code!=0){throw new Exception(File.Exists(log)?File.ReadAllText(log):"No test log");}
        }
    }
}
