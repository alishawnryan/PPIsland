using System;
using System.Drawing;
using System.Windows.Forms;
using System.IO;
// Manual integration fixture. Drag the two bundled notice files from this
// window onto the topmost preview, without touching any user documents.
static class DropSource{
    [STAThread]static void Main(){
        Application.EnableVisualStyles();
        var screen=Screen.PrimaryScreen.Bounds;
        int top=Math.Max(0,Math.Min(300,screen.Height-530));
        var form=new Form{Text="PP Island · 拖放验证",FormBorderStyle=FormBorderStyle.FixedDialog,
            ClientSize=new Size(646,432),StartPosition=FormStartPosition.Manual,BackColor=Color.FromArgb(49,51,69)};
        form.Location=new Point((screen.Width-form.Width)/2,Math.Max(0,top-38));
        var label=new Label{Text="拖动两份测试文件到上方的灵动岛",Dock=DockStyle.Bottom,Height=86,TextAlign=ContentAlignment.MiddleCenter,
            ForeColor=Color.White,BackColor=Color.SlateBlue,Font=new Font("Microsoft YaHei UI",13)};
        var dir=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"..","out"));
        label.MouseDown+=(s,e)=>{
            if(e.Button!=MouseButtons.Left)return;
            var data=new DataObject();
            data.SetData(DataFormats.FileDrop,new[]{Path.Combine(dir,"LICENSE.txt"),Path.Combine(dir,"NOTICE.txt")});
            var effect=label.DoDragDrop(data,DragDropEffects.Copy|DragDropEffects.Move|DragDropEffects.Link);
            label.Text="Windows 拖放返回  "+effect.ToString();
        };
        form.Controls.Add(label);
        var timer=new Timer{Interval=95000};timer.Tick+=(s,e)=>form.Close();timer.Start();Application.Run(form);
    }
}
