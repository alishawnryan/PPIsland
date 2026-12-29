using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

// This control ships only in the translation package. The screenshot host supplies
// a crop on demand and never has to send pixels or text through a WebView page.
internal sealed class SnipTranslation : UserControl {
    static readonly string[] codes={"zh-CN","zh-TW","en","ja","ko","fr","de","es","it","ru","pt","vi","th","ar","id","tr","nl","pl"};
    static readonly string[] names={"简体中文","繁體中文","英语","日语","韩语","法语","德语","西班牙语","意大利语","俄语","葡萄牙语","越南语","泰语","阿拉伯语","印尼语","土耳其语","荷兰语","波兰语"};
    static readonly Color surface=Color.FromArgb(25,27,38),tile=Color.FromArgb(38,41,55);
    static readonly Color muted=Color.FromArgb(185,193,215),accent=Color.FromArgb(186,210,255);
    readonly Translator translator;
    readonly Func<Bitmap> render;
    readonly Label title,source,notice;
    readonly TextBox original,result;
    readonly Button language,copy,action,close;
    readonly ContextMenuStrip options;
    readonly Font baseFont,bold;
    readonly System.Windows.Forms.Timer typing=new System.Windows.Forms.Timer{Interval=1000};
    CancellationTokenSource pending;
    bool assigning,recognizing,initialized,started;
    int target;
    Point dragStart;
    readonly float scale;

