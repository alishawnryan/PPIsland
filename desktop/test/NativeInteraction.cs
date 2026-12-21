using System;
using System.Linq;
using System.Collections.Generic;
using System.Threading.Tasks;
using System.Runtime.InteropServices;
using System.Reflection;
using System.Windows;
using System.Windows.Interop;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using System.IO;
using Point=System.Drawing.Point;

// Test real Chromium input routing against a separate local UI bundle, without
// starting a player or mail service or borrowing keyboard/mouse focus.
internal sealed class NativeInteraction:Window {
    [DllImport("user32.dll")]static extern int SetWindowRgn(IntPtr hwnd,IntPtr rgn,bool draw);
    [DllImport("user32.dll")]static extern IntPtr SendMessage(IntPtr h,int msg,IntPtr wParam,IntPtr lParam);
    [DllImport("gdi32.dll")]static extern IntPtr CreateRectRgn(int l,int t,int r,int b);
    [STAThread]static int Main(){return new Application().Run(new NativeInteraction());}
    CoreWebView2CompositionController browser;
    CoreWebView2 core;
    readonly JavaScriptSerializer json=new JavaScriptSerializer();
    readonly List<string> errors=new List<string>();
    NativeInteraction(){
        WindowStyle=WindowStyle.None;ResizeMode=ResizeMode.NoResize;ShowInTaskbar=false;
        ShowActivated=false;AllowsTransparency=true;Width=568;Height=560;Opacity=0;
        Loaded+=Run;
    }
    void Move(int x,int y,bool held=false){
        var scale=browser.RasterizationScale;
        browser.SendMouseInput(CoreWebView2MouseEventKind.Move,(CoreWebView2MouseEventVirtualKeys)(held?1:0),0,
          new Point((int)Math.Round(x*scale),(int)Math.Round(y*scale)));
    }
    void Button(int x,int y,bool pressed){
        var scale=browser.RasterizationScale;
        browser.SendMouseInput(pressed?CoreWebView2MouseEventKind.LeftButtonDown:CoreWebView2MouseEventKind.LeftButtonUp,
          (CoreWebView2MouseEventVirtualKeys)(pressed?1:0),0,new Point((int)(x*scale),(int)(y*scale)));
    }
    Task<string> Js(string expression){return core.ExecuteScriptAsync(expression);}
    async Task Expect(string expression){
        for(int i=0;i<20;i++){if(await Js(expression)=="true")return;await Task.Delay(32);}
        throw new Exception("Expected "+expression+" got "+await Js("document.querySelector('#dock').dataset"));
    }
    async Task<int[]> PointOn(string css){
        return json.Deserialize<int[]>(await Js("(()=>{const r=document.querySelector("+json.Serialize(css)+").getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]})()"));
    }
    // Load the packaged shortcut dispatcher in its test mode. Exercise WM_HOTKEY
    // on our own hidden window without taking a global binding from another app.
    IDisposable TestLauncher(IntPtr h,out Action toggle){
        var app=Assembly.LoadFrom(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"PPIsland.exe"));
        var type=app.GetType("Launcher",true);
        string dir=Path.GetFullPath("desktop/obj/NativeProfile/keys-fixture");
        Directory.CreateDirectory(dir);
        const int combination=6*256+75; // Ctrl Shift K
        File.WriteAllText(Path.Combine(dir,"keys.json"),json.Serialize(new{search=combination}));
        Action<object> post=msg=>core.PostWebMessageAsJson(json.Serialize(msg));
        Action<string> show=action=>post(new{type=action});
        var host=(IDisposable)Activator.CreateInstance(type,h,dir,post,show,true);
        var flags=BindingFlags.Instance|BindingFlags.NonPublic;
        var wanted=(Dictionary<string,int>)type.GetField("wanted",flags).GetValue(host);
        if(wanted["search"]!=combination)throw new Exception("custom binding was not loaded");
        var ids=(Dictionary<string,int>)type.GetField("ids",flags).GetValue(host);
        toggle=()=>SendMessage(h,0x312,new IntPtr(ids["search"]),new IntPtr((75<<16)|6));
        return host;
    }
    async Task Pictures(){
        // Synthetic capture only. Inspect the packaged file-drop payload, then feed
        // those paths to a local Chromium drop target without a network or OS input.
        var app=Assembly.LoadFrom(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"PPIsland.exe"));
        string dir=Path.GetFullPath("desktop/obj/NativeProfile/picture-fixture");
        Directory.CreateDirectory(dir);
        var type=app.GetType("LocalPictures",true);
        var store=Activator.CreateInstance(type,dir,new Action<object>(o=>{}));
        object file;
        using(var bitmap=new System.Drawing.Bitmap(413,217)){
            using(var g=System.Drawing.Graphics.FromImage(bitmap))g.Clear(System.Drawing.Color.SteelBlue);
            file=type.GetMethod("Save").Invoke(store,new object[]{bitmap});
        }
        var data=(DataObject)type.GetMethod("DragData").Invoke(store,new[]{file});
        var files=data.GetFileDropList().Cast<string>().ToArray();
        try{
            var meta=file.GetType().GetMethod("Meta").Invoke(file,null);
            var id=file.GetType().GetField("Id").GetValue(file).ToString();
            var thumb=type.GetMethod("Thumbnail",BindingFlags.NonPublic|BindingFlags.Static).Invoke(null,new[]{file});
            var actions=new List<string>();
            core.WebMessageReceived+=(s,e)=>{
                var m=json.Deserialize<Dictionary<string,object>>(e.WebMessageAsJson);
                if(m.ContainsKey("item")&&(string)m["item"]==id)actions.Add((string)m["type"]);
            };
            core.PostWebMessageAsJson(json.Serialize(new{type="share"}));
            core.PostWebMessageAsJson(json.Serialize(new{type="screenshots",items=new[]{meta},added=true}));
            core.PostWebMessageAsJson(json.Serialize(new{type="picture",id,src=thumb}));
            await Expect("!!document.querySelector('#shotStrip img')");await Task.Delay(360);
            var pos=await PointOn("#shotStrip [data-picture]");
            int x=pos[0],y=pos[1];
            Move(x,y);Button(x,y,true);Button(x,y,false);await Task.Delay(120);
            core.PostWebMessageAsJson(json.Serialize(new{type="pictureDone",action="viewPicture"}));
            Button(x,y,true);Move(x+15,y,true);await Task.Delay(100);Button(x+15,y,false);await Task.Delay(120);
            if(!actions.SequenceEqual(new[]{"viewPicture","dragPicture"}))
                throw new Exception("Picture input: "+String.Join(",",actions));
            core.NavigateToString(@"<body style='margin:0'><main style='height:100vh'>Fixture</main>
                <script>document.ondragover=e=>e.preventDefault();
                document.ondrop=async e=>{e.preventDefault();const f=e.dataTransfer.files[0];
                  const b=await createImageBitmap(f);window.accepted=[f.name,f.type,b.width,b.height]}</script>");
            await Expect("document.body.innerText==='Fixture'");
            var payload=new{items=new object[0],files,dragOperationsMask=1};
            foreach(string op in new[]{"dragEnter","dragOver","drop"}){
                await core.CallDevToolsProtocolMethodAsync("Input.dispatchDragEvent",json.Serialize(new{type=op,x=100,y=100,data=payload}));
                await Task.Delay(70);
            }
            await Expect("window.accepted?.join('|')==="+json.Serialize(Path.GetFileName(files[0])+"|image/png|413|217"));
            Console.WriteLine("Native capture thumbnail click, drag threshold, CF_HDROP path and local Chromium image drop passed");
        }finally{
            if(files.Length==1&&Path.GetDirectoryName(files[0])==Path.Combine(dir,"Screenshots"))File.Delete(files[0]);
        }
    }
    async void Run(object sender,RoutedEventArgs args){
        var code=1;
        var h=new WindowInteropHelper(this).Handle;
        SetWindowRgn(h,CreateRectRgn(0,0,0,0),false);
        var view=new CompositionView(this);Content=view;IDisposable launcher=null;
        try{
            var env=await CoreWebView2Environment.CreateAsync(null,Path.GetFullPath("desktop/obj/NativeProfile"));
            await view.Start(env);
            browser=(CoreWebView2CompositionController)typeof(CompositionView).GetField("controller",BindingFlags.NonPublic|BindingFlags.Instance).GetValue(view);
            core=view.Core;
            var directory=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"ui");
            core.SetVirtualHostNameToFolderMapping("island.pp.local",directory,CoreWebView2HostResourceAccessKind.Deny);
            core.Settings.AreDefaultContextMenusEnabled=false;
            var ready=new TaskCompletionSource<bool>();
            int areas=0;bool sought=false;
            core.WebMessageReceived+=(s,e)=>{
                var data=json.Deserialize<Dictionary<string,object>>(e.WebMessageAsJson);
                var type=(string)data["type"];
                if(type=="ready")ready.TrySetResult(true);
                if(type=="hitAreas")areas++;
                if(type=="error")errors.Add((string)data["message"]);
                if(type=="control"&&(string)data["action"]=="seek"){
                    double ratio=Convert.ToDouble(data["ratio"]);
                    sought=ratio>.58&&ratio<.75;
                }
            };
            await core.AddScriptToExecuteOnDocumentCreatedAsync("window.onerror=m=>chrome.webview.postMessage({type:'error',message:m})");
            core.Navigate("https://island.pp.local/index.html");
            if(await Task.WhenAny(ready.Task,Task.Delay(7000))!=ready.Task)throw new Exception("not ready");
            core.PostWebMessageAsJson(json.Serialize(new{type="catalog",apps=Enumerable.Range(1,162).Select(i=>new{id="test"+i,name="Program "+i,alias="p"+i}).ToArray()}));
            await Task.Delay(530);
            Move(284,27);
            await Expect("document.querySelector('#dock').dataset.mode==='open'");
            await Task.Delay(340);
            string[] names={"mail","search","todo","share","todo","search","mail","music"};
            var points=new List<int[]>();
            foreach(var name in names)points.Add(await PointOn("#nav [data-value="+name+"]"));
            await Js(@"(()=>{window.delays=[];new PerformanceObserver(o=>delays.push(...o.getEntries().map(e=>Math.round(e.duration)))).observe({type:'longtask'});window.observed=[];window.enters=[];document.querySelector('#nav').addEventListener('pointermove',e=>enters.push([Math.round(performance.now()),e.clientX,e.target.closest('button')?.dataset.value]));const n=document.querySelector('#dock');new MutationObserver(()=>{if(observed.at(-1)!==n.dataset.page)observed.push(n.dataset.page)}).observe(n,{attributes:true,attributeFilter:['data-page']})})()");
            for(int i=0;i<48;i++){
                var pt=points[i%8];
                Move(pt[0],pt[1]);
                await Task.Delay(55);
            }
            await Task.Delay(350);
            await Expect("document.querySelector('#dock').dataset.page==='music'&&!document.querySelector('.travelling')");
            var observed=json.Deserialize<string[]>(await Js("observed"));
            Console.WriteLine("Native hover route: "+observed.Length+"/48, hit area changes="+areas);
            Console.WriteLine("Long tasks during menu pass (ms): "+await Js("delays"));
            if(areas<2||observed.Length<48||errors.Any())throw new Exception("Unexpected hover state "+String.Join(" ",errors)+" "+await Js("({observed,enters})"));
            core.PostWebMessageAsJson(json.Serialize(new{type="sample",raw=new{title="Local - Artist",ratio=.26,playing=true,seekable=true},
                track=new{provider="netease",id="123",name="Local",artist="Artist",duration=180000}}));
            await Expect("!document.querySelector('#seek').disabled");
            var scrub=await PointOn("#seek");
            int x=scrub[0],y=scrub[1];
            Move(x-80,y);Button(x-80,y,true);await Task.Delay(60);
            Move(x+66,y,true);await Task.Delay(60);Button(x+66,y,false);await Task.Delay(150);
            if(!sought)throw new Exception("seek did not match drag");
            browser.SendMouseInput(CoreWebView2MouseEventKind.Leave,0,0,Point.Empty);
            await Expect("document.querySelector('#dock').dataset.mode==='compact'");
            if(errors.Any())throw new Exception(String.Join(" ",errors));
            await Expect("document.querySelector('#dock').classList.contains('morphing')");
            Move(284,78);
            await Expect("document.querySelector('#dock').dataset.mode==='open'");
            await Task.Delay(300);
            Move(284,29);
            Action toggle;launcher=TestLauncher(h,out toggle);
            toggle();
            await Expect("document.activeElement.id==='query'");
            await Js("document.querySelector('#query').value='code'");
            toggle();
            await Expect("document.querySelector('#dock').dataset.mode==='compact' && document.activeElement.id!=='query'");
            await Task.Delay(285);
            await Expect("document.querySelector('#dock').dataset.mode==='compact'");
            toggle();
            await Expect("document.activeElement.id==='query'");
            await core.CallDevToolsProtocolMethodAsync("Input.dispatchKeyEvent",json.Serialize(new{type="keyDown",key="Escape",code="Escape",windowsVirtualKeyCode=27}));
            await core.CallDevToolsProtocolMethodAsync("Input.dispatchKeyEvent",json.Serialize(new{type="keyUp",key="Escape",code="Escape",windowsVirtualKeyCode=27}));
            await Task.Delay(300);
            await Expect("document.querySelector('#dock').dataset.mode==='compact' && !document.querySelector('.morphing,.coverFlight,.travelling')");
            core.PostWebMessageAsJson(json.Serialize(new{type="settings"}));
            await Expect("!document.querySelector('#sizePanel').hidden");
            await Js("(()=>{const el=document.querySelector('#transparency');el.value=39;el.dispatchEvent(new Event('input',{bubbles:true}))})()");
            await Expect("getComputedStyle(document.querySelector('#island')).opacity==='0.61'");
            core.PostWebMessageAsJson(json.Serialize(new{type="fullscreen",enabled=true}));
            await Expect("document.querySelector('#dock').dataset.mode==='edge' && document.querySelector('#sizePanel').hidden");
            await Expect("Math.round(document.querySelector('#dock').getBoundingClientRect().top*devicePixelRatio)===2");
            core.PostWebMessageAsJson(json.Serialize(new{type="fullscreen",enabled=false}));
            await Expect("document.querySelector('#dock').dataset.mode==='compact' && getComputedStyle(document.querySelector('#island')).opacity==='0.61'");
            var loaded=new TaskCompletionSource<bool>();
            core.NavigationCompleted+=(a,b)=>loaded.TrySetResult(b.IsSuccess);
            core.Reload();
            if(await Task.WhenAny(loaded.Task,Task.Delay(5500))!=loaded.Task||!loaded.Task.Result)throw new Exception("reload failed");
            await Expect("document.querySelector('#transparency').value==='39' && getComputedStyle(document.querySelector('#island')).opacity==='0.61'");
            await Js("document.querySelector('#resetTransparency').click()");
            await Expect("getComputedStyle(document.querySelector('#island')).opacity==='1'");
            core.PostWebMessageAsJson(json.Serialize(new{type="mailAccount",account="test",address="sample@example.invalid",service="Gmail"}));
            core.PostWebMessageAsJson(json.Serialize(new{type="mailInbox",account="test",validity="1",last=30,unread=0,older=1,
                rows=Enumerable.Range(1,30).Select(i=>new{uid=i.ToString(),from="Example",title="Report "+i,stamp=i,read=true}).ToArray()}));
            core.PostWebMessageAsJson(json.Serialize(new{type="openInbox",account="test"}));
            await Expect("document.querySelectorAll('.letterRow').length===30");
            await Task.Delay(320);
            var inbox=await PointOn("#inbox");Move(inbox[0],inbox[1]);
            var wheelScale=browser.RasterizationScale;
            browser.SendMouseInput(CoreWebView2MouseEventKind.Wheel,0,unchecked((uint)-360),new Point((int)(inbox[0]*wheelScale),(int)(inbox[1]*wheelScale)));
            await Expect("document.querySelector('#inbox').scrollTop>30");
            var auth=await PointOn("#nav [data-value=auth]");Move(auth[0],auth[1]);
            await Expect("document.querySelector('#dock').dataset.page==='auth'");
            Console.WriteLine("Native inbox wheel scrolling and sixth tab passed");
            Console.WriteLine("DirectComposition hover, seek, interrupted fold, shortcut, Escape, fullscreen and persistent opacity passed");
            await Pictures();
            code=0;
        }catch(Exception e){Console.Error.WriteLine(e);}
        finally{if(launcher!=null)launcher.Dispose();view.Dispose();Application.Current.Shutdown(code);}
    }
}
