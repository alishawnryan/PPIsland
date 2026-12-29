using System;
using System.Collections.Generic;
using System.Drawing;
using System.Threading.Tasks;

internal sealed partial class Island {
    MemoryShelf library;
    MemoryWindow libraryView;
    Translator translator;
    void InitTools(){
        if(library==null){
            try{
                library=new MemoryShelf(Folder,dataDir,Send);
                transfer.Remember=library.Remember;
            }catch{Send(new{type="tip",text="记忆目录不可写，本次仅使用互传"});}
        }
        if(translator==null)translator=new Translator(dataDir,Send);
        translator.Status();
    }
    void ToolsCommand(string type,Dictionary<string,object> msg){
        if(type.StartsWith("translation",StringComparison.Ordinal)){
            if(translator!=null)translator.Command(type,msg);
            return;
        }
        if(library==null){Send(new{type="memoryTip",message="无法访问记忆目录，请检查磁盘和权限"});return;}
        if(type!="memoryExpand"){library.Command(type,msg,Send,false);return;}
        string selected=msg.ContainsKey("id")?msg["id"] as string:null;
        string style=msg.ContainsKey("skin")?msg["skin"] as string:null;
        Dispatcher.BeginInvoke(new Action(()=>{
            if(closed)return;
            if(libraryView!=null){libraryView.SelectItem(selected,style);return;}
            libraryView=new MemoryWindow(core.Environment,library,selected,style);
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
                value=await Task.Run(()=>Ocr.Read(image));
                if(String.IsNullOrWhiteSpace(value))error="没有识别到文字，请框选更清晰的区域";
                if(value.Length>Translator.Limit)error="文字较多，请编辑至 "+Translator.Limit+" 字内再翻译";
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
