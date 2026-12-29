using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Input;
using Forms=System.Windows.Forms;

internal sealed partial class Island {
    [DllImport("dwmapi.dll")]static extern int DwmFlush();
    bool pictureBusy;

    async void PictureAction(string action,string id){
        if(closed||pictureBusy||(dropTarget!=null&&dropTarget.Active)||(action!="screenshot"&&transfer==null)||!plugins.HasCapture){
            if(!closed&&!pictureBusy)Send(new{type="pictureDone",action});
            return;
        }
        pictureBusy=true;
        try{
            if(action=="screenshot"){
                await CaptureArea();return;
            }
            ShareItem item=transfer.Picture(id);
            if(!LocalPictures.Supported(item))return;
            if(action=="viewPicture")LocalPictures.Preview(item);
            if(action=="dragPicture"&&(Forms.Control.MouseButtons&Forms.MouseButtons.Left)!=0){
                var data=transfer.Pictures.DragData(item);
                dropTarget.Exporting=true;
                if(surface!=null)surface.ReleaseForDrag();
                else Mouse.Capture(null);
                DragDrop.DoDragDrop(this,data,DragDropEffects.Copy);
            }
        }catch(Exception error){
            Log("picture",error);
            string note=action=="screenshot"?"无法截取当前屏幕，请重试":"无法读取图片，请确认文件仍然可用";
            PictureNote(note);
        }finally{
            pictureBusy=false;
            if(dropTarget!=null)dropTarget.Exporting=false;
            if(!closed){
                if(action=="dragPicture"&&surface!=null)surface.EndVisit();
                Send(new{type="pictureDone",action});
            }
        }
    }
    void PictureNote(string note){
        Send(new{type="tip",text=note});
        if(tray!=null&&(hidden||!IsActive)){
            lastMailAccount=null;
            tray.ShowBalloonTip(3500,"PP 灵动岛 · 截图",note,Forms.ToolTipIcon.Info);
        }
    }
    void QueueTranslation(Bitmap capture){
        Dispatcher.BeginInvoke(new Action(()=>TranslateCapture(capture)));
    }
    async Task CaptureArea(){
        bool restore=IsVisible;
        Bitmap crop=null;
        bool pin=false,translate=false,remember=false;System.Drawing.Point position;
        try{
            if(restore)Hide();
            // Let the compositor present a frame without our window or settings.
            await Task.Delay(45);
            if(closed)return;
            DwmFlush();
            crop=SnipWindow.SelectArea(out pin,out position,out translate,out remember,plugins.Has("translate"),plugins.Has("memory"));
        }finally{
            if(!closed&&restore&&!hidden)Show();
        }
        if(crop==null)return;
        using(crop){
            if(translate&&!closed){
                var capture=(Bitmap)crop.Clone();
                QueueTranslation(capture);
                return;
            }
            if(pin&&!closed){
                try{new PinnedShot(crop,position).Show();}
                catch(Exception ex){Log("pin",ex);PictureNote("无法置顶，截图仍会保存到互传");}
            }
            bool copied=false;
            try{LocalPictures.Copy(crop);copied=true;}
            catch(Exception e){Log("clipboard",e);}
            if(transfer==null){
                if(remember&&library!=null&&library.Enabled){
                    library.Remember(new[]{LocalPictures.InputImage(crop)});PictureNote("已提交到本机记忆");
                }else if(remember)PictureNote("记忆已暂停，截图仅复制到剪贴板");
                else if(!copied)PictureNote("剪贴板被占用，请重试");
                return;
            }
            try{
                var store=(LocalPictures)transfer.Pictures;
                var shot=await Task.Run(()=>store.Save(crop));
                if(closed)return;
                transfer.Captured(shot);
                if(remember){
                    if(library!=null&&library.Enabled)library.Remember(new[]{shot});
                    else PictureNote("记忆未启用，截图已保存到互传");
                }
                if(!copied)PictureNote("截图已存入互传，但剪贴板被占用");
            }catch(Exception e){
                Log("save capture",e);
                PictureNote(copied?"已复制截图，无法保存到互传，请检查磁盘空间":"截图未保存，请检查磁盘和剪贴板");
            }
        }
    }
}