    int Px(int n){return (int)Math.Round(scale*n);}
    sealed class Pill:Button {
        bool over;
        public Pill(){DoubleBuffered=true;}
        protected override void OnMouseEnter(EventArgs e){base.OnMouseEnter(e);over=true;Invalidate();}
        protected override void OnMouseLeave(EventArgs e){base.OnMouseLeave(e);over=false;Invalidate();}
        protected override void OnPaint(PaintEventArgs e){
            var g=e.Graphics;g.Clear(surface);g.SmoothingMode=SmoothingMode.AntiAlias;
            Color bg=BackColor;
            if(over&&Enabled)bg=ControlPaint.Light(bg,.18f);
            if(!Enabled)bg=tile;
            using(var p=Rounded(Rectangle.Inflate(ClientRectangle,-1,-1),Math.Max(5,Height/3)))
            using(var fill=new SolidBrush(bg)){
                g.FillPath(fill,p);
                if(Focused&&ShowFocusCues)g.DrawPath(Pens.White,p);
            }
            TextRenderer.DrawText(g,Text,Font,ClientRectangle,Enabled?ForeColor:muted,
                TextFormatFlags.NoPadding|TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter);
        }
    }
    Label Caption(string text){
        var c=new Label{Text=text,ForeColor=muted,TextAlign=ContentAlignment.MiddleLeft,AutoEllipsis=true};
        Controls.Add(c);return c;
    }
    Button Clickable(string text,string name,Action fn){
        var b=new Pill{Text=text,Name=name,FlatStyle=FlatStyle.Flat,Cursor=Cursors.Hand,
            ForeColor=accent,BackColor=tile,UseVisualStyleBackColor=false};
        b.FlatAppearance.BorderSize=0;
        b.Click+=(s,e)=>fn();
        Controls.Add(b);return b;
    }
    static void FitText(TextBox area){
        if(area.Width<16||area.Height<16)return;
        var height=TextRenderer.MeasureText(area.Text,area.Font,new Size(area.Width,Int32.MaxValue),
            TextFormatFlags.WordBreak|TextFormatFlags.NoPadding|TextFormatFlags.NoPrefix).Height;
        area.ScrollBars=height>area.Height?ScrollBars.Vertical:ScrollBars.None;
    }
    TextBox Area(string name,bool readOnly){
        var t=new TextBox{Name=name,BorderStyle=BorderStyle.None,Multiline=true,WordWrap=true,
            ReadOnly=readOnly,BackColor=tile,ForeColor=Color.White,AcceptsReturn=true,ShortcutsEnabled=true};
        t.TextChanged+=(s,e)=>FitText(t);
        t.SizeChanged+=(s,e)=>FitText(t);
        Controls.Add(t);return t;
    }
    public SnipTranslation(Translator service,Func<Bitmap> crop,Action dismiss,string initial){
        translator=service;render=crop;
        AutoScaleMode=AutoScaleMode.None;DoubleBuffered=true;
        BackColor=surface;ForeColor=Color.White;
        baseFont=new Font("Microsoft YaHei UI",10f,FontStyle.Regular);
        bold=new Font(baseFont,FontStyle.Bold);Font=baseFont;
        scale=Math.Max(1,Math.Min(2.25f,baseFont.Height/19f));
        title=Caption("截图翻译    ·    "+translator.ServiceName);
        title.ForeColor=Color.White;title.Font=bold;title.Cursor=Cursors.SizeAll;
        title.MouseDown+=(s,e)=>{if(e.Button==MouseButtons.Left)dragStart=e.Location;};
        title.MouseMove+=(s,e)=>{
            if(e.Button!=MouseButtons.Left||Parent==null)return;
            var monitor=Screen.FromControl(this).Bounds;
            monitor=Rectangle.Intersect(Parent.ClientRectangle,Parent.RectangleToClient(monitor));
            Left=Math.Max(monitor.Left,Math.Min(monitor.Right-Width,Left+e.X-dragStart.X));
            Top=Math.Max(monitor.Top,Math.Min(monitor.Bottom-Height,Top+e.Y-dragStart.Y));
        };
        close=Clickable("关闭","close",dismiss);close.AccessibleDescription="Esc 返回截图编辑";
        source=Caption("自动识别");
        notice=Caption("");notice.Name="notice";
        original=Area("original",false);result=Area("result",true);
        original.AccessibleName="识别原文，可修改";result.AccessibleName="译文";
        options=new ContextMenuStrip{ShowImageMargin=false,ShowCheckMargin=true,BackColor=tile,ForeColor=Color.White,
            Font=baseFont,RenderMode=ToolStripRenderMode.System};
        target=Math.Max(0,Array.IndexOf(codes,initial));
        language=Clickable("","target",()=>options.Show(language,new Point(0,language.Height)));
        language.AccessibleName="选择译文语言";language.BackColor=surface;
        for(int i=0;i<codes.Length;i++){
            int index=i;
            options.Items.Add(new ToolStripMenuItem(names[i],null,(s,e)=>Choose(index)));
        }
        Choose(target);
        copy=Clickable("复制译文","copy",()=>{
            try{Clipboard.SetText(result.Text);notice.Text="译文已复制";}
            catch{result.SelectAll();result.Focus();notice.Text="请按 Ctrl + C 复制已选译文";}
        });
        action=Clickable("","action",()=>{
            if(pending!=null){Cancel();SetState("已取消，选区仍保留");return;}
            if(String.IsNullOrWhiteSpace(original.Text))Run(true,false);
            else Run(false,true);
        });
        action.BackColor=accent;action.ForeColor=surface;action.Font=bold;
        original.TextChanged+=(s,e)=>{
            if(assigning)return;
            Cancel();result.Clear();source.Text="自动识别";SetState("");
            if(translator.Approved&&Valid)typing.Start();
        };
        typing.Tick+=(s,e)=>{typing.Stop();if(Valid&&translator.Approved)Run(false,false);};
        initialized=true;Size=new Size(Px(560),Px(274));
        LayoutPanel();
    }
    bool Valid {get{return !String.IsNullOrWhiteSpace(original.Text)&&original.Text.Trim().Length<=Translator.Limit;}}
    void Choose(int index){
        target=index;language.Text=names[index]+"  ▾";
        for(int i=0;i<options.Items.Count;i++)((ToolStripMenuItem)options.Items[i]).Checked=i==index;
        if(!initialized||recognizing)return;
        Cancel();result.Clear();SetState("");
        if(Valid&&translator.Approved)Run(false,false);
    }
    protected override void OnLoad(EventArgs e){
        base.OnLoad(e);
        if(!started){started=true;Run(true,false);}
    }
    void SetState(string message){
        bool busy=pending!=null,empty=String.IsNullOrWhiteSpace(original.Text);
        copy.Visible=!busy&&result.TextLength>0;
        original.ReadOnly=recognizing;
        action.Enabled=busy||empty||Valid;
        action.Text=busy?(recognizing?"取消识字":"取消翻译"):empty?"重新识字":!translator.Approved?"同意并翻译":result.TextLength==0?"翻译":"重新翻译";
        if(!busy&&!empty&&!Valid)message="超过 2000 字，请编辑原文或重新框选。";
        if(!busy&&!translator.Approved&&Valid)
            message=(message.Length>0?message+"\n":"")+"同意后，原文和识别文字发至 "+translator.ServiceName+"，图片留在本机。";
        notice.Text=message;
    }
    void Cancel(){
        typing.Stop();
        var old=pending;pending=null;recognizing=false;
        if(old!=null)old.Cancel();
    }
    // Never queue the crop itself to the provider. Dispose it on the OCR thread
    // even if Esc dismissed the panel before the Windows recognizer completed.
    async void Run(bool read,bool consent){
        Cancel();
        var request=pending=new CancellationTokenSource();
        string message="";
        try{
            result.Clear();source.Text="自动识别";
            if(read){
                recognizing=true;SetState("正在本机识别选区文字…");
                request.CancelAfter(25000);
                var image=render();
                string text=await Task.Run(async()=>{
                    using(image)return await Ocr.ReadCancelable(image,request.Token);
                });
                if(pending!=request)return;
                recognizing=false;
                assigning=true;
                try{original.Text=text.Replace("\r\n","\n").Replace("\n","\r\n");}
                finally{assigning=false;}
                if(String.IsNullOrWhiteSpace(text)){message="没有识别到文字，请重新框选或输入原文。";return;}
            }
            if(!Valid)return;
            if(!translator.Approved){
                if(!consent)return;
                translator.Approve();
            }
            SetState("正在翻译到"+names[target]+"…");
            request.CancelAfter(45000);
            var answer=await translator.Translate(original.Text.Trim(),codes[target],request.Token);
            if(pending!=request)return;
            int index=Array.IndexOf(codes,answer.language);
            source.Text=index>=0?names[index]+"   ·   自动识别":"自动识别";
            result.Text=answer.text.Replace("\r\n","\n").Replace("\n","\r\n");
            message="翻译完成    ·    Esc 返回截图";
        }catch(Exception ex){
            if(pending!=request)return;
            message=recognizing?(ex is NotSupportedException?"请先安装 Windows 文字识别语言包。":"本机识字失败，请重新框选。"):Translator.Describe(ex);
        }finally{
            if(pending==request){pending=null;recognizing=false;SetState(message);}
            request.Dispose();
        }
    }
    Rectangle left,right;
    void LayoutPanel(){
        int pad=Px(16),gap=Px(10),mid=Width/2,foot=Height-Px(58);
        int top=Px(85),bottom=foot-Px(3),h=Math.Max(20,bottom-top);
        title.SetBounds(pad,Px(10),Width-Px(120),Px(30));
        close.SetBounds(Width-pad-Px(60),Px(9),Px(60),Px(32));
        source.SetBounds(pad,Px(48),mid-pad*2,Px(30));
        language.SetBounds(mid+gap/2,Px(46),Px(126),Px(33));
        copy.SetBounds(Width-pad-Px(92),Px(46),Px(92),Px(32));
        left=new Rectangle(pad,top,mid-pad-gap/2,h);
        right=new Rectangle(mid+gap/2,top,mid-pad-gap/2,h);
        original.Bounds=Rectangle.Inflate(left,-gap,-gap);
        result.Bounds=Rectangle.Inflate(right,-gap,-gap);
        action.SetBounds(Width-pad-Px(112),foot+Px(10),Px(112),Px(36));
        notice.SetBounds(pad,foot,action.Left-pad*2,Px(56));
        using(var path=Rounded(ClientRectangle,Px(17))){
            var old=Region;Region=new Region(path);if(old!=null)old.Dispose();
        }
        Invalidate();
    }
    protected override void OnSizeChanged(EventArgs e){base.OnSizeChanged(e);if(initialized)LayoutPanel();}
    static GraphicsPath Rounded(Rectangle r,int radius){
        int d=radius*2;
        var path=new GraphicsPath();
        path.AddArc(r.Left,r.Top,d,d,180,90);path.AddArc(r.Right-d,r.Top,d,d,270,90);
        path.AddArc(r.Right-d,r.Bottom-d,d,d,0,90);path.AddArc(r.Left,r.Bottom-d,d,d,90,90);
        path.CloseFigure();return path;
    }
    protected override void OnPaint(PaintEventArgs e){
        base.OnPaint(e);
        e.Graphics.SmoothingMode=SmoothingMode.AntiAlias;
        using(var ink=new SolidBrush(tile))
        using(var outline=new Pen(Color.FromArgb(89,103,136)))
        using(var frame=Rounded(Rectangle.Inflate(ClientRectangle,-1,-1),Px(16))){
            e.Graphics.DrawPath(outline,frame);
            foreach(var area in new[]{left,right})using(var path=Rounded(area,Px(10)))e.Graphics.FillPath(ink,path);
        }
    }
    protected override void Dispose(bool disposing){
        if(disposing&&initialized){
            initialized=false;Cancel();typing.Dispose();options.Dispose();
        }
        base.Dispose(disposing);
        if(disposing){if(baseFont!=null)baseFont.Dispose();if(bold!=null)bold.Dispose();}
    }
}
