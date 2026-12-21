using System;
using System.IO;
using System.Text;
using System.Security.Cryptography;
using System.Web.Script.Serialization;
using System.Net.Http;
using System.Net;
using System.Threading;
using System.Threading.Tasks;

internal static class UpdateCheck {
    static void Expect(bool value,string reason){if(!value)throw new Exception(reason);}
    static void Reject(Action op){
        try{op();}catch(InvalidDataException){return;}catch(CryptographicException){return;}
        throw new Exception("Accepted invalid update data.");
    }
    static byte[] Sample(RSA key,string version,string hash,long size){
        var json=new JavaScriptSerializer();
        var bytes=Encoding.UTF8.GetBytes(json.Serialize(new{product="PPIsland-x64",repository="alishawnryan/PPIsland",version,sha256=hash,length=size,notes="Test release"}));
        return Encoding.UTF8.GetBytes(json.Serialize(new{payload=Convert.ToBase64String(bytes),signature=Convert.ToBase64String(key.SignData(bytes,HashAlgorithmName.SHA256,RSASignaturePadding.Pkcs1))}));
    }
    sealed class Redirect:HttpMessageHandler {
        internal int sent;
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken token){
            sent++;
            var response=new HttpResponseMessage(HttpStatusCode.Redirect);
            response.Headers.Location=new Uri("https://example.invalid/payload.exe");return Task.FromResult(response);
        }
    }
    public static int Main(string[] args){
        try{
            if(args.Length==2||args.Length==3){
                var m=ReleaseUpdater.ReadManifest(File.ReadAllBytes(args[0]),ReleaseUpdater.PublicKey());
                using(var stream=File.OpenRead(args[1]))ReleaseUpdater.CheckFile(stream,m);
                ReleaseUpdater.CheckVersion(args[1],m);
                if(args.Length==3){
                    // Simulate the final download step on a private copy, never the release asset.
                    File.Copy(args[1],args[2],false);
                    ReleaseUpdater.MarkDownload(args[2],m);
                    using(var stream=File.OpenRead(args[2]))ReleaseUpdater.CheckFile(stream,m);
                }
                Console.WriteLine("Verified public-key signature, installer hash, size and assembly v"+m.version);
                return 0;
            }
            using(var key=new RSACng(2048))
            using(var wrong=new RSACng(2048))
            using(var hash=SHA256.Create()){
                var body=Encoding.UTF8.GetBytes("example release only");
                var digest=BitConverter.ToString(hash.ComputeHash(body)).Replace("-","");
                var signed=Sample(key,"0.4.10",digest,body.Length);
                string pub=key.ToXmlString(false);
                var item=ReleaseUpdater.ReadManifest(signed,pub);
                Expect(item.NewerThan("0.4.9")&&!item.NewerThan("0.4.10")&&!item.NewerThan("0.5.0"),"version ordering");
                Reject(()=>ReleaseUpdater.ReadManifest(signed,wrong.ToXmlString(false)));
                foreach(var version in new[]{"v1.2.3","1.2","1.2.3-rc","1.2.3/other","01.2.3"})Reject(()=>ReleaseUpdater.ReadManifest(Sample(key,version,digest,body.Length),pub));
                Reject(()=>ReleaseUpdater.ReadManifest(Sample(key,"0.6.0",digest,500000000),pub));
                using(var file=new MemoryStream(body))ReleaseUpdater.CheckFile(file,item);
                body[0]++;
                Reject(()=>ReleaseUpdater.CheckFile(new MemoryStream(body),item));
                Reject(()=>ReleaseUpdater.CheckFile(new MemoryStream(new byte[4]),item));
                var redirect=new Redirect();
                Reject(()=>ReleaseUpdater.Fetch(redirect,ReleaseUpdater.ManifestUrl,Stream.Null,300,null,CancellationToken.None).GetAwaiter().GetResult());
                Expect(redirect.sent==1,"untrusted redirect followed");
                Console.WriteLine("Update signature, numeric versions, downgrade prevention, redirect, size and digest checks passed.");
            }
            return 0;
        }catch(Exception ex){Console.Error.WriteLine(ex);return 1;}
    }
}
