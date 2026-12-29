using System;
using System.Threading;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Text;
using System.Reflection;
using System.Security.Cryptography;
using System.Web.Script.Serialization;
using MailKit;
using MailKit.Net.Imap;
using MailKit.Security;
using MimeKit;

internal class MailCheck {
    static void Assert(bool test,string msg){if(!test)throw new Exception(msg);}
    static int Main(string[] args){
        try{
            var ct=CancellationToken.None;
            Assert(MailService.MailTls==(System.Security.Authentication.SslProtocols.Tls12|System.Security.Authentication.SslProtocols.Tls13),"modern IMAP and OAuth TLS only");
            var dns=new System.Net.Sockets.SocketException((int)System.Net.Sockets.SocketError.HostNotFound);
            Assert(MailService.Failure(dns,"QQ").Contains("imap.qq.com"),"DNS diagnostics");
            var secret=new MailKit.Security.AuthenticationException("fixture-private-string");
            var warning=MailService.Failure(secret,"Gmail");
            Assert(warning.Contains("应用专用密码")&&!warning.Contains(secret.Message),"safe login diagnostics");
            if(Environment.GetEnvironmentVariable("PP_TEST_MAIL_HANDSHAKE")=="1"){
                // Optional live greeting only. Do not authenticate to any provider.
                foreach(string provider in new[]{"Gmail","QQ","Outlook"}){
                    using(var limit=new CancellationTokenSource(TimeSpan.FromSeconds(25)))
                    using(var client=MailService.OpenConnection(provider,limit.Token)){
                        Assert(client.IsSecure&&!client.IsAuthenticated&&(client.SslProtocol&MailService.MailTls)!=0,provider+" transport");
                        Console.WriteLine(provider+" "+client.SslProtocol);
                        client.Disconnect(true,limit.Token);
                    }
                }
            }
            var app=MailService.Outlook(Guid.NewGuid().ToString());
            app.GetAccountsAsync().GetAwaiter().GetResult();
            using(var html=new TextPart("html"){Text="<style>unwanted</style><p>你好 &amp; hello</p><img src=\"https://invalid/\"><script>danger()</script>" }){
                string plain=MailService.Plain(html);
                Assert(plain.Contains("你好 & hello")&&!plain.Contains("danger")&&!plain.Contains("unwanted"),"unsafe body");
            }
            var dir=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"storage-"+Guid.NewGuid().ToString("N"));
            var json=new JavaScriptSerializer();
            var login=new MailService.Login{id=Guid.NewGuid().ToString("N"),address="test@example.invalid",provider="Gmail",credential="fixture-only"};
            using(var store=new MailService(dir,x=>{})){
                var method=typeof(MailService).GetMethod("Save",BindingFlags.NonPublic|BindingFlags.Instance);
                method.Invoke(store,new object[]{login});
                method.Invoke(store,new object[]{login});
                string path=Path.Combine(dir,"Mail",login.id+".dat");
                var encrypted=File.ReadAllBytes(path);
                var seen=new List<string>();
                using(var restored=new MailService(dir,m=>seen.Add(json.Serialize(m)))){
                    var flags=BindingFlags.NonPublic|BindingFlags.Instance;
                    var accounts=(System.Collections.IDictionary)typeof(MailService).GetField("accounts",flags).GetValue(restored);
                    Assert(accounts.Count==1&&accounts.Contains(login.id),"lost saved account");
                    restored.Handle("authMail",new Dictionary<string,object>{{"address","someone@example.invalid"},{"request","q"}});
                    Assert(seen.Single().Contains("\"error\":true")&&!seen.Single().Contains(login.credential),"unconnected account lookup");
                    typeof(MailService).GetMethod("CommitCursor",flags).Invoke(restored,new object[]{accounts[login.id],123u,70u});
                }
                using(var restarted=new MailService(dir,m=>{})){
                    var flags=BindingFlags.NonPublic|BindingFlags.Instance;
                    var accounts=(System.Collections.IDictionary)typeof(MailService).GetField("accounts",flags).GetValue(restarted);
                    object savedLogin=accounts[login.id];
                    Assert((uint)savedLogin.GetType().GetField("last",flags).GetValue(savedLogin)==70u,"lost new mail marker");
                    Assert(File.ReadAllBytes(path).SequenceEqual(encrypted),"account was rewritten during startup");
                }
                File.Delete(Path.Combine(dir,"Mail",login.id+".cursor"));
                File.Delete(path);
                Assert(!Encoding.UTF8.GetString(encrypted).Contains(login.credential),"credential in plaintext");
                var decrypted=Encoding.UTF8.GetString(ProtectedData.Unprotect(encrypted,null,DataProtectionScope.CurrentUser));
                Assert(json.Deserialize<MailService.Login>(decrypted).credential==login.credential,"credential roundtrip");
            }
            using(var imap=new ImapClient()){
                imap.Timeout=4500;
                imap.Connect("127.0.0.1",Int32.Parse(args[0]),SecureSocketOptions.None);
                imap.Inbox.Open(FolderAccess.ReadWrite,ct);
                var baseline=MailService.Snapshot(imap.Inbox,"id",0,0,ct);
                Assert(baseline.unread==1&&baseline.last==42&&baseline.validity=="123"&&!json.Serialize(baseline).Contains("\"fresh\":true"),"initial");
                var b=MailService.Snapshot(imap.Inbox,"id",123,41,ct);
                Assert(json.Serialize(b).Contains("\"fresh\":true")&&json.Serialize(b).Contains("Hello"),"fresh");
                var uid=new UniqueId(42);
                string body=MailService.ReadBody(imap.Inbox,uid,ct);
                Assert(body.Contains("IMAP sample"),"body");
                imap.Inbox.AddFlags(uid,MessageFlags.Seen,true,ct);
                Assert(MailService.Snapshot(imap.Inbox,"id",123,42,ct).unread==0,"unread count");
                var more=typeof(MailService).GetMethod("Page",BindingFlags.NonPublic|BindingFlags.Static);
                Assert(more!=null,"missing paginated mailbox");
                var page=more.Invoke(null,new object[]{imap.Inbox,"id","inbox",0u,0u,1,ct});
                string older=json.Serialize(page);
                Assert(older.Contains("\"older\":0")&&older.Contains("\"append\":true")&&older.Contains("\"folder\":\"INBOX\"")&&!older.Contains("\"fresh\":true"),"older page identity");
                var kind=typeof(MailService).GetMethod("FolderKind",BindingFlags.NonPublic|BindingFlags.Static);
                foreach(var pair in new[]{"垃圾箱:junk","Junk Email:junk","已删除邮件:trash","[Gmail]/All Mail:all","Spam:junk","Trash:trash"}){
                    var p=pair.Split(':');
                    Assert((string)kind.Invoke(null,new object[]{p[0],FolderAttributes.None})==p[1],"folder "+p[0]);
                }
                Assert((string)kind.Invoke(null,new object[]{"Localized",FolderAttributes.Junk})=="junk","server special-use ignored");
                var sources=MailService.Sources(imap,"all",ct).Select(f=>f.FullName).ToArray();
                Assert(sources.Contains("INBOX")&&sources.Contains("Projects")&&sources.Contains("Sent")&&!sources.Contains("Spam")&&!sources.Contains("Deleted Items"),"all mail fallback");
                Assert(MailService.Sources(imap,"trash",ct).Single().FullName=="Deleted Items","trash");
                Assert(MailService.Sources(imap,"junk",ct).Single().FullName=="Spam","junk");
                Assert(imap.Capabilities.Contains("IDLE"),"IDLE support not detected");
                var idle=typeof(MailService).GetMethod("WaitForChanges",BindingFlags.NonPublic|BindingFlags.Static);
                Assert(idle!=null,"no IDLE listener for new arrivals");
                using(var cancel=new CancellationTokenSource(3000)){
                    var waiting=(System.Threading.Tasks.Task<bool>)idle.Invoke(null,new object[]{imap,cancel.Token});
                    Assert(waiting.GetAwaiter().GetResult(),"server did not wake mailbox");
                }
                var head=MailService.Snapshot(imap.Inbox,"id",123,111,ct);
                Assert(head.rows.Count==30&&head.last==112&&head.freshCount==1&&head.older==41,"new arrival");
                Assert(MailService.Snapshot(imap.Inbox,"id",123,112,ct).freshCount==0,"duplicate notification");
                var middle=MailService.Page(imap.Inbox,"id","inbox",0,0,head.older,ct);
                var tail=MailService.Page(imap.Inbox,"id","inbox",0,0,middle.older,ct);
                Assert(middle.last==82&&middle.older==11&&tail.rows.Count==11&&tail.last==52&&tail.older==0,"pagination");
                Assert(json.Serialize(MailService.LatestCode(imap.Inbox,"req",ct)).Contains("013569"),"recent code not extracted");
                imap.Disconnect(true);
                var saved=new List<string>();
                var vault=new AuthCodes(dir,m=>saved.Add(json.Serialize(m)));
                var test=new Dictionary<string,object>{{"address","me@example.invalid"},{"label","work"},{"secret","GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"},{"request","1"}};
                vault.Handle("authBind",test);
                Assert(saved.Last().Contains("work")&&!saved.Last().Contains((string)test["secret"]),"leaked secret");
                test["label"]="site";vault.Handle("authBind",test);
                Assert(saved.Last().Contains("work")&&saved.Last().Contains("site"),"multi-service lookup");
                var secure=Path.Combine(dir,"Authenticator");
                var files=Directory.GetFiles(secure,"*.dat");
                try{
                    Assert(files.Length==2&&files.All(p=>!Encoding.UTF8.GetString(File.ReadAllBytes(p)).Contains((string)test["secret"])),"stored cleartext");
                    vault=new AuthCodes(dir,m=>saved.Add(json.Serialize(m)));
                    test["address"]="other@example.invalid";vault.Handle("authLookup",test);
                    Assert(!saved.Last().Contains("work")&&!saved.Last().Contains("site"),"cross-account");
                    test["address"]="ME@example.invalid";vault.Handle("authLookup",test);
                    Assert(saved.Last().Contains("work")&&saved.Last().Contains("site"),"startup");
                    var result=json.Deserialize<Dictionary<string,object>>(saved.Last());
                    var first=(Dictionary<string,object>)((System.Collections.ArrayList)result["items"])[0];
                    test["item"]=first["id"];vault.Handle("authRemove",test);
                    Assert(Directory.GetFiles(secure,"*.dat").Length==1,"removal");
                }finally{foreach(string f in files)File.Delete(f);}
                var auth=typeof(MailService).Assembly.GetType("AuthCodes");
                Assert(auth!=null,"Missing authenticator");
                var calc=auth.GetMethod("Generate",BindingFlags.NonPublic|BindingFlags.Static);
                var seed="GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
                Assert((string)calc.Invoke(null,new object[]{seed,59L,8,30,"SHA1"})=="94287082","RFC 6238 test");
                Assert((string)calc.Invoke(null,new object[]{seed,1111111109L,6,30,"SHA1"})=="081804","leading zero");
                Assert((string)calc.Invoke(null,new object[]{seed,2000000000L,8,30,"SHA1"})=="69279037","RFC 6238 later time");
                var parse=auth.GetMethod("FindCode",BindingFlags.NonPublic|BindingFlags.Static);
                Assert((string)parse.Invoke(null,new object[]{"Your verification code is 049225."})=="049225","English leading zero");
                Assert((string)parse.Invoke(null,new object[]{"您的验证码为：347921，5分钟内有效"})=="347921","Chinese");
                Assert(String.IsNullOrEmpty((string)parse.Invoke(null,new object[]{"Your order number 234012 has shipped"})),"false positive");
            }
            Directory.Delete(Path.Combine(dir,"Mail"));Directory.Delete(Path.Combine(dir,"Authenticator"));Directory.Delete(dir);
            Console.WriteLine("OK");return 0;
        }catch(Exception e){Console.Error.WriteLine(e);return 1;}
    }
}
