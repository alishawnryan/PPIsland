using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using System.Text.RegularExpressions;
using MailKit;
using MailKit.Net.Imap;

internal sealed partial class MailService {
    internal static string FolderKind(string name,FolderAttributes flags){
        if((flags&FolderAttributes.Junk)!=0)return "junk";
        if((flags&FolderAttributes.Trash)!=0)return "trash";
        if((flags&FolderAttributes.All)!=0)return "all";
        if((flags&FolderAttributes.Inbox)!=0)return "inbox";
        switch((name??"").Split('/','\\').Last().Trim().ToLowerInvariant()){
            case "inbox":case "收件箱":return "inbox";
            case "垃圾箱":case "垃圾邮件":case "垃圾郵件":case "广告邮件":case "junk":case "junk e-mail":
            case "junk email":case "junk mail":case "spam":case "bulk mail":return "junk";
            case "已删除":case "已删除邮件":case "已刪除":case "已刪除郵件":case "废纸篓":case "回收站":
            case "deleted items":case "deleted":case "deleted messages":case "trash":case "bin":return "trash";
            case "所有邮件":case "全部邮件":case "所有郵件":case "all mail":case "all messages":return "all";
            default:return "other";
        }
    }
    static string Kind(IMailFolder f){return FolderKind(f.Name,f.Attributes);}
    static bool Selectable(IMailFolder f){
        return (f.Attributes&(FolderAttributes.NoSelect|FolderAttributes.NonExistent))==0;
    }
    internal static IList<IMailFolder> Sources(ImapClient imap,string box,CancellationToken ct){
        if(box=="inbox")return new[]{imap.Inbox};
        if(box!="all"&&box!="junk"&&box!="trash")throw new InvalidDataException();
        var list=new List<IMailFolder>{imap.Inbox};
        foreach(var ns in imap.PersonalNamespaces){
            list.AddRange(imap.GetFolders(ns,false,ct).Where(Selectable));
        }
        var folders=list.GroupBy(f=>f.FullName).Select(g=>g.First()).ToList();
        var matching=folders.Where(f=>Kind(f)==box).ToList();
        if(box!="all")return matching;
        // Some IMAP providers offer a virtual All Mail folder. Never combine
        // that virtual copy with the ordinary folders that it mirrors.
        if(matching.Count>0)return matching.Take(1).ToList();
        return folders.Where(f=>Kind(f)!="trash"&&Kind(f)!="junk").ToList();
    }
    static IMailFolder FindFolder(ImapClient client,string path,CancellationToken ct){
        if(String.IsNullOrEmpty(path)||path=="INBOX")return client.Inbox;
        var source=client.GetFolder(path,ct);
        if(source.FullName!=path||!Selectable(source))throw new InvalidDataException();
        return source;
    }
    void LoadPage(Account account,ImapClient imap,Dictionary<string,object> msg,CancellationToken ct){
        string id=account.login.id,box=Value(msg,"box"),path=Value(msg,"folder");
        int end;uint validity;
        if(!Int32.TryParse(Value(msg,"end"),out end))end=0;
        bool more=end>0;
        var sources=more?new[]{FindFolder(imap,path,ct)}:Sources(imap,box,ct);
        int failed=0;
        foreach(var f in sources){
            ct.ThrowIfCancellationRequested();
            try{
                f.Open(FolderAccess.ReadOnly,ct);
                if(more&&(!UInt32.TryParse(Value(msg,"validity"),out validity)||validity!=f.UidValidity))throw new InvalidDataException();
                var batch=Page(f,id,box,0,0,end,ct);
                ct.ThrowIfCancellationRequested();
                send(batch);
            }catch(ImapCommandException){failed++;}
            catch(FolderNotFoundException){failed++;}
        }
        string note=sources.Count==0?"此邮箱没有通过 IMAP 提供该文件夹。":failed>0?"部分文件夹暂时无法读取，请刷新重试。":"";
        send(new{type="mailDone",account=id,box,note});
    }
    // The cursor is separate from credentials and message data. A first
    // successful sync establishes a baseline without flooding the desktop.
    string CursorPath(Account a){return Path.Combine(folder,a.login.id+".cursor");}
    void RestoreCursor(Account a){
        try{
            string path=CursorPath(a);if(!File.Exists(path))return;
            var values=File.ReadAllText(path).Split(':');
            uint validity,last;
            if(values.Length==2&&UInt32.TryParse(values[0],out validity)&&UInt32.TryParse(values[1],out last)){
                a.validity=validity;a.last=last;
            }
        }catch(IOException){}catch(UnauthorizedAccessException){}
    }
    void CommitCursor(Account a,uint validity,uint last){
        if(a.validity==validity&&a.last==last)return;
        a.validity=validity;a.last=last;
        var path=CursorPath(a);
        try{
            File.WriteAllText(path+".tmp",validity+":"+last);
            if(File.Exists(path))File.Replace(path+".tmp",path,null);else File.Move(path+".tmp",path);
        }catch(IOException){}catch(UnauthorizedAccessException){}
    }
    internal static object LatestCode(IMailFolder inbox,string request,CancellationToken token){
        long now=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        if(inbox.Count>0){
            var recent=inbox.Fetch(Math.Max(0,inbox.Count-15),-1,MessageSummaryItems.UniqueId|MessageSummaryItems.InternalDate|MessageSummaryItems.Envelope,token);
            int checkedBodies=0;
            foreach(var item in recent.OrderByDescending(x=>x.UniqueId.Id)){
                if(item.Envelope==null||!item.UniqueId.IsValid||item.InternalDate==null)continue;
                long stamp=item.InternalDate.Value.ToUnixTimeMilliseconds();
                if(stamp<now-600000||stamp>now+60000)continue;
                string subject=Clean(item.Envelope.Subject,400);
                string code=AuthCodes.FindCode(subject);
                bool possible=AuthCodes.VerificationSubject(subject);
                if(code==null&&checkedBodies<5&&(possible||Regex.IsMatch(subject,@"登录|验证|認證|verify|sign[\s-]?in|log[\s-]?in|confirm|access code",RegexOptions.IgnoreCase))){
                    checkedBodies++;
                    var text=ReadBody(inbox,item.UniqueId,token);
                    code=AuthCodes.FindCode(text);
                    if(code==null&&possible){
                        var digits=Regex.Matches(text,@"(?<![\w-])\d{4,8}(?![\w-])");
                        if(digits.Count==1)code=digits[0].Value;
                    }
                }
                if(String.IsNullOrEmpty(code))continue;
                string sender=Clean(item.Envelope.From.Mailboxes.Select(x=>x.Address).FirstOrDefault(),254);
                return new{type="authResult",request,items=new[]{new{code,label=sender,stamp,expires=stamp+600000}}};
            }
        }
        return new{type="authResult",request,message="最近 10 分钟的收件箱中未找到验证码。"};
    }
}
