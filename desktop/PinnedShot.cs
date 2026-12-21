using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

internal sealed class PinnedShot:Form {
    readonly Bitmap image;
    readonly ToolTip tip=new ToolTip();
    bool moving,hovering;
    Point offset;
    double zoom;
    public PinnedShot(Bitmap source,Point origin){
        AutoScaleMode=AutoScaleMode.None;
        FormBorderStyle=FormBorderStyle.None;StartPosition=FormStartPosition.Manual;
        ShowInTaskbar=false;TopMost=true;KeyPreview=true;DoubleBuffered=true;
        var screen=Screen.FromPoint(origin).WorkingArea;
        var ratio=Math.Min(1,Math.Min(screen.Width*1.0/source.Width,screen.Height*1.0/source.Height));
        image=new Bitmap(source,new Size(Math.Max(1,(int)(source.Width*ratio)),Math.Max(1,(int)(source.Height*ratio))));
        zoom=Math.Min(1,Math.Min(screen.Width*.66/image.Width,screen.Height*.66/image.Height));
        Location=origin;ResizeTo(screen,origin);
        tip.SetToolTip(this,"拖动移动 · 滚轮缩放 · 右键或 Esc 关闭");
        Cursor=Cursors.SizeAll;
    }
    Rectangle ExitBox {get{return new Rectangle(ClientSize.Width-28,4,24,24);}}
    void ResizeTo(Rectangle work,Point pos){
        zoom=Math.Max(Math.Min(.1,40.0/Math.Max(image.Width,image.Height)),
            Math.Min(zoom,Math.Min(5,Math.Min(work.Width*.95/image.Width,work.Height*.95/image.Height))));
        int w=Math.Max(20,(int)(image.Width*zoom)),h=Math.Max(20,(int)(image.Height*zoom));
        Bounds=new Rectangle(Math.Max(work.Left,Math.Min(work.Right-w,pos.X)),Math.Max(work.Top,Math.Min(work.Bottom-h,pos.Y)),w,h);
        Invalidate();
    }
    protected override void OnMouseDown(MouseEventArgs e){
        if(e.Button==MouseButtons.Right||e.Button==MouseButtons.Left&&hovering&&ExitBox.Contains(e.Location)){Close();return;}
        if(e.Button!=MouseButtons.Left)return;
        moving=true;offset=e.Location;Capture=true;
    }
    protected override void OnMouseMove(MouseEventArgs e){
        if(moving)Location=Point.Subtract(Cursor.Position,new Size(offset));
        else Cursor=ExitBox.Contains(e.Location)?Cursors.Hand:Cursors.SizeAll;
    }
    protected override void OnMouseUp(MouseEventArgs e){moving=false;Capture=false;}
    protected override void OnMouseEnter(EventArgs e){hovering=true;Invalidate();}
    protected override void OnMouseLeave(EventArgs e){hovering=false;Invalidate();}
    protected override void OnMouseWheel(MouseEventArgs e){
        double factor=e.Delta>0?1.12:1/1.12;
        zoom*=factor;
        ResizeTo(Screen.FromPoint(Cursor.Position).WorkingArea,new Point(Left+(int)(e.X*(1-factor)),Top+(int)(e.Y*(1-factor))));
    }
    protected override void OnKeyDown(KeyEventArgs e){if(e.KeyCode==Keys.Escape)Close();else base.OnKeyDown(e);}
    protected override void OnPaint(PaintEventArgs e){
        var g=e.Graphics;g.InterpolationMode=InterpolationMode.HighQualityBilinear;
        g.DrawImage(image,ClientRectangle);
        if(hovering){
            g.SmoothingMode=SmoothingMode.AntiAlias;
            var b=ExitBox;
            using(var bg=new SolidBrush(Color.FromArgb(190,16,20,30)))g.FillEllipse(bg,b);
            using(var p=new Pen(Color.White,1.6f)){
                g.DrawLine(p,b.X+8,b.Y+8,b.X+16,b.Y+16);
                g.DrawLine(p,b.X+16,b.Y+8,b.X+8,b.Y+16);
            }
        }
    }
    protected override void Dispose(bool disposing){
        if(disposing){tip.Dispose();if(image!=null)image.Dispose();}
        base.Dispose(disposing);
    }
}
