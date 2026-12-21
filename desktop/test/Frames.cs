using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Threading.Tasks;
using System.IO;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

// Timing probe for the WPF presentation path. Never moves the system pointer.
internal class Frames:Window {
    readonly WebView2CompositionControl view;
    readonly string source;
    readonly Stopwatch watch=Stopwatch.StartNew();
    readonly List<double> changes=new List<double>(),renders=new List<double>();
    readonly List<ImageSource> images=new List<ImageSource>();
    CoreWebView2 core;
    [STAThread] static int Main(string[] args){
        var app=new Application();
        return app.Run(new Frames(Path.GetFullPath(args[0])));
    }
    Frames(string path){
        source=path;Width=568;Height=500;WindowStyle=WindowStyle.None;ResizeMode=ResizeMode.NoResize;
        AllowsTransparency=true;Background=Brushes.Transparent;ShowInTaskbar=false;ShowActivated=false;Opacity=0;
        view=new WebView2CompositionControl{DefaultBackgroundColor=System.Drawing.Color.Transparent,AllowExternalDrop=false};
        Content=view;Loaded+=Load;
    }
    void Attach(DependencyObject parent){
        var image=parent as Image;
        if(image!=null&&image.Source!=null){
            Console.WriteLine("source="+image.Source.GetType());
            images.Add(image.Source);
            image.Source.Changed+=(s,e)=>changes.Add(watch.Elapsed.TotalMilliseconds);
        }
        for(int i=0;i<VisualTreeHelper.GetChildrenCount(parent);i++)Attach(VisualTreeHelper.GetChild(parent,i));
    }
    static void Describe(string label,List<double> times){
        if(times.Count<2){Console.WriteLine(label+" samples="+times.Count);return;}
        var d=times.Skip(1).Zip(times,(b,a)=>b-a).Where(x=>x>.5).OrderBy(x=>x).ToArray();
        if(d.Length==0)return;
        Console.WriteLine("{0} count={1} median={2:F1}ms p95={3:F1}ms",label,d.Length+1,d[d.Length/2],d[(int)(d.Length*.95)]);
    }
    async void Load(object sender,RoutedEventArgs args){
        int code=1;
        try{
            var env=await CoreWebView2Environment.CreateAsync(null,Path.GetFullPath("desktop/obj/FrameProfile"));
            await view.EnsureCoreWebView2Async(env);core=view.CoreWebView2;
            core.SetVirtualHostNameToFolderMapping("island.pp.local",source,CoreWebView2HostResourceAccessKind.Deny);
            var ready=new TaskCompletionSource<bool>();
            core.WebMessageReceived+=(s,e)=>{if(e.WebMessageAsJson.Contains("\"ready\""))ready.TrySetResult(true);};
            core.Navigate("https://island.pp.local/index.html");
            if(await Task.WhenAny(ready.Task,Task.Delay(7000))!=ready.Task)throw new TimeoutException();
            await Task.Delay(900);
            Attach(view);
            CompositionTarget.Rendering+=(s,e)=>renders.Add(watch.Elapsed.TotalMilliseconds);
            core.PostWebMessageAsJson("{\"type\":\"enter\"}");
            await Task.Delay(540);
            changes.Clear();renders.Clear();
            await core.ExecuteScriptAsync(@"window.probe={frames:[],switches:[]};
            let testStart=performance.now(),n=0;
            function check(t){
                if(t-testStart>3000)return;
                probe.frames.push(t);
                if(t-testStart>=n*60){
                  const tab=document.querySelector('#nav [data-value='+['mail','search','todo','share','todo','search','mail','music'][n%8]+']');
                  const start=performance.now();
                  tab.dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
                  probe.switches.push(performance.now()-start);n++;
                }
                requestAnimationFrame(check);
            }requestAnimationFrame(check);");
            await Task.Delay(3080);
            Describe("WebView surface change",changes);
            Describe("WPF render",renders);
            Console.WriteLine("browser "+await core.ExecuteScriptAsync(@"(()=>{const {frames:f,switches:s}=probe;
            const d=f.slice(1).map((t,i)=>t-f[i]).sort((a,b)=>a-b);s.sort((a,b)=>a-b);
            return {frames:f.length,frame95:d[Math.floor(d.length*.95)],switches:s.length,handler95:s[Math.floor(s.length*.95)],mode:document.querySelector('#dock').dataset.mode}})()"));
            code=0;
        }catch(Exception e){Console.Error.WriteLine(e);}
        finally{view.Dispose();Application.Current.Shutdown(code);}
    }
}
