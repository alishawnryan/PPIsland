using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Collections.Generic;

static class MoonIcon {
    static byte[] Paint(int n){
        using(var bmp=new Bitmap(n,n,PixelFormat.Format32bppArgb))
        using(var g=Graphics.FromImage(bmp))
        using(var p=new GraphicsPath())
        using(var stream=new MemoryStream()){
            g.SmoothingMode=SmoothingMode.AntiAlias;
            g.ScaleTransform(n/128f,n/128f);
            p.AddArc(2,2,54,54,180,90);p.AddArc(72,2,54,54,270,90);
            p.AddArc(72,72,54,54,0,90);p.AddArc(2,72,54,54,90,90);p.CloseFigure();
            using(var bg=new LinearGradientBrush(new Point(14,4),new Point(96,124),Color.FromArgb(103,97,178),Color.FromArgb(15,18,44)))g.FillPath(bg,p);
            using(var stroke=new Pen(Color.FromArgb(110,201,197,255),2))g.DrawPath(stroke,p);
            using(var crescent=new GraphicsPath()){
                crescent.AddEllipse(23f,26f,78f,78f);
                using(var shadow=new GraphicsPath()){
                    shadow.AddEllipse(46f,9f,70f,70f);
                    using(var moon=new LinearGradientBrush(new Point(42,22),new Point(78,105),Color.White,Color.FromArgb(198,193,255))){
                        g.SetClip(shadow,CombineMode.Exclude);
                        g.FillPath(moon,crescent);
                        g.ResetClip();
                    }
                }
            }
            var points=new[]{new Point(83,23),new Point(89,41),new Point(107,47),new Point(89,53),new Point(83,71),new Point(77,53),new Point(59,47),new Point(77,41)};
            g.FillPolygon(Brushes.White,points);
            bmp.Save(stream,ImageFormat.Png);return stream.ToArray();
        }
    }
    public static void Main(string[] args){
        var sizes=new[]{16,20,24,32,40,48,64,128,256};
        var images=new List<byte[]>();
        using(var f=new BinaryWriter(File.Create(args[0]))){
            f.Write((short)0);f.Write((short)1);f.Write((short)sizes.Length);
            int offset=6+16*sizes.Length;
            foreach(int n in sizes){
                var image=Paint(n);images.Add(image);
                f.Write((byte)n);f.Write((byte)n);f.Write((short)0);f.Write((short)1);f.Write((short)32);
                f.Write(image.Length);f.Write(offset);offset+=image.Length;
            }
            foreach(var image in images)f.Write(image);
        }
    }
}
