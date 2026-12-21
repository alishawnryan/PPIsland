using System;
using System.Linq;
using System.IO;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Threading.Tasks;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Collections.Generic;

internal sealed class ShareWarning {
    public string type="tip",text="未确认服务器撤销，链接最长保留 15 分钟";
}
internal sealed partial class ShareSession {
    HttpClient http;
    string api;
    internal static string Origin(string text){
        Uri url;
        if(!Uri.TryCreate(text.Trim(),UriKind.Absolute,out url)||(url.Scheme!="https"&&!(url.Scheme=="http"&&url.IsLoopback))||
            url.PathAndQuery!="/"||url.Fragment!=""||url.UserInfo!=""||url.Host.Length>200)
            throw new ArgumentException("请输入 HTTPS 域名，不需要路径");
        return url.GetLeftPart(UriPartial.Authority);
    }
    async Task<string> Request(HttpMethod method,string path,HttpContent body=null){
        using(var req=new HttpRequestMessage(method,path){Content=body})
        using(var res=await http.SendAsync(req,cancel.Token).ConfigureAwait(false)){
            if((int)res.StatusCode==401)throw new InvalidOperationException("上传密钥无效，请检查互传设置");
            if((int)res.StatusCode==413)throw new InvalidOperationException("文件超出服务器的上传限制");
            if((int)res.StatusCode==429)throw new InvalidOperationException("服务器空间已满，请稍后重试");
            res.EnsureSuccessStatusCode();return await res.Content.ReadAsStringAsync().ConfigureAwait(false);
        }
    }
    internal static async Task CheckRelay(string address,string secret){
        using(var client=new HttpClient(new HttpClientHandler{AllowAutoRedirect=false,UseCookies=false}){
            BaseAddress=new Uri(Origin(address)),Timeout=TimeSpan.FromSeconds(10),MaxResponseContentBufferSize=4096}){
            client.DefaultRequestHeaders.Authorization=new AuthenticationHeaderValue("Bearer",secret);
            using(var response=await client.GetAsync("/api/check").ConfigureAwait(false)){
                if((int)response.StatusCode==401)throw new UnauthorizedAccessException();
                if(!response.IsSuccessStatusCode)throw new InvalidDataException();
                var text=await response.Content.ReadAsStringAsync().ConfigureAwait(false);
                var data=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(text);
                if((string)data["service"]!="pp-island"||Convert.ToInt32(data["version"])!=1)throw new InvalidDataException();
            }
        }
    }
    public async Task Remote(string url,string secret){
        string origin=Origin(url);
        http=new HttpClient(new HttpClientHandler{AllowAutoRedirect=false,UseCookies=false}){
            BaseAddress=new Uri(origin),Timeout=TimeSpan.FromMinutes(10),MaxResponseContentBufferSize=65536
        };
        http.DefaultRequestHeaders.Authorization=new AuthenticationHeaderValue("Bearer",secret);
        var json=new JavaScriptSerializer();
        var result=await Request(HttpMethod.Post,"/api/shares",new StringContent(json.Serialize(Manifest()),Encoding.UTF8,"application/json")).ConfigureAwait(false);
        var created=json.Deserialize<Dictionary<string,string>>(result);
        var id=created["id"];
        if(!Regex.IsMatch(id,"^[a-f0-9]{32}$"))throw new InvalidDataException();
        api="/api/"+id;
        string textMode;
        if(items.Any(item=>item.IsText)&&(!created.TryGetValue("text",out textMode)||textMode!="inline"))
            throw new InvalidOperationException("请更新互传服务器以支持文字复制，或改用同一 Wi-Fi");
        for(int i=0;i<items.Length;i++){
            notify(new{type="sending",index=i+1,total=items.Length});
            using(var f=items[i].Open())await Request(HttpMethod.Put,api+"/f/"+i,new StreamContent(f)).ConfigureAwait(false);
        }
        await Request(HttpMethod.Post,api+"/publish",new ByteArrayContent(new byte[0])).ConfigureAwait(false);
        Link=origin+"/s/"+id+"/";
        expiry=DateTime.UtcNow.AddMinutes(15);
    }
    int polling,errors;
    public async void Poll(){
        if(api==null||Link==null||System.Threading.Interlocked.Exchange(ref polling,1)==1)return;
        try{
            var reply=await Request(HttpMethod.Get,api+"/in").ConfigureAwait(false);
            var data=new JavaScriptSerializer().Deserialize<Dictionary<string,object>[]>(reply);
            lock(gate){
                bool changed=false;
                foreach(var row in data.Take(8)){
                    var id=(string)row["id"];var name=(string)row["name"];long n=Convert.ToInt64(row["size"]);
                    if(!Regex.IsMatch(id,"^[a-f0-9]{32}$")||!ShareItem.ValidName(name)||n<0||n>64*MB||inbox.Count>=8||inbox.Any(x=>x.Id==id))continue;
                    inbox.Add(new ShareItem{Id=id,Name=name,Size=n});changed=true;
                }
                if(changed)InboxChanged();
            }
            if(errors>=3)notify(new{type="network",online=true});
            errors=0;
        }catch{if(!cancel.IsCancellationRequested&&++errors==3)notify(new{type="network",online=false});}
        finally{System.Threading.Interlocked.Exchange(ref polling,0);}
    }
    internal async Task Save(ShareItem item,Stream dest){
        if(item.Bytes!=null){
            await dest.WriteAsync(item.Bytes,0,item.Bytes.Length,cancel.Token).ConfigureAwait(false);return;
        }
        using(var response=await http.GetAsync(api+"/in/"+item.Id,HttpCompletionOption.ResponseHeadersRead,cancel.Token).ConfigureAwait(false)){
            response.EnsureSuccessStatusCode();
            if(response.Content.Headers.ContentLength!=item.Size)throw new InvalidDataException();
            using(var input=await response.Content.ReadAsStreamAsync().ConfigureAwait(false)){
                var buf=new byte[65536];
                long left=item.Size;
                while(left>0){
                    int n=await input.ReadAsync(buf,0,(int)Math.Min(left,buf.Length),cancel.Token).ConfigureAwait(false);
                    if(n<=0)throw new EndOfStreamException();
                    await dest.WriteAsync(buf,0,n,cancel.Token).ConfigureAwait(false);left-=n;
                }
            }
        }
    }
    internal async Task SaveToFile(ShareItem file,string destination){
        string temp=Path.Combine(Path.GetDirectoryName(destination),".pp-"+ShareItem.RandomId()+".part");
        bool created=false;
        try{
            using(var f=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None,65536,true)){
                created=true;
                await Save(file,f).ConfigureAwait(false);
                if(f.Length!=file.Size)throw new InvalidDataException();
            }
            cancel.Token.ThrowIfCancellationRequested();
            try{File.WriteAllText(temp+":Zone.Identifier","[ZoneTransfer]\r\nZoneId=3\r\n");}
            catch(IOException){}catch(NotSupportedException){}catch(ArgumentException){}
            if(File.Exists(destination))File.Replace(temp,destination,null);else File.Move(temp,destination);
            created=false;
        }finally{if(created)try{File.Delete(temp);}catch(IOException){}}
    }
    internal Task Revoked=Task.FromResult(0);
    async Task Revoke(){
        try{
            if(api!=null)using(var timeout=new System.Threading.CancellationTokenSource(4000))
                using(var response=await http.DeleteAsync(api,timeout.Token).ConfigureAwait(false)){
                    if(!response.IsSuccessStatusCode&&(int)response.StatusCode!=404)throw new IOException();
                }
        }catch{notify(new ShareWarning());}
        finally{http.Dispose();}
    }
}
