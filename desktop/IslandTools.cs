using System;
using System.Collections.Generic;
using System.Drawing;

internal sealed partial class Island {
    dynamic library,translator;
    System.Windows.Window libraryView;
    void InitTools(){
        if(plugins.Has("memory")&&library==null){
            try{
                library=plugins.Create("memory","MemoryShelf",Folder,dataDir,(Action<object>)Send);
                if(transfer!=null)transfer.Remember=new Action<ShareItem[]>(items=>library.Remember(items));
            }catch{Send(new{type="tip",text="记忆目录不可写，本次仅使用互传"});}
        }
        if(!plugins.Has("translate"))return;
        if(translator==null)translator=plugins.Create("translate","Translator",dataDir,(Action<object>)Send,null);
        translator.Status();
    }
    void ToolsCommand(string type,Dictionary<string,object> msg){
        if(type=="translationTarget"){
            object target;
            if(msg.TryGetValue("target",out target)&&target is string&&((string)target).Length<=8)
                captureTarget=(string)target;
            return;
        }
        if(type.StartsWith("translation",StringComparison.Ordinal)){
            if(translator!=null)translator.Command(type,msg);
            return;
        }
        if(library==null){Send(new{type="memoryTip",message="无法访问记忆目录，请检查磁盘和权限"});return;}
        if(type!="memoryExpand"){library.Command(type,msg,(Action<object>)Send,false);return;}
        string selected=msg.ContainsKey("id")?msg["id"] as string:null;
        string style=msg.ContainsKey("skin")?msg["skin"] as string:null;
        Dispatcher.BeginInvoke(new Action(()=>{
            if(closed)return;
            if(libraryView!=null){((dynamic)libraryView).SelectItem(selected,style);return;}
            libraryView=plugins.Create("memory","MemoryWindow",core.Environment,(object)library,selected,style);
            libraryView.Closed+=(s,e)=>libraryView=null;
            libraryView.Show();
        }));
    }
    string captureTarget="zh-CN";
    System.Windows.Forms.Control CreateCapturePanel(Func<Bitmap> render,Action close){
        if(translator==null)return null;
        try{
            return (System.Windows.Forms.Control)plugins.Create("translate","SnipTranslation",
                (object)translator,render,close,captureTarget);
        }catch(Exception ex){
            Log("capture translation",ex);
            return null;
        }
    }
    void CloseTools(){
        if(translator!=null)translator.Dispose();
        if(libraryView!=null)libraryView.Close();
        if(library!=null)try{library.Pending.Wait(4000);}catch{}
    }
}
