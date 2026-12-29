using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Windows.Forms;

// Physical coordinates throughout, including displays to the left of the primary.
internal sealed partial class SnipWindow : Form {
    readonly Bitmap frame;
    readonly Rectangle desktop;
    readonly Font caption;
    Point origin, pointer;
    bool selecting;
    internal Rectangle Selection {get;private set;}

    internal delegate Control TranslationPanel(Func<Bitmap> render,Action close);
    internal TranslationPanel CreateTranslation;
    Control translation;

    internal static Bitmap SelectArea(out bool pin,out Point position,out bool remember,TranslationPanel createTranslation,bool allowMemory){
        remember=false;
        pin=false;position=Point.Empty;
        var bounds=SystemInformation.VirtualScreen;
        if(bounds.Width<1||bounds.Height<1||(long)bounds.Width*bounds.Height>100000000)
            throw new InvalidOperationException("当前屏幕尺寸不支持截图");
        using(var image=new Bitmap(bounds.Width,bounds.Height,PixelFormat.Format32bppRgb)){
            using(var g=Graphics.FromImage(image))
                g.CopyFromScreen(bounds.Location,Point.Empty,bounds.Size,CopyPixelOperation.SourceCopy);
            using(var form=new SnipWindow(image,bounds)){
                form.CreateTranslation=createTranslation;
                form.SetTools(createTranslation!=null,allowMemory);
                if(form.ShowDialog()!=DialogResult.OK)return null;
                pin=form.PinRequested;remember=form.RememberRequested;
                position=Point.Add(bounds.Location,new Size(form.Selection.Location));
                return form.RenderCrop();
            }
        }
    }
    internal SnipWindow(Bitmap image,Rectangle bounds){
        frame=image;desktop=bounds;
        AutoScaleMode=AutoScaleMode.None;
        FormBorderStyle=FormBorderStyle.None;StartPosition=FormStartPosition.Manual;
        ShowInTaskbar=false;TopMost=true;KeyPreview=true;
        Bounds=bounds;Cursor=Cursors.Cross;
        DoubleBuffered=true;SetStyle(ControlStyles.Opaque,true);
        pointer=Point.Subtract(Cursor.Position,new Size(bounds.Location));
        caption=new Font("Microsoft YaHei UI",10,FontStyle.Regular);
    }
    protected override void OnShown(EventArgs e){
        base.OnShown(e);Bounds=desktop;Activate();
    }
    protected override void OnDeactivate(EventArgs e){
        base.OnDeactivate(e);if(!saving&&translation==null&&Visible&&DialogResult==DialogResult.None)DialogResult=DialogResult.Cancel;
    }
    protected override void OnKeyDown(KeyEventArgs e){
        if(KeyAction(e.KeyData)){e.Handled=true;e.SuppressKeyPress=true;}
        else base.OnKeyDown(e);
    }
    internal static Rectangle SelectionBounds(Point a,Point b,Size size){
        return Rectangle.Intersect(new Rectangle(Point.Empty,size),
            Rectangle.FromLTRB(Math.Min(a.X,b.X),Math.Min(a.Y,b.Y),Math.Max(a.X,b.X),Math.Max(a.Y,b.Y)));
    }
    protected override void OnMouseDown(MouseEventArgs e){
        if(translation!=null){if(e.Button==MouseButtons.Right)CloseTranslation();return;}
        if(e.Button==MouseButtons.Right){DialogResult=DialogResult.Cancel;return;}
        if(e.Button!=MouseButtons.Left)return;
        if(editing){EditorDown(e.Location);return;}
        selecting=true;Capture=true;origin=pointer=e.Location;Selection=Rectangle.Empty;Invalidate();
    }
    void InvalidatePointer(){
        // Restrict repaints to the moving label and selected area on wide desktops.
        Invalidate(new Rectangle(pointer.X-400,pointer.Y-100,800,200));
        if(Selection.Width>0&&Selection.Height>0)Invalidate(Rectangle.Inflate(Selection,3,3));
    }
    protected override void OnMouseMove(MouseEventArgs e){
        if(translation!=null)return;
        if(editing){EditorMove(e.Location);return;}
        InvalidatePointer();pointer=e.Location;
        if(selecting)Selection=SelectionBounds(origin,pointer,frame.Size);
        InvalidatePointer();
    }
    protected override void OnMouseUp(MouseEventArgs e){
        if(translation!=null)return;
        if(editing){if(e.Button==MouseButtons.Left)EditorUp(e.Location);return;}
        if(!selecting||e.Button!=MouseButtons.Left)return;
        pointer=e.Location;selecting=false;Capture=false;
        Selection=SelectionBounds(origin,e.Location,frame.Size);
        if(Selection.Width>=2&&Selection.Height>=2)BeginEdit();
        else{Selection=Rectangle.Empty;Invalidate();}
    }
    // Keep the screenshot modal alive. A child panel cannot be dismissed by the
    // island's hover logic and closing it restores the same editable selection.
    void OpenTranslation(){
        if(translation!=null||CreateTranslation==null)return;
        translation=CreateTranslation(RenderCrop,CloseTranslation);
        if(translation==null){
            saving=true;
            try{MessageBox.Show(this,"请在「设置 → 插件 → 插件广场」更新翻译插件后重试。","PP 灵动岛 · 截图翻译");}
            finally{saving=false;}
            return;
        }
        var screen=Screen.FromRectangle(RectangleToScreen(Selection)).Bounds;
        screen.Offset(-desktop.Left,-desktop.Top);
        screen=Rectangle.Intersect(screen,ClientRectangle);
        if(screen.Width<100||screen.Height<80)screen=ClientRectangle;
        screen.Inflate(-8,-8);
        int w=Math.Min(translation.Width,screen.Width),h=Math.Min(translation.Height,screen.Height);
        int x=Selection.Left+(Selection.Width-w)/2,y=Selection.Bottom+12;
        if(y+h>screen.Bottom){
            if(Selection.Top-12-h>=screen.Top)y=Selection.Top-12-h;
            else{
                y=Selection.Top+(Selection.Height-h)/2;
                x=Selection.Right+12+w<=screen.Right?Selection.Right+12:Selection.Left-12-w;
            }
        }
        translation.Bounds=new Rectangle(Math.Max(screen.Left,Math.Min(x,screen.Right-w)),
            Math.Max(screen.Top,Math.Min(y,screen.Bottom-h)),w,h);
        hover=-1;Cursor=Cursors.Default;
        Controls.Add(translation);translation.BringToFront();Invalidate();
    }
    void CloseTranslation(){
        if(translation==null)return;
        var panel=translation;translation=null;
        Controls.Remove(panel);panel.Dispose();Focus();Cursor=Cursors.Cross;Invalidate();
    }
    protected override void OnPaint(PaintEventArgs e){
        var g=e.Graphics;
        g.DrawImageUnscaled(frame,0,0);
        var box=Selection;
        var state=g.Save();
        if(box.Width>0&&box.Height>0)g.ExcludeClip(box);
        using(var dim=new SolidBrush(Color.FromArgb(98,5,8,17)))g.FillRectangle(dim,ClientRectangle);
        g.Restore(state);
        if(box.Width>0&&box.Height>0){
            using(var pen=new Pen(Color.FromArgb(141,207,255),2))g.DrawRectangle(pen,box);
        }
        if(editing){PaintEditor(g);return;}
        var label=selecting?box.Width+" × "+box.Height:"拖动框选截图    ·    Esc 或右键取消";
        var size=TextRenderer.MeasureText(label,caption);
        var screen=Screen.FromPoint(Point.Add(pointer,new Size(desktop.Location))).Bounds;
        screen.Offset(-desktop.Left,-desktop.Top);
        int w=size.Width+22,h=size.Height+14;
        int x=Math.Max(screen.Left+4,Math.Min(screen.Right-w-4,pointer.X+16));
        int y=pointer.Y+h+26<screen.Bottom?pointer.Y+18:pointer.Y-h-18;
        using(var path=new GraphicsPath())
        using(var color=new SolidBrush(Color.FromArgb(239,22,25,37))){
            path.AddArc(x,y,16,16,180,90);path.AddArc(x+w-16,y,16,16,270,90);
            path.AddArc(x+w-16,y+h-16,16,16,0,90);path.AddArc(x,y+h-16,16,16,90,90);path.CloseFigure();
            g.SmoothingMode=SmoothingMode.AntiAlias;g.FillPath(color,path);
        }
        TextRenderer.DrawText(g,label,caption,new Point(x+11,y+7),Color.White);
    }
    protected override void Dispose(bool disposing){
        if(disposing&&lettering!=null)lettering.Dispose();
        if(disposing&&caption!=null)caption.Dispose();
        base.Dispose(disposing);
    }
}
