using System;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Forms=System.Windows.Forms;

internal sealed class LocalPictures {
    public static ShareItem InputImage(System.Drawing.Image image){
        if(image==null||image.Width*(long)image.Height>30000000)throw new IOException();
        using(var stream=new MemoryStream()){
            image.Save(stream,ImageFormat.Png);
            return ShareItem.Memory("图片-"+DateTime.Now.ToString("HHmmss")+".png",stream.ToArray());
        }
    }
    const int VisibleCount=12;
    readonly Action<object> send;
    readonly string folder,cache;
    readonly List<ShareItem> recent=new List<ShareItem>();
    readonly HashSet<string> requested=new HashSet<string>();
    readonly SemaphoreSlim decoder=new SemaphoreSlim(1);
    static readonly Regex captureName=new Regex(@"^PP-[0-9]{8}-[0-9]{6}-[0-9]{3}-[a-f0-9]{12}\.png$");
    public LocalPictures(string storage,Action<object> post){
        folder=Path.Combine(storage,"Screenshots");
        cache=Path.Combine(storage,"DragCache");
        send=post;
    }
    static bool SafeFile(string path){
        return (File.GetAttributes(path)&(FileAttributes.Directory|FileAttributes.ReparsePoint))==0;
    }
    public void Initialize(IList<ShareItem> staged){
        requested.Clear();
        try{
            if(Directory.Exists(cache))
                foreach(var file in Directory.EnumerateFiles(cache,"*.png")){
                    if(Regex.IsMatch(Path.GetFileName(file),@"^[a-f0-9]{32}\.png$")&&SafeFile(file)
                        &&File.GetLastWriteTimeUtc(file)<DateTime.UtcNow.AddDays(-1))File.Delete(file);
                }
        }catch{}
        Refresh(staged);
    }
    public ShareItem Save(Bitmap crop){
        Directory.CreateDirectory(folder);
        string name="PP-"+DateTime.Now.ToString("yyyyMMdd-HHmmss-fff",System.Globalization.CultureInfo.InvariantCulture)
            +"-"+ShareItem.RandomId().Substring(0,12)+".png";
        string path=Path.Combine(folder,name);
        using(var stream=new FileStream(path+".part",FileMode.CreateNew,FileAccess.Write,FileShare.None)){
            try{crop.Save(stream,ImageFormat.Png);}
            catch{stream.Close();File.Delete(path+".part");throw;}
        }
        File.Move(path+".part",path);
        return ShareItem.Disk(path);
    }
    public static void Copy(Bitmap image){
        var data=new Forms.DataObject();
        data.SetImage(image);
        Forms.Clipboard.SetDataObject(data,true,8,20);
    }
    public ShareItem Find(string id){
        return recent.FirstOrDefault(item=>item.Id==id);
    }
    public void Refresh(IList<ShareItem> staged,ShareItem newest=null){
        var old=recent.ToArray();recent.Clear();
        try{
            if(newest!=null)recent.Add(newest);
            if(Directory.Exists(folder)){
                foreach(var file in Directory.EnumerateFiles(folder,"PP-*.png")
                        .Where(p=>captureName.IsMatch(Path.GetFileName(p)))
                        .OrderByDescending(p=>p,StringComparer.Ordinal)){
                    if(recent.Count>=VisibleCount)break;
                    if(newest!=null&&file==newest.FilePath)continue;
                    try{
                        if(!SafeFile(file))continue;
                        var item=staged.Concat(old).FirstOrDefault(x=>x.FilePath==file)??ShareItem.Disk(file);
                        recent.Add(item);
                    }catch{}
                }
            }
        }catch{send(new{type="tip",text="无法读取本地截图文件夹"});}
        send(new{type="screenshots",items=recent.Select(x=>x.Meta()).ToArray(),added=newest!=null});
        Thumbnails(staged);
    }
    public void OpenFolder(){
        Directory.CreateDirectory(folder);
        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(folder){UseShellExecute=true});
    }
    public void Delete(ShareItem item,IList<ShareItem> staged){
        // Only the app's own captures can be deleted, never an imported file.
        if(item==null||!recent.Contains(item)||staged.Any(x=>x.FilePath==item.FilePath))return;
        if(File.Exists(item.FilePath)&&SafeFile(item.FilePath)){
            using(item.Open()){}
            File.Delete(item.FilePath);
        }
        Refresh(staged);
    }
    public static bool Supported(ShareItem item){
        return item!=null&&!item.IsText&&item.Size>0&&item.Size<=128L*1024*1024
            &&Regex.IsMatch(item.Name,@"\.(png|jpe?g|bmp|gif)$",RegexOptions.IgnoreCase);
    }
    static Image Read(Stream stream){
        Image image=Image.FromStream(stream,false,false);
        if((long)image.Width*image.Height>100000000){
            image.Dispose();throw new IOException("图片尺寸过大");
        }
        return image;
    }
    internal static string Thumbnail(ShareItem item){
        // The UI can delete a capture while its thumbnail is still being decoded.
        using(var stream=item.Open(FileShare.Read|FileShare.Delete))
        using(var source=Read(stream)){
            var scale=Math.Min(1,Math.Min(288.0/source.Width,180.0/source.Height));
            using(var image=new Bitmap(Math.Max(1,(int)(source.Width*scale)),Math.Max(1,(int)(source.Height*scale))))
            using(var result=new MemoryStream()){
                using(var g=Graphics.FromImage(image)){
                    g.InterpolationMode=InterpolationMode.HighQualityBilinear;
                    g.DrawImage(source,new Rectangle(Point.Empty,image.Size));
                }
                image.Save(result,ImageFormat.Png);
                return "data:image/png;base64,"+Convert.ToBase64String(result.ToArray());
            }
        }
    }
    bool visible,previewOnly;
    public void SetVisible(bool active,IList<ShareItem> staged,bool preview=false){
        visible=active;previewOnly=preview;
        if(active)Thumbnails(staged);else requested.Clear();
    }
    public void Thumbnails(IList<ShareItem> staged){
        if(!visible)return;
        var current=previewOnly?recent.Take(1).ToArray():recent.Concat(staged).Where(Supported).Distinct().ToArray();
        requested.RemoveWhere(id=>!current.Any(x=>x.Id==id));
        foreach(var item in current)if(requested.Add(item.Id))Load(item);
    }
    async void Load(ShareItem item){
        await decoder.WaitAsync();
        try{
            if(!requested.Contains(item.Id))return;
            string src=await Task.Run(()=>Thumbnail(item));
            if(requested.Contains(item.Id))send(new{type="picture",id=item.Id,src});
        }catch{requested.Remove(item.Id);}
        finally{decoder.Release();}
    }
    // A real CF_HDROP works with native chat boxes and HTML file drop targets.
    // A pasted bitmap has no path, so keep a copy until clients have read it.
    public System.Windows.DataObject DragData(ShareItem item){
        if(!Supported(item))throw new IOException();
        using(item.Open()){}
        string path=item.FilePath;
        if(path==null){
            Directory.CreateDirectory(cache);
            path=Path.Combine(cache,ShareItem.RandomId()+".png");
            using(var output=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.Read))
                output.Write(item.Bytes,0,item.Bytes.Length);
        }
        var data=new System.Windows.DataObject();
        data.SetFileDropList(new StringCollection{path});
        return data;
    }
    public static void Preview(ShareItem item){
        if(!Supported(item))return;
        using(var stream=item.Open())
        using(var image=Read(stream))
        using(var window=new Forms.Form()){
            var bounds=Forms.Screen.FromPoint(Forms.Cursor.Position).WorkingArea;
            window.AutoScaleMode=Forms.AutoScaleMode.None;
            window.StartPosition=Forms.FormStartPosition.Manual;
            window.FormBorderStyle=Forms.FormBorderStyle.None;window.Bounds=bounds;
            window.TopMost=true;window.ShowInTaskbar=false;window.KeyPreview=true;
            window.BackColor=Color.FromArgb(13,15,23);window.Cursor=Forms.Cursors.Hand;
            var scale=Math.Min(4,Math.Min(bounds.Width*.94/image.Width,Math.Max(1,bounds.Height-100.0)/image.Height));
            int w=Math.Max(1,(int)(image.Width*scale)),h=Math.Max(1,(int)(image.Height*scale));
            var area=new Rectangle((bounds.Width-w)/2,(bounds.Height-h)/2,w,h);
            window.Paint+=(s,e)=>{
                e.Graphics.InterpolationMode=InterpolationMode.HighQualityBicubic;
                e.Graphics.DrawImage(image,area);
                Forms.TextRenderer.DrawText(e.Graphics,image.Width+" × "+image.Height+"     ·     单击或按 Esc 收起",
                    SystemFonts.MessageBoxFont,new Rectangle(0,bounds.Height-44,bounds.Width,32),
                    Color.FromArgb(194,199,215),Forms.TextFormatFlags.HorizontalCenter|Forms.TextFormatFlags.VerticalCenter);
            };
            window.MouseClick+=(s,e)=>window.Close();
            window.KeyDown+=(s,e)=>{if(e.KeyCode==Forms.Keys.Escape)window.Close();};
            window.Deactivate+=(s,e)=>{if(window.Visible)window.DialogResult=Forms.DialogResult.Cancel;};
            window.ShowDialog();
        }
    }
}
