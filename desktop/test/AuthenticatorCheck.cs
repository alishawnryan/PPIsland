using System;
using System.Collections.Generic;
using System.Text;
using System.Web.Script.Serialization;

class AuthenticatorCheck {
    static void Main(){
        Console.InputEncoding=new UTF8Encoding(false);
        Console.OutputEncoding=new UTF8Encoding(false);
        var json=new JavaScriptSerializer();
        object reply=null;
        var auth=new AuthCodes(AppDomain.CurrentDomain.BaseDirectory,m=>reply=m);
        string line;
        while((line=Console.ReadLine())!=null){
            var msg=json.Deserialize<Dictionary<string,object>>(line);
            reply=null;
            bool handled=auth.Handle((string)msg["type"],msg);
            Console.WriteLine(json.Serialize(reply??new{handled}));
        }
    }
}
