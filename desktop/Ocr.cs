using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Windows.Media.Ocr;
using Windows.Graphics.Imaging;
using Windows.Storage.Streams;

// Only the recognized text reaches the translation UI. No temp screenshot or HTTP upload.
internal static class Ocr {
    static string Line(OcrLine line){
        var text=line.Text;
        // Chinese OCR can split one Latin word into multiple boxes, e.g. “s ky”.
        // Only join nearby Latin boxes. Preserve the engine's order for RTL scripts.
        if(Regex.IsMatch(text,@"^[\u0020-\u007e]+$")){
            var result=new StringBuilder();OcrWord prev=null;
            foreach(var w in line.Words){
                if(prev!=null){
                    var left=prev.BoundingRect;var right=w.BoundingRect;
                    double gap=right.Left-left.Right;
                    bool adjacent=gap>=-2&&gap<.225*Math.Max(left.Height,right.Height)
                        &&Regex.IsMatch(prev.Text,"[a-zA-Z]$")&&Regex.IsMatch(w.Text,"^[a-zA-Z]");
                    if(!adjacent)result.Append(' ');
                }
                result.Append(w.Text);prev=w;
            }
            if(result.Length>0)text=result.ToString();
        }
        return Regex.Replace(text,@"(?<=[\u3400-\u9fff，。！？]) +(?=[\u3400-\u9fff，。！？])","");
    }
    internal static Task<string> Read(Bitmap crop){return ReadCancelable(crop,CancellationToken.None);}
    internal static async Task<string> ReadCancelable(Bitmap crop,CancellationToken cancel){
        cancel.ThrowIfCancellationRequested();
        var langs=OcrEngine.AvailableRecognizerLanguages;
        var chinese=langs.FirstOrDefault(l=>l.LanguageTag.StartsWith("zh-",StringComparison.OrdinalIgnoreCase));
        var engine=chinese==null?OcrEngine.TryCreateFromUserProfileLanguages():OcrEngine.TryCreateFromLanguage(chinese);
        if(engine==null&&langs.Count>0)engine=OcrEngine.TryCreateFromLanguage(langs[0]);
        if(engine==null)throw new NotSupportedException();
        double scale=Math.Min(crop.Height<84?2.0:1.0,(double)OcrEngine.MaxImageDimension/Math.Max(crop.Width,crop.Height));
        using(var stream=new InMemoryRandomAccessStream()){
            using(var buffer=new MemoryStream()){
                if(scale==1)crop.Save(buffer,ImageFormat.Png);
                else using(var resized=new Bitmap(crop,Math.Max(1,(int)(crop.Width*scale)),Math.Max(1,(int)(crop.Height*scale))))
                    resized.Save(buffer,ImageFormat.Png);
                using(var writer=new DataWriter(stream.GetOutputStreamAt(0))){
                    writer.WriteBytes(buffer.ToArray());await writer.StoreAsync().AsTask(cancel);
                }
            }
            stream.Seek(0);
            var decoder=await BitmapDecoder.CreateAsync(stream).AsTask(cancel);
            using(var pixels=await decoder.GetSoftwareBitmapAsync(BitmapPixelFormat.Bgra8,BitmapAlphaMode.Premultiplied).AsTask(cancel)){
                var result=await engine.RecognizeAsync(pixels).AsTask(cancel);
                return String.Join("\n",result.Lines.Select(Line)).Trim();
            }
        }
    }
}
