using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

static class Island {internal static void Log(string operation,Exception e){throw e;}}
static class ToolsCheck {
    static readonly JavaScriptSerializer Json=new JavaScriptSerializer();
    static void Check(bool ok,string reason){if(!ok)throw new Exception(reason);}
    static string dir;
    static MemoryShelf shelf;
    static string focus;
    static void History(){
        var app=Path.Combine(dir,"program");
        shelf=new MemoryShelf(app,dir,m=>{});
        var path=Path.Combine(dir,"test.dat");
        var bytes=new byte[1200000];new Random(111).NextBytes(bytes);
        File.WriteAllBytes(path,bytes);
        using(var sharing=new FileTransfers(dir,m=>Check(Json.Serialize(m).Contains("dropped"),"wrong destination"),true)){
            sharing.Remember=shelf.Remember;
            var rows=new List<ShareItem>{ShareItem.Text("https://example.org/page"),
                ShareItem.Memory("Example.lnk",new byte[4]),ShareItem.Disk(path)};
            using(var pic=new Bitmap(200,100))rows.Add(FileTransfers.Image(pic));
            for(int i=0;i<11;i++)rows.Add(ShareItem.Text("An example of a private note "+i+" <code>中文</code>"));
            Check(sharing.Add(rows),"staging");
            shelf.Pending.Wait();File.Delete(path);
        }
        string[] keys=shelf.Keys(false);
        Check(keys.Length==15&&shelf.Root.StartsWith(app)&&!shelf.Fallback,"storage");
        focus=keys[14];
        Check(shelf.Read(focus).kind=="link"&&shelf.Read(keys[13]).kind=="app","link or app");
        Check(shelf.Read(keys[11]).thumb.StartsWith("data:image/"),"thumbnail");
        Check(shelf.Payload(keys[12],2000000).SequenceEqual(bytes),"file backup");
        Check(!Encoding.UTF8.GetString(File.ReadAllBytes(Path.Combine(shelf.Root,keys[0]+".ppmem"))).Contains("private note"),"plain storage");
        Check(Json.Serialize(shelf.Page(0,false,true,focus,7)).Contains("\"page\":1"),"paging");
        Check(Json.Serialize(shelf.Page(0,false,false,null,9)).Contains("\"take\":6"),"preview");
        shelf.Command("memoryStar",new Dictionary<string,object>{{"id",focus}},m=>{},false);
        shelf.Toggle(false);shelf.Remember(new[]{ShareItem.Text("ignored")});shelf.Pending.Wait();
        shelf=new MemoryShelf(app,dir,m=>{});
        Check(!shelf.Enabled&&shelf.Keys(true).Single()==focus&&shelf.Keys(false).Length==15,"paused restart");
        shelf.Toggle(true);shelf.Delete(keys[0]);Check(shelf.Keys(false).Length==14,"delete");
        try{shelf.Read("../invalid");throw new Exception("invalid accepted");}catch(InvalidDataException){}
        string locked=Path.Combine(dir,"locked");File.WriteAllText(locked,"");
        var other=new MemoryShelf(locked,dir,m=>{});Check(other.Fallback,"fallback");
        Console.WriteLine("PASS archive, transfer, payload, pagination, restart, star, pause, delete and fallback");
    }
    class Fake:HttpMessageHandler {
        public int calls;
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage msg,CancellationToken ct){
            calls++;
            bool deep=msg.RequestUri.Host=="api.deepseek.com";
            string content;
            if(deep){
                Check(msg.Method==HttpMethod.Post&&msg.Headers.Authorization.Parameter=="test-dummy-token"&&msg.Content.ReadAsStringAsync().Result.Contains("deepseek-flash"),"DeepSeek request");
                content=Json.Serialize(new{choices=new[]{new{message=new{content="{\"source\":\"en\",\"translation\":\"蓝色\"}"}}}});
            }else{
                Check(msg.RequestUri.Host=="api.mymemory.translated.net"&&msg.Headers.Authorization==null,"no keys to free service");
                content=Json.Serialize(new{responseStatus=200,responseData=new{translatedText="蓝色",detectedLanguage="en"}});
            }
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=new StringContent(content)});
        }
    }
    static void Translation(){
        var input=String.Concat(Enumerable.Repeat("🚢航线 English\n",130));
        var parts=Translator.Parts(input).ToArray();
        Check(String.Concat(parts)==input&&parts.All(v=>Encoding.UTF8.GetByteCount(v)<=480&&!Char.IsHighSurrogate(v.Last())),"parts");
        string reply="";var fake=new Fake();
        using(var t=new Translator(dir,m=>reply=Json.Serialize(m),fake)){
            var msg=new Dictionary<string,object>{{"request",1},{"target","zh-CN"},{"service","free"},{"text","blue"}};
            t.Command("translationRun",msg);Check(fake.calls==0&&reply.Contains("确认"),"consent");
            msg["allow"]=true;t.Command("translationRun",msg);
            Check(fake.calls==1&&SpinWait.SpinUntil(()=>reply.Contains("蓝色"),2000),"free "+fake.calls+" "+reply);
            t.Command("translationSave",new Dictionary<string,object>{{"service","deepseek"},{"key","test-dummy-token"}});
            Check(!reply.Contains("test-dummy-token")&&reply.Contains("\"approved\":false"),"provider consent");
        }
        Check(!Encoding.UTF8.GetString(File.ReadAllBytes(Path.Combine(dir,"translation.bin"))).Contains("test-dummy-token"),"key is plain");
        using(var t=new Translator(dir,m=>reply=Json.Serialize(m),new Fake())){
            var result=t.Translate("blue","zh-CN",CancellationToken.None).GetAwaiter().GetResult();
            Check(result.text=="蓝色"&&result.language=="en","mock deepseek");
            t.Command("translationSave",new Dictionary<string,object>{{"service","free"},{"remove",true}});
            Check(reply.Contains("\"hasKey\":false"),"forget");
        }
        Console.WriteLine("PASS consent gate, free and DeepSeek transports (mock), Unicode limits and credential removal");
    }
    static async Task Live(){
        using(var b=new Bitmap(530,104)){
            using(var f=new Font("Segoe UI",37))
            using(var g=Graphics.FromImage(b)){g.Clear(Color.White);g.DrawString("The blue sky",f,Brushes.Black,8,8);}
            var text=await Ocr.Read(b);
            Console.WriteLine("Synthetic OCR: "+text);
            Check(text.Equals("The blue sky",StringComparison.OrdinalIgnoreCase),"OCR failed");
            using(var t=new Translator(dir,m=>{})){
                var result=await t.Translate(text,"zh-CN",CancellationToken.None);
                Console.WriteLine("Live MyMemory: "+result.language+" -> "+result.text);
                Check(result.language.StartsWith("en")&&result.text.Contains("天"),"translation failed");
            }
        }
    }
    static async Task WindowTest(){
        var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(dir,"browser"));
        var window=new MemoryWindow(env,shelf,focus,"index"){
            WindowStartupLocation=WindowStartupLocation.Manual,Left=-29000,Top=-29000,ShowInTaskbar=false,ShowActivated=false,Opacity=0
        };
        try{
            var view=(WebView2)window.Content;
            window.Show();
            for(int i=0;i<90;i++){
                await Task.Delay(120);
                if(view.CoreWebView2==null)continue;
                if(await view.ExecuteScriptAsync("document.querySelector('#doc')?.textContent.includes('example.org/page')")=="true")break;
            }
            string info=await view.ExecuteScriptAsync("[location.href.slice(0,20),document.querySelector('#count')?.textContent,document.querySelector('#pager')?.textContent,document.querySelector('#doc')?.textContent.includes('example.org/page')]");
            Console.WriteLine("Memory WebView "+info);
            Check(info.Contains("14 条")&&info.Contains("2 / 2")&&info.Contains("true"),"memory window");
            await view.ExecuteScriptAsync("document.getElementById('prev').click()");
            await Task.Delay(450);
            Check(await view.ExecuteScriptAsync("document.querySelectorAll('#rows .entry').length===10 && document.querySelector('#doc').textContent.includes('<code>中文</code>')")=="true","prev and text");
        }finally{window.Close();}
    }
    [STAThread] static int Main(string[] args){
        dir=args[0];
        try{
            History();Translation();
            if(args.Contains("-live"))Task.Run(()=>Live()).GetAwaiter().GetResult();
            int code=1;
            var app=new Application{ShutdownMode=ShutdownMode.OnExplicitShutdown};
            app.Startup+=async(s,e)=>{
                try{await WindowTest();code=0;}
                catch(Exception ex){Console.WriteLine(ex);}
                finally{app.Shutdown();}
            };
            app.Run();return code;
        }catch(Exception ex){Console.WriteLine(ex);return 1;}
    }
}
