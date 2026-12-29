using System;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

// Generated text only. No desktop capture, global shortcut or clipboard access.
internal static class SnipTranslationCheck {
    sealed class Host:Form {protected override bool ShowWithoutActivation{get{return true;}}}
    sealed class Provider:HttpMessageHandler {
        public int Requests;
        public bool Hold,Cancelled;
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage message,CancellationToken cancel){
            Requests++;
            Check(message.Method==HttpMethod.Get&&message.Content==null,"unexpected image upload");
            var url=Uri.UnescapeDataString(message.RequestUri.ToString());
            Check(url.Contains("The blue sky")&&url.Contains("autodetect|zh-CN"),"provider parameters");
            if(Hold)try{await Task.Delay(10000,cancel);}catch(OperationCanceledException){Cancelled=true;throw;}
            return new HttpResponseMessage(HttpStatusCode.OK){Content=new StringContent(
                "{\"responseStatus\":200,\"responseData\":{\"translatedText\":\"蓝天\",\"detectedLanguage\":\"en\"}}",
                Encoding.UTF8,"application/json")};
        }
    }
    static void Check(bool good,string message){if(!good)throw new Exception(message);}
    static async Task Until(Func<bool> ready,Control panel){
        for(int i=0;i<500;i++){
            if(ready())return;
            if(i>5&&panel.Controls["notice"].Text.Contains("失败"))break;
            await Task.Delay(40);
        }
        throw new Exception("Timeout "+panel.Controls["notice"].Text);
    }
    static Bitmap TestImage(){
        var b=new Bitmap(530,104);
        using(var f=new Font("Segoe UI",37))
        using(var g=Graphics.FromImage(b)){g.Clear(Color.White);g.DrawString("The blue sky",f,Brushes.Black,8,8);}
        return b;
    }
    static void Snapshot(Control panel,string path){
        using(var canvas=new Bitmap(panel.Width,panel.Height)){
            panel.DrawToBitmap(canvas,panel.ClientRectangle);canvas.Save(path,System.Drawing.Imaging.ImageFormat.Png);
        }
    }
    static async Task Verify(Form host,string dir,bool live){
        var plugin=Assembly.LoadFrom(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"PP.translate.dll"));
        var fake=new Provider();
        Action<object> post=o=>{};
        using(var translator=(IDisposable)Activator.CreateInstance(plugin.GetType("Translator",true),dir,post,live?null:fake)){
            Control panel=null;
            Action close=()=>{panel.Dispose();};
            Func<Bitmap> crop=TestImage;
            Func<Control> start=()=>{
                panel=(Control)Activator.CreateInstance(plugin.GetType("SnipTranslation",true),translator,crop,close,"zh-CN");
                host.Controls.Add(panel);
                return panel;
            };
            using(start()){
                var action=(Button)panel.Controls["action"];
                await Until(()=>action.Text=="同意并翻译",panel);
                Check(panel.Controls["original"].Text=="The blue sky","unexpected synthetic OCR result");
                Check(fake.Requests==0,"ran before consent");
                Snapshot(panel,Path.Combine(dir,"consent.png"));
                fake.Hold=true;
                action.PerformClick();
                if(!live){
                    await Until(()=>fake.Requests==1,panel);
                    Check(action.Text=="取消翻译","no cancel action");
                    action.PerformClick();
                    await Until(()=>fake.Cancelled,panel);
                    Check(!panel.IsDisposed&&panel.Controls["notice"].Text.Contains("已取消"),"cancel closed overlay");
                    fake.Hold=false;action.PerformClick();
                }
                await Until(()=>panel.Controls["result"].Text.Length>0,panel);
                Check(panel.Controls["result"].Text.Contains("天"),"bad response");
                Check(panel.Controls["copy"].Visible,"missing copy");
                Snapshot(panel,Path.Combine(dir,"complete.png"));
                Console.WriteLine("PASS synthetic OCR, explicit consent and "+(live?"live MyMemory":"mock provider cancellation and retry"));
            }
            if(live)return;
            fake.Hold=true;fake.Cancelled=false;
            using(start()){
                await Until(()=>fake.Requests==3,panel);
                ((Button)panel.Controls["close"]).PerformClick();
                await Until(()=>fake.Cancelled,panel);
                Check(panel.IsDisposed,"close did not dismiss panel");
            }
            using(start()){((Button)panel.Controls["close"]).PerformClick();}
            await Task.Delay(300);
            Check(fake.Requests==3,"closed OCR sent stale request");
            Console.WriteLine("PASS auto translation, close during translation and close during OCR");
        }
    }
    [STAThread] static int Main(string[] args){
        Application.EnableVisualStyles();
        int code=1;
        using(var host=new Host{StartPosition=FormStartPosition.Manual,Left=-31000,Top=-31000,
            ShowInTaskbar=false,Opacity=0,Width=1200,Height=860}){
            host.Shown+=async(s,e)=>{
                try{await Verify(host,args[0],args.Length>1&&args[1]=="-live");code=0;}
                catch(Exception error){Console.Error.WriteLine(error);}
                finally{host.Close();}
            };
            Application.Run(host);
        }
        return code;
    }
}
