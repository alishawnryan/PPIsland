using System.Drawing;
using System.Windows.Forms;
internal sealed class TrayRenderer:ToolStripProfessionalRenderer {
    static readonly Color panel=Color.FromArgb(29,29,39),line=Color.FromArgb(59,58,78);
    public static ContextMenuStrip NewMenu(){
        return new ContextMenuStrip{
            Renderer=new TrayRenderer(),ShowImageMargin=false,ShowCheckMargin=true,
            ForeColor=Color.FromArgb(241,241,249),BackColor=panel,
            Font=new Font("Microsoft YaHei UI",9.5f),Padding=new Padding(6)
        };
    }
    protected override void OnRenderToolStripBackground(ToolStripRenderEventArgs e){e.Graphics.Clear(panel);}
    protected override void OnRenderImageMargin(ToolStripRenderEventArgs e){}
    protected override void OnRenderToolStripBorder(ToolStripRenderEventArgs e){
        using(var p=new Pen(line))e.Graphics.DrawRectangle(p,0,0,e.ToolStrip.Width-1,e.ToolStrip.Height-1);
    }
    protected override void OnRenderMenuItemBackground(ToolStripItemRenderEventArgs e){
        if(!e.Item.Selected)return;
        using(var b=new SolidBrush(Color.FromArgb(58,55,81)))
        using(var path=new System.Drawing.Drawing2D.GraphicsPath()){
            int w=e.Item.Width,h=e.Item.Height;
            path.AddArc(1,1,12,12,180,90);path.AddArc(w-13,1,12,12,270,90);
            path.AddArc(w-13,h-13,12,12,0,90);path.AddArc(1,h-13,12,12,90,90);path.CloseFigure();
            e.Graphics.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            e.Graphics.FillPath(b,path);
        }
    }
    protected override void OnRenderItemText(ToolStripItemTextRenderEventArgs e){
        e.TextColor=e.Item.Selected?Color.White:Color.FromArgb(228,227,241);base.OnRenderItemText(e);
    }
    protected override void OnRenderItemCheck(ToolStripItemImageRenderEventArgs e){
        using(var b=new SolidBrush(Color.FromArgb(188,176,255))){
            e.Graphics.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            e.Graphics.FillEllipse(b,10,e.Item.Height/2-3,6,6);
        }
    }
    protected override void OnRenderSeparator(ToolStripSeparatorRenderEventArgs e){
        using(var p=new Pen(line))e.Graphics.DrawLine(p,8,3,e.Item.Width-8,3);
    }
}
