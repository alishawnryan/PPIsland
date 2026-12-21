using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Diagnostics;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using Microsoft.Web.WebView2.Core;
using Pt=System.Drawing.Point;

// A local DComp input probe. Never moves the system cursor, starts external
// services, or uses the user's profile. rAF is a renderer metric, not scanout.
internal sealed class HoverTiming:Window {
    [DllImport("user32.dll")]static extern int SetWindowRgn(IntPtr h,IntPtr r,bool redraw);
    [DllImport("gdi32.dll")]static extern IntPtr CreateRectRgn(int l,int t,int r,int b);
    readonly JavaScriptSerializer json=new JavaScriptSerializer();
    readonly Stopwatch clock=Stopwatch.StartNew();
    readonly List<double> delivered=new List<double>();
    CoreWebView2CompositionController input;
    CoreWebView2 core;
    double started;
    readonly string[] options;
    [STAThread]static int Main(string[] args){return new Application().Run(new HoverTiming(args));}
    HoverTiming(string[] args){
        options=args;
        WindowStyle=WindowStyle.None;ResizeMode=ResizeMode.NoResize;ShowInTaskbar=false;
        ShowActivated=false;AllowsTransparency=true;Width=568;Height=500;Opacity=0;
        Loaded+=Run;
    }
    void Move(int x,int y){
        started=clock.Elapsed.TotalMilliseconds;
        double s=input.RasterizationScale;
        input.SendMouseInput(CoreWebView2MouseEventKind.Move,0,0,new Pt((int)(x*s),(int)(y*s)));
    }
    async void Run(object sender,RoutedEventArgs args){
        var h=new WindowInteropHelper(this).Handle;
        SetWindowRgn(h,CreateRectRgn(0,0,0,0),false);
        var view=new CompositionView(this);Content=view;
        int code=1;
        try{
            var env=await CoreWebView2Environment.CreateAsync(null,Path.GetFullPath("desktop/obj/TimingProfile"));
            await view.Start(env);
            if(!options.Contains("gpu"))HwndSource.FromHwnd(h).CompositionTarget.RenderMode=RenderMode.SoftwareOnly;
            input=(CoreWebView2CompositionController)typeof(CompositionView).GetField("controller",BindingFlags.NonPublic|BindingFlags.Instance).GetValue(view);
            core=view.Core;
            core.SetVirtualHostNameToFolderMapping("island.pp.local",Path.GetFullPath(options[0]),CoreWebView2HostResourceAccessKind.Deny);
            var ready=new TaskCompletionSource<bool>();
            core.WebMessageReceived+=(o,e)=>{
                var msg=json.Deserialize<Dictionary<string,object>>(e.WebMessageAsJson);
                if((string)msg["type"]=="ready")ready.TrySetResult(true);
                if((string)msg["type"]=="timing")delivered.Add(clock.Elapsed.TotalMilliseconds-started);
                if((string)msg["type"]=="hitAreas"){
                    var list=(System.Collections.ArrayList)msg["rects"];
                    view.SetAreas(list.Cast<System.Collections.ArrayList>().Select(row=>new Rect((int)row[0],(int)row[1],(int)row[2],(int)row[3])).ToArray());
                }
            };
            await core.AddScriptToExecuteOnDocumentCreatedAsync("localStorage.clear()");
            core.Navigate("https://island.pp.local/index.html");
            if(await Task.WhenAny(ready.Task,Task.Delay(7000))!=ready.Task)throw new Exception("load timeout");
            core.PostWebMessageAsJson(json.Serialize(new{type="catalog",apps=Enumerable.Range(1,162).Select(i=>new{id="t"+i,name="Program "+i,alias="p"+i}).ToArray()}));
            if(options.Contains("playing"))core.PostWebMessageAsJson(json.Serialize(new{
                type="sample",raw=new{title="Local - Artist",ratio=.52,playing=true,seekable=true},
                track=new{provider="netease",id="123",name="Local",artist="Artist",duration=180000}
            }));
            await Task.Delay(400);
            await core.ExecuteScriptAsync(@"(()=>{
              const d=document.getElementById('dock');
              let samples=[],frames=[],last=0,t=0;
              window.startProbe=()=>{samples=[];frames=[];last=0};
              const tick=now=>{if(last)frames.push(now-last);last=now;requestAnimationFrame(tick)};
              requestAnimationFrame(tick);
              const start=e=>{if(e.target===d||e.target.matches('#nav button'))t=performance.now()};
              d.addEventListener('pointerenter',start,true);
              new MutationObserver(()=>{
                if(d.dataset.mode!=='open'||!t)return;
                samples.push(performance.now()-t);t=0;
                chrome.webview.postMessage({type:'timing'});
              }).observe(d,{attributes:true,attributeFilter:['data-mode','data-page']});
              const stats=a=>{a.sort((a,b)=>a-b);return [a.length,...[.5,.95,1].map(q=>+(a[Math.ceil(a.length*q)-1]||0).toFixed(2))]};
              window.reportProbe=()=>({events:stats(samples),frames:stats(frames),over25:frames.filter(x=>x>25).length,mode:d.dataset.mode,page:d.dataset.page});
            })()");
            for(int i=0;i<5;i++){
                if(i!=0){
                    input.SendMouseInput(CoreWebView2MouseEventKind.Leave,0,0,Pt.Empty);
                    await Task.Delay(330);
                }
                if(options.Contains("low"))core.MemoryUsageTargetLevel=CoreWebView2MemoryUsageTargetLevel.Low;
                await Task.Delay(600);
                await core.ExecuteScriptAsync("startProbe()");
                if(options.Contains("low"))core.MemoryUsageTargetLevel=CoreWebView2MemoryUsageTargetLevel.Normal;
                Move(284,28);await Task.Delay(306);
                if(i==0)Console.WriteLine("first "+await core.ExecuteScriptAsync("reportProbe()"));
            }
            Console.WriteLine("open ms "+String.Join(", ",delivered.Select(x=>x.ToString("F2"))));
            delivered.Clear();
            var points=json.Deserialize<Dictionary<string,int[]>>(await core.ExecuteScriptAsync(@"Object.fromEntries(Array.from(document.querySelectorAll('#nav button'),b=>{const r=b.getBoundingClientRect();return [b.dataset.value,[Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]]}))"));
            string[] labels=options.Contains("home")?new[]{"mail","search","todo","share","auth","home","auth","share","todo","search","mail","music"}:new[]{"mail","search","todo","share","todo","search","mail","music"};
            await core.ExecuteScriptAsync("startProbe()");
            for(int i=0;i<96;i++){
                var pt=points[labels[i%labels.Length]];
                Move(pt[0],pt[1]);await Task.Delay(43);
            }
            await Task.Delay(300);
            var result=await core.ExecuteScriptAsync("reportProbe()");
            delivered.Sort();
            Console.WriteLine("switch count/p50/p95/max "+result);
            Console.WriteLine("SendMouseInput to state roundtrip p50={0:F2}ms p95={1:F2}ms",delivered[delivered.Count/2],delivered[(int)(delivered.Count*.95)]);
            if(delivered.Count!=96||!result.Contains("\"page\":\"music\""))throw new Exception("Lost hover transitions");
            code=0;
        }catch(Exception e){Console.Error.WriteLine(e);}
        finally{view.Dispose();Application.Current.Shutdown(code);}
    }
}
