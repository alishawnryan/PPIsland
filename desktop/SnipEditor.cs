using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.IO;
using System.Windows.Forms;

internal sealed partial class SnipWindow {
    enum Tool { Select,Pen,Box,Arrow,Text,Color,Undo,Pin,Save,Memory,Translate,Cancel,Done }
    static readonly string[] labels={"重选","画笔","矩形","箭头","文字","颜色","撤销","置顶","另存","记忆","翻译","取消","完成"};
    static readonly Color[] colors={Color.FromArgb(255,83,90),Color.Gold,Color.SpringGreen,Color.DeepSkyBlue,Color.White,Color.Black};
    sealed class Mark {
        public Tool Tool;
        public Color Ink;
        public Point Start,End;
        public List<Point> Points;
        public string Text;
    }
    readonly List<Mark> marks=new List<Mark>();
    Tool brush=Tool.Pen;
    Mark current;
    bool editing,saving;
    int tint,hover=-1;
    Rectangle bar;
    TextBox typing;
    Font lettering;
    Point insertion;
    List<Tool> tools=new List<Tool>((Tool[])Enum.GetValues(typeof(Tool)));
    void SetTools(bool allowTranslate,bool allowMemory){
        if(!allowTranslate)tools.Remove(Tool.Translate);
        if(!allowMemory)tools.Remove(Tool.Memory);
    }
    internal static int ToolCount {get{return labels.Length;}}
    internal bool RememberRequested {get;private set;}
    internal bool PinRequested {get;private set;}
    internal Rectangle Toolbar {get{return bar;}}
    int ToolAt(Point p){
        if(!bar.Contains(p))return -1;
        return Math.Min(tools.Count-1,(p.X-bar.Left)*tools.Count/bar.Width);
    }
    void BeginEdit(){
        editing=true;
        var bounds=Screen.FromPoint(Point.Add(pointer,new Size(desktop.Location))).Bounds;
        bounds.Offset(-desktop.Left,-desktop.Top);
        bounds=Rectangle.Intersect(bounds,ClientRectangle);
        if(bounds.Width<100||bounds.Height<80)bounds=ClientRectangle;
        int width=Math.Min(bounds.Width-12,tools.Count*Math.Max(48,caption.Height*3));
        int height=Math.Max(39,caption.Height+21);
        int left=Math.Max(bounds.Left+6,Math.Min(bounds.Right-width-6,Selection.Right-width));
        int top=Selection.Bottom+9;
        if(top+height>bounds.Bottom-6)top=Selection.Top-height-9;
        if(top<bounds.Top+6)top=bounds.Bottom-height-12;
        bar=new Rectangle(left,top,width,height);
        Invalidate();
    }
    void TypeAt(Point p){
        if(lettering==null)lettering=new Font("Microsoft YaHei UI",16,FontStyle.Bold);
        insertion=new Point(
            Math.Max(Selection.Left,Math.Min(Selection.Right-28,p.X)),
            Math.Max(Selection.Top,Math.Min(Selection.Bottom-lettering.Height-3,p.Y)));
        typing=new TextBox{BorderStyle=BorderStyle.None,Font=lettering,MaxLength=300,Location=insertion,
            BackColor=colors[tint]==Color.Black?Color.White:Color.FromArgb(28,31,42),ForeColor=colors[tint],
            Width=Math.Max(24,Math.Min(620,Selection.Right-insertion.X))};
        Controls.Add(typing);typing.Focus();
    }
    void EndText(bool accept){
        if(typing==null)return;
        var text=typing.Text;
        Controls.Remove(typing);typing.Dispose();typing=null;
        if(accept&&!String.IsNullOrWhiteSpace(text))
            marks.Add(new Mark{Tool=Tool.Text,Ink=colors[tint],Start=insertion,Text=text});
        Focus();Invalidate();
    }
    Point Limit(Point p){
        return new Point(Math.Max(Selection.Left,Math.Min(Selection.Right-1,p.X)),
                         Math.Max(Selection.Top,Math.Min(Selection.Bottom-1,p.Y)));
    }
    void EditorDown(Point p){
        EndText(true);
        int id=ToolAt(p);
        if(id>=0){ExecuteTool(tools[id]);return;}
        if(!Selection.Contains(p))return;
        if(brush==Tool.Text){TypeAt(p);return;}
        current=new Mark{Tool=brush,Ink=colors[tint],Start=p,End=p};
        if(brush==Tool.Pen)current.Points=new List<Point>{p};
        Capture=true;
    }
    void EditorMove(Point p){
        if(current!=null){
            var point=Limit(p);
            if(current.End==point)return;
            current.End=point;
            if(current.Points!=null)current.Points.Add(point);
            Invalidate(Selection);return;
        }
        int id=ToolAt(p);
        if(id!=hover){hover=id;Invalidate(bar);}
        Cursor=id>=0?Cursors.Hand:brush==Tool.Text&&Selection.Contains(p)?Cursors.IBeam:Cursors.Cross;
    }
    void EditorUp(Point p){
        if(current==null)return;
        EditorMove(p);Capture=false;
        if(current.Start!=current.End||current.Tool==Tool.Pen)marks.Add(current);
        current=null;Invalidate(Selection);Invalidate(bar);
    }
    void ExecuteTool(Tool tool){
        if(current!=null||saving)return;
        if(tool==Tool.Cancel){DialogResult=DialogResult.Cancel;return;}
        EndText(true);
        switch(tool){
            case Tool.Select:
                marks.Clear();editing=false;Selection=Rectangle.Empty;hover=-1;Cursor=Cursors.Cross;break;
            case Tool.Pen:case Tool.Box:case Tool.Arrow:case Tool.Text:brush=tool;break;
            case Tool.Color:tint=(tint+1)%colors.Length;break;
            case Tool.Undo:if(marks.Count>0)marks.RemoveAt(marks.Count-1);break;
            case Tool.Pin:PinRequested=true;DialogResult=DialogResult.OK;break;
            case Tool.Save:
                saving=true;
                try{
                    using(var dialog=new SaveFileDialog{Title="另存截图",Filter="PNG 图片|*.png",AddExtension=true,DefaultExt="png",
                        FileName="截图-"+DateTime.Now.ToString("yyyyMMdd-HHmmss")+".png",RestoreDirectory=true,OverwritePrompt=true}){
                        if(dialog.ShowDialog(this)==DialogResult.OK){
                            using(var result=RenderCrop())
                            using(var output=dialog.OpenFile())result.Save(output,ImageFormat.Png);
                            DialogResult=DialogResult.OK;
                        }
                    }
                }catch{MessageBox.Show(this,"图片保存失败，请检查目录权限和剩余空间。","PP 灵动岛");}
                finally{saving=false;}
                break;
            case Tool.Memory:RememberRequested=true;DialogResult=DialogResult.OK;break;
            case Tool.Translate:OpenTranslation();break;
            case Tool.Done:DialogResult=DialogResult.OK;break;
        }
        Invalidate();
    }
    bool KeyAction(Keys key){
        if(saving)return false;
        if(translation!=null){
            if(key==Keys.Escape){CloseTranslation();return true;}
            return false;
        }
        if(typing!=null){
            if(key==Keys.Escape||key==Keys.Enter){EndText(key==Keys.Enter);return true;}
            return false;
        }
        if(key==Keys.Escape){DialogResult=DialogResult.Cancel;return true;}
        if(!editing)return false;
        if(key==Keys.Enter||key==(Keys.Control|Keys.C))ExecuteTool(Tool.Done);
        else if(key==(Keys.Control|Keys.Z))ExecuteTool(Tool.Undo);
        else if(key==(Keys.Control|Keys.S))ExecuteTool(Tool.Save);
        else return false;
        return true;
    }
    protected override bool ProcessCmdKey(ref Message m,Keys keys){
        return KeyAction(keys)||base.ProcessCmdKey(ref m,keys);
    }
    internal Bitmap RenderCrop(){
        var image=frame.Clone(Selection,PixelFormat.Format24bppRgb);
        using(var g=Graphics.FromImage(image)){
            g.TranslateTransform(-Selection.Left,-Selection.Top);
            PaintMarks(g);
        }
        return image;
    }
    void PaintMark(Graphics g,Mark m){
        using(var pen=new Pen(m.Ink,3.5f)){
            pen.LineJoin=LineJoin.Round;pen.StartCap=LineCap.Round;pen.EndCap=LineCap.Round;
            switch(m.Tool){
                case Tool.Pen:
                    if(m.Points.Count>1)g.DrawLines(pen,m.Points.ToArray());
                    else using(var dot=new SolidBrush(m.Ink))g.FillEllipse(dot,m.Start.X-2,m.Start.Y-2,4,4);
                    break;
                case Tool.Box:
                    var rect=SelectionBounds(m.Start,m.End,frame.Size);
                    if(rect.Width>0&&rect.Height>0)g.DrawRectangle(pen,rect);
                    break;
                case Tool.Arrow:
                    if(m.Start==m.End)break;
                    using(var head=new AdjustableArrowCap(4,5,true)){
                        pen.CustomEndCap=head;g.DrawLine(pen,m.Start,m.End);
                    }
                    break;
                case Tool.Text:
                    using(var ink=new SolidBrush(m.Ink))g.DrawString(m.Text,lettering,ink,m.Start,StringFormat.GenericTypographic);
                    break;
            }
        }
    }
    void PaintMarks(Graphics g){
        g.SmoothingMode=SmoothingMode.AntiAlias;
        g.TextRenderingHint=TextRenderingHint.AntiAliasGridFit;
        foreach(var mark in marks)PaintMark(g,mark);
        if(current!=null)PaintMark(g,current);
    }
    static GraphicsPath Round(Rectangle rect,int radius){
        var path=new GraphicsPath();int d=2*radius;
        path.AddArc(rect.Left,rect.Top,d,d,180,90);path.AddArc(rect.Right-d,rect.Top,d,d,270,90);
        path.AddArc(rect.Right-d,rect.Bottom-d,d,d,0,90);path.AddArc(rect.Left,rect.Bottom-d,d,d,90,90);
        path.CloseFigure();return path;
    }
    void PaintEditor(Graphics g){
        var before=g.Save();g.SetClip(Selection,CombineMode.Intersect);PaintMarks(g);g.Restore(before);
        if(translation!=null)return;
        g.SmoothingMode=SmoothingMode.AntiAlias;
        using(var path=Round(bar,13))
        using(var ink=new SolidBrush(Color.FromArgb(251,20,23,31)))
        using(var border=new Pen(Color.FromArgb(85,181,204,255))){
            g.FillPath(ink,path);g.DrawPath(border,path);
        }
        for(int i=0;i<tools.Count;i++){
            var tool=tools[i];
            var r=new Rectangle(bar.X+i*bar.Width/tools.Count+2,bar.Y+4,bar.Width/tools.Count-4,bar.Height-8);
            bool primary=tool==Tool.Done,selected=tool==brush;
            if(primary||selected||i==hover){
                using(var path=Round(r,9))
                using(var b=new SolidBrush(primary?Color.FromArgb(170,210,255):selected?Color.FromArgb(55,78,113):Color.FromArgb(51,53,65)))
                    g.FillPath(b,path);
            }
            if(tool==Tool.Color){
                using(var b=new SolidBrush(colors[tint]))g.FillEllipse(b,r.X+r.Width/2-8,r.Y+r.Height/2-8,16,16);
                g.DrawEllipse(Pens.LightGray,r.X+r.Width/2-8,r.Y+r.Height/2-8,16,16);continue;
            }
            var color=primary?Color.FromArgb(14,28,49):tool==Tool.Undo&&marks.Count==0?Color.DimGray:Color.White;
            TextRenderer.DrawText(g,labels[(int)tool],caption,r,color,TextFormatFlags.NoPadding|TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter);
        }
    }
}
