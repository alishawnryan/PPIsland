using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Mail;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using OtpNet;

// Secrets stay in the Windows account's private store. The WebView receives
// only a time-limited result for an explicit, exact address lookup.
internal sealed class AuthCodes {
    sealed class Entry {
        public string id,email,label,key,algorithm;
        public int digits,period;
    }
    readonly string root;
    readonly Action<object> send;
    readonly JavaScriptSerializer json=new JavaScriptSerializer();
    static readonly byte[] purpose=Encoding.UTF8.GetBytes("PPIsland.TOTP.1");
    internal AuthCodes(string dir,Action<object> publish){
        root=Path.Combine(dir,"Authenticator");send=publish;
    }
    static string Value(Dictionary<string,object> data,string key){
        object v;return data.TryGetValue(key,out v)?(v as string??"").Trim():"";
    }
    static bool Matches(string a,string b){return String.Equals(a,b,StringComparison.OrdinalIgnoreCase);}
    static void Check(bool ok,string reason){if(!ok)throw new InvalidDataException(reason);}
    internal static string Generate(string key,long time,int digits,int step,string hash){
        Check(digits==6||digits==8,"仅支持 6 位或 8 位动态码。");
        Check(step>=15&&step<=120,"周期需在 15 到 120 秒之间。");
        Check(hash=="SHA1"||hash=="SHA256"||hash=="SHA512","不支持此算法。");
        Check(Regex.IsMatch(key,@"\A[A-Z2-7]{16,256}\z")&&new[]{0,2,4,5,7}.Contains(key.Length%8),"密钥应为 Base32 字符串，请检查后重试。");
        var bytes=Base32Encoding.ToBytes(key);
        try{
            Check(Base32Encoding.ToString(bytes).TrimEnd('=')==key,"请核对密钥是否完整。");
            var totp=new Totp(bytes,step,(OtpHashMode)Enum.Parse(typeof(OtpHashMode),hash,true),digits);
            return totp.ComputeTotp(DateTimeOffset.FromUnixTimeSeconds(time).UtcDateTime);
        }finally{Array.Clear(bytes,0,bytes.Length);}
    }
    static Entry Parse(string email,string label,string input){
        var e=new Entry{id=Guid.NewGuid().ToString("N"),email=email,label=label,algorithm="SHA1",digits=6,period=30};
        if(input.StartsWith("otpauth:",StringComparison.OrdinalIgnoreCase)){
            Uri u;
            Check(Uri.TryCreate(input,UriKind.Absolute,out u)&&u.Host=="totp"&&u.UserInfo=="","仅支持 otpauth 的 TOTP 配置。");
            var parts=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
            foreach(string arg in u.Query.TrimStart('?').Split('&')){
                string[] tokens=arg.Split(new[]{'='},2);
                if(tokens.Length==2)parts.Add(tokens[0],Uri.UnescapeDataString(tokens[1].Replace("+"," ")));
            }
            if(parts.ContainsKey("algorithm"))e.algorithm=parts["algorithm"].Trim().ToUpperInvariant();
            if(parts.ContainsKey("period"))Int32.TryParse(parts["period"],out e.period);
            if(parts.ContainsKey("digits"))Int32.TryParse(parts["digits"],out e.digits);
            if(label==""&&parts.ContainsKey("issuer"))e.label=parts["issuer"];
            input=parts.ContainsKey("secret")?parts["secret"]:"";
        }
        if(e.label=="")e.label="动态验证码";
        Check(e.label.Length<=40&&!e.label.Any(Char.IsControl),"服务名称最长 40 个字符。");
        e.key=input.Replace(" ","").Replace("-","").TrimEnd('=').ToUpperInvariant();
        Generate(e.key,DateTimeOffset.UtcNow.ToUnixTimeSeconds(),e.digits,e.period,e.algorithm);
        return e;
    }
    List<Entry> Load(){
        var items=new List<Entry>();
        if(!Directory.Exists(root))return items;
        foreach(var path in Directory.GetFiles(root,"*.dat")){
            byte[] plain=ProtectedData.Unprotect(File.ReadAllBytes(path),purpose,DataProtectionScope.CurrentUser);
            try{
                var e=json.Deserialize<Entry>(Encoding.UTF8.GetString(plain));
                if(e!=null&&Path.GetFileName(path)==e.id+".dat")items.Add(e);
            }finally{Array.Clear(plain,0,plain.Length);}
        }
        return items;
    }
    void Save(Entry entry){
        Directory.CreateDirectory(root);
        string file=Path.Combine(root,entry.id+".dat");
        byte[] plain=Encoding.UTF8.GetBytes(json.Serialize(entry));
        try{
            File.WriteAllBytes(file+".tmp",ProtectedData.Protect(plain,purpose,DataProtectionScope.CurrentUser));
            File.Move(file+".tmp",file);
        }finally{Array.Clear(plain,0,plain.Length);if(File.Exists(file+".tmp"))File.Delete(file+".tmp");}
    }
    internal bool Handle(string type,Dictionary<string,object> data){
        if(type!="authBind"&&type!="authLookup"&&type!="authRemove")return false;
        string request=Value(data,"request"),address=Value(data,"address");
        try{
            MailAddress email=null;
            try{email=new MailAddress(address);}catch(FormatException){}catch(ArgumentException){}
            Check(email!=null&&address.Length<=254&&email.Address==address&&!address.Any(Char.IsControl),"请填写完整邮箱地址。");
            var entries=Load().Where(e=>Matches(address,e.email)).ToList();
            if(type=="authBind"){
                Entry e=Parse(address,Value(data,"label"),Value(data,"secret"));
                Check(!entries.Any(x=>Matches(e.label,x.label)),"此邮箱已绑定同名服务，请换一个服务名称。");
                Save(e);entries.Add(e);
            }
            if(type=="authRemove"){
                var e=entries.FirstOrDefault(x=>x.id==Value(data,"item"));
                Check(e!=null,"找不到此绑定。");
                File.Delete(Path.Combine(root,e.id+".dat"));
                entries.Remove(e);
            }
            long now=DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            var items=entries.OrderBy(x=>x.label).Select(e=>new{id=e.id,label=e.label,
                code=Generate(e.key,now,e.digits,e.period,e.algorithm),expires=(now-now%e.period+e.period)*1000,period=e.period}).ToArray();
            send(new{type="authResult",request,items,message=items.Length==0?"该邮箱还没有动态码，请先添加密钥。":""});
        }catch(Exception e){
            send(new{type="authResult",request,error=true,message=e is InvalidDataException?e.Message:"无法读取或保存绑定，请检查密钥格式和本机用户权限。"});
        }
        return true;
    }
    // Read a single short-lived, explicitly requested verification message.
    // Never turn unrelated order numbers, dates or prices into a result.
    const string marker=@"(?:验证码|校验码|动态码|动态口令|安全码|認證碼|驗證碼|verification\s+code|security\s+code|one[- ]time\s+(?:password|code|passcode)|authentication\s+code|sign[- ]in\s+code|login\s+code|passcode|\bOTP\b)";
    static readonly Regex adjacent=new Regex(marker+@"(?:\s*(?:is|为|是))?[\s:：#\-【\[(]*?(?<![0-9A-Za-z])(?<code>[0-9]{4,8})(?![0-9A-Za-z])|(?<![0-9A-Za-z])(?<code>[0-9]{4,8})(?![0-9A-Za-z])(?:\s+is\s+your\s+|\s*是您(?:的)?\s*)"+marker,
        RegexOptions.IgnoreCase|RegexOptions.CultureInvariant,TimeSpan.FromMilliseconds(80));
    internal static string FindCode(string text){
        var m=adjacent.Match(text??"");
        return m.Success?m.Groups["code"].Value:null;
    }
    internal static bool VerificationSubject(string title){return Regex.IsMatch(title??"",marker,RegexOptions.IgnoreCase|RegexOptions.CultureInvariant);}
}
