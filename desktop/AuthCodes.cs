using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Mail;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
#if !MAIL_PLUGIN
using OtpNet;
#endif

// The active code lives in a short session. Only explicit reveal/export
// requests return a key, and only Save writes a record to the user's store.
internal sealed class AuthCodes {
#if !MAIL_PLUGIN
    sealed class Entry {
        public string id,email,label,key,algorithm,issuer;
        public int digits,period;
    }
    readonly string root;
    readonly Action<object> send;
    readonly JavaScriptSerializer json=new JavaScriptSerializer();
    static readonly byte[] purpose=Encoding.UTF8.GetBytes("PPIsland.TOTP.1");
    readonly object gate=new object();
    Entry active;
    string session;
    bool saved;
    long deadline;
    System.Threading.Timer expiry;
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
        Check(Regex.IsMatch(key,@"\A[A-Z2-7]{12,256}\z")&&new[]{0,2,4,5,7}.Contains(key.Length%8),"请输入完整的 Base32 密钥，使用字母及数字 2–7。");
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
            Check(Uri.TryCreate(input,UriKind.Absolute,out u)&&u.Host=="totp"&&u.UserInfo==""&&u.Fragment=="","仅支持 otpauth 的 TOTP 配置。");
            var parts=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
            foreach(string arg in u.Query.TrimStart('?').Split('&')){
                string[] tokens=arg.Split(new[]{'='},2);
                Check(!parts.ContainsKey(tokens[0]),"配置链接包含重复参数。");
                if(tokens.Length==2)parts.Add(tokens[0],Uri.UnescapeDataString(tokens[1].Replace("+"," ")));
            }
            if(parts.ContainsKey("algorithm"))e.algorithm=parts["algorithm"].Trim().ToUpperInvariant();
            if(parts.ContainsKey("period"))Int32.TryParse(parts["period"],out e.period);
            if(parts.ContainsKey("digits"))Int32.TryParse(parts["digits"],out e.digits);
            string path=Uri.UnescapeDataString(u.AbsolutePath.TrimStart('/'));
            int split=path.IndexOf(':');
            string prefix=split<0?"":path.Substring(0,split).Trim();
            e.issuer=parts.ContainsKey("issuer")?parts["issuer"].Trim():prefix;
            Check(prefix==""||prefix==e.issuer,"链接中的服务名称不一致。");
            if(email=="")e.email=path.Substring(split+1).Trim();
            Check(e.email.Length<=254&&!e.email.Any(Char.IsControl)&&!e.email.Contains(":")&&
                e.issuer.Length<=80&&!e.issuer.Any(Char.IsControl)&&!e.issuer.Contains(":"),"请检查配置中的账号和服务名称。");
            if(label=="")e.label=e.issuer;
            input=parts.ContainsKey("secret")?parts["secret"]:"";
        }
        if(String.IsNullOrEmpty(e.label))e.label="动态验证码";
        Check(e.label.Length<=80&&!e.label.Any(Char.IsControl),"服务名称最长 80 个字符。");
        e.key=Regex.Replace(input,@"[\s-]","").TrimEnd('=').ToUpperInvariant();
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
    static string Address(string address){
        MailAddress email=null;
        try{email=new MailAddress(address);}catch(FormatException){}catch(ArgumentException){}
        Check(email!=null&&address.Length<=254&&email.Address==address&&!address.Any(Char.IsControl),"请填写完整邮箱地址。");
        return address;
    }
    static Entry Create(string address){
        Address(address);
        var bytes=new byte[20];
        try{
            using(var rng=RandomNumberGenerator.Create())rng.GetBytes(bytes);
            return Parse(address,"PP Island",Base32Encoding.ToString(bytes));
        }finally{Array.Clear(bytes,0,bytes.Length);}
    }
    static string Provision(Entry e){
        string issuer=String.IsNullOrEmpty(e.issuer)?(e.email==""?"PP Island":e.label):e.issuer;
        string account=String.IsNullOrEmpty(e.email)?e.label:e.email;
        string name=Uri.EscapeDataString(issuer.Replace(':','：'));
        return "otpauth://totp/"+name+":"+Uri.EscapeDataString(account.Replace(':','：'))+
            "?secret="+e.key+"&issuer="+name+"&algorithm="+e.algorithm+"&digits="+e.digits+"&period="+e.period;
    }
    void Lock(){
        if(expiry!=null)expiry.Dispose();
        expiry=null;active=null;session=null;deadline=0;saved=false;
    }
    void Begin(Entry e,bool existing){
        active=e;saved=existing;session=Guid.NewGuid().ToString("N");
        deadline=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()+60000;
        expiry=new System.Threading.Timer(token=>{
            lock(gate){if((string)token==session)Lock();}
        },session,60000,System.Threading.Timeout.Infinite);
    }
    void Local(string type,Dictionary<string,object> data,string request){
        const string response="authResult";
        if(type=="authLock"){Lock();return;}
        if(type=="authList"||type=="authQuick"||type=="authCreate"||type=="authOpen"){
            Lock();
            if(type=="authList"){
                var list=Load().OrderBy(e=>e.label).ThenBy(e=>e.email).Select(e=>new{e.id,e.label,address=e.email}).ToArray();
                send(new{type=response,request,items=list});return;
            }
            if(type=="authOpen"){
                var selected=Load().FirstOrDefault(e=>e.id==Value(data,"item"));
                Check(selected!=null,"找不到这条记录，请重新打开已保存列表。");
                Begin(selected,true);
            }else Begin(type=="authCreate"?Create(Value(data,"address")):Parse("","",Value(data,"secret")),false);
        }else{
            Check(active!=null&&session==Value(data,"session")&&DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()<deadline,
                "本次查看已结束，请重新打开。");
            if(type=="authReveal"){
                send(new{type=response,request,secret=active.key});return;
            }
            if(type=="authQr"){
                send(new{type=response,request,uri=Provision(active)});return;
            }
            if(type=="authSave"){
                Check(!saved,"当前密钥已保存。");
                string label=Value(data,"label");
                if(label=="")label=active.label;
                Check(label.Length<=80&&!label.Any(Char.IsControl),"名称最长 80 个字符。");
                Check(!Load().Any(e=>Matches(e.email,active.email)&&Matches(e.label,label)),"已有同名记录，请换个名称。");
                active.label=label;
                Save(active);saved=true;
            }
            if(type=="authDelete"){
                Check(saved,"只能删除已保存的记录。");
                File.Delete(Path.Combine(root,active.id+".dat"));
                Lock();send(new{type=response,request,removed=true});return;
            }
        }
        long now=DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var entry=active;
        string code=Generate(entry.key,now,entry.digits,entry.period,entry.algorithm);
        send(new{type=response,request,session,saved,deadline,entry.label,address=entry.email,code,entry.period,
            expires=(now-now%entry.period+entry.period)*1000});
    }
    internal bool Handle(string type,Dictionary<string,object> data){
        switch(type){
            case "authQuick":case "authCreate":case "authOpen":case "authList":case "authLock":
            case "authSave":case "authDelete":case "authReveal":case "authQr":case "authRefresh":
                var requestId=Value(data,"request");
                try{lock(gate)Local(type,data,requestId);}
                catch(Exception e){
                    send(new{type="authResult",request=requestId,error=true,
                        message=e is InvalidDataException?e.Message:"操作失败，请检查密钥格式或本机存储权限。"});
                }
                return true;
        }
        if(type!="authBind"&&type!="authLookup"&&type!="authRemove")return false;
        string request=Value(data,"request"),address=Value(data,"address");
        try{
            Address(address);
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
#endif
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
