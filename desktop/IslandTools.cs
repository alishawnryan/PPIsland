using System;
using System.Collections.Generic;
using System.Drawing;
using System.Threading.Tasks;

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
    int captureTicket;
    async void TranslateCapture(Bitmap image){
        using(image){
            if(closed)return;
            int ticket=++captureTicket;
            ShowIsland("translationLoading");
            string value="",error="";
            try{
                value=await Task.Run(()=>(Task<string>)plugins.Find("translate","Ocr").GetMethod("Read",System.Reflection.BindingFlags.Static|System.Reflection.BindingFlags.NonPublic).Invoke(null,new object[]{image}));
                if(String.IsNullOrWhiteSpace(value))error="没有识别到文字，请框选更清晰的区域";
                if(value.Length>2000)error="文字较多，请编辑至 "+2000+" 字内再翻译";
            }catch(NotSupportedException){error="请先在 Windows 的语言选项中安装文字识别组件";}
            catch{error="截图识字失败，请检查系统语言包或重新框选";}
            if(!closed&&ticket==captureTicket)Send(new{type="translationCapture",text=value,error});
        }
    }
    void CloseTools(){
        if(translator!=null)translator.Dispose();
        if(libraryView!=null)libraryView.Close();
        if(library!=null)try{library.Pending.Wait(4000);}catch{}
    }
}
