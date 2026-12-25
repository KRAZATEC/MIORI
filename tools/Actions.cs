using System;
using System.IO;
using System.Text;
using System.Linq;
using System.Windows.Forms;
using System.Net;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Collections.Generic;

static class Actions {
 static readonly Regex Repo=new Regex(@"^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}/[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,99}\z");
 static bool Safe(FileInfo f){
  return f.Exists && (f.Attributes&FileAttributes.ReparsePoint)==0 && Regex.IsMatch(f.Name,@"^Miori-\d{8}-\d{6}-[a-f0-9]{8}\.txt\z");
 }
 static int Issues(string repo,bool test){
  bool authenticated=repo.StartsWith("private:",StringComparison.Ordinal);
  if(authenticated)repo=repo.Substring(8);
  if(!Repo.IsMatch(repo)||repo.Contains(".."))return 11;
  if(!test&&!authenticated&&!MioriNative.Confirm("Fetch up to 10 public issues and pull requests from github.com/"+repo+"?\nGitHub receives this repository name and your IP. No login or profile data."))return 3;
  ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;var request=(HttpWebRequest)WebRequest.Create("https://api.github.com/repos/"+repo+"/issues?state=open&per_page=10");
  request.AllowAutoRedirect=false;request.Timeout=20000;request.ReadWriteTimeout=10000;
  request.UserAgent="MIORI-Desktop/0.5";
  if(authenticated){
   using(var dialog=new Form{Text="MIORI · Read GitHub issues once",Width=540,Height=255,StartPosition=FormStartPosition.CenterScreen,FormBorderStyle=FormBorderStyle.FixedDialog,MaximizeBox=false,MinimizeBox=false}){
    var label=new Label{Left=16,Top=15,Width=490,Height=90,Text="Read up to ten issues and pull requests from "+repo+"?\nOnly api.github.com receives the repository name and token.\nUse a read-only fine-grained token for this repository. MIORI does not save it. Titles will be shown in Mission Control."};
    var field=new TextBox{Left=16,Top=110,Width=480,UseSystemPasswordChar=true,MaxLength=255};
    var cancel=new Button{Left=390,Top=155,Width=105,Text="Cancel",DialogResult=DialogResult.Cancel};
    var accept=new Button{Left=250,Top=155,Width=130,Text="Read once",DialogResult=DialogResult.OK};
    dialog.CancelButton=cancel;
    dialog.Controls.AddRange(new Control[]{label,field,cancel,accept});
    if(dialog.ShowDialog()!=DialogResult.OK)return 3;
    if(!Regex.IsMatch(field.Text,"^github_pat_[a-zA-Z0-9_]{12,240}$"))return 11;
    request.Headers[HttpRequestHeader.Authorization]="Bearer "+field.Text;
    field.Clear();
   }
  }
  using(var response=(HttpWebResponse)request.GetResponse()){
   if(response.StatusCode!=HttpStatusCode.OK)return 11;
   using(var input=new StreamReader(response.GetResponseStream())){
    var data=new char[524289];int length=input.ReadBlock(data,0,data.Length);
    if(length==data.Length)return 11;
    var items=new JavaScriptSerializer().Deserialize<Dictionary<string,object>[]>(new string(data,0,length));
    var result=items.Take(10).Select(x=>new{number=Convert.ToInt32(x["number"]),title=new string(((string)x["title"]).Take(160).ToArray()),pr=x.ContainsKey("pull_request")}).ToArray();
    if(test)Console.Write("Public records "+result.Length);
    else Console.Write(new JavaScriptSerializer().Serialize(result));
    return 0;
   }
  }
 }
 static string Archive(string root){
   var path=Path.Combine(root,"Archive");
   if(Directory.Exists(path)&&(File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)throw new IOException();
   return path;
 }
 public static int Run(string action,string text){
   if(action=="github")return Issues(text,false);
   if(action=="github-test")return Issues("python/cpython",true);
   var dir=MioriNative.Reports();
   if(action=="calendar"||action=="briefing"||action=="mail_draft"){
     bool calendar=action=="calendar",mail=action=="mail_draft";
     if(calendar&&(!text.StartsWith("BEGIN:VCALENDAR\r\n")||!text.EndsWith("END:VCALENDAR\r\n")||Regex.IsMatch(text,@"(?im)^(?!BEGIN:(VCALENDAR|VEVENT)\r?$|END:(VCALENDAR|VEVENT)\r?$|VERSION:|PRODID:|DTSTART:|DTEND:|DTSTAMP:|SUMMARY:|UID:| ).+")))return 11;
     var path=Path.Combine(dir,"Miori-"+DateTime.Now.ToString("yyyyMMdd-HHmmss")+"-"+Guid.NewGuid().ToString("N").Substring(0,8)+(calendar?".ics":mail?".eml":".txt"));
     if(!MioriNative.Confirm("Create this reviewed "+(calendar?"calendar":mail?"unsent email draft":"briefing")+" file and verify the contents?\n"+path+"\n"+text.Length+" characters. No upload."))return 3;
     Directory.CreateDirectory(dir);
     if(dir!=MioriNative.Reports())return 2;
     if(mail)text="X-Unsent: 1\r\nSubject: MIORI draft\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"+Convert.ToBase64String(Encoding.UTF8.GetBytes(text),Base64FormattingOptions.InsertLineBreaks)+"\r\n";
     var bytes=Encoding.UTF8.GetBytes(text);
     using(var output=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None)){output.Write(bytes,0,bytes.Length);}
     if(File.ReadAllText(path)!=text)return 2;
     Console.Write("Verified "+path);return 0;
   }
   if(!Directory.Exists(dir))return 4;
   if(action=="inventory"){
     if(!MioriNative.Confirm("List up to 40 MIORI text report names in "+dir+"?"))return 3;
     Console.Write(new JavaScriptSerializer().Serialize(new DirectoryInfo(dir).EnumerateFiles("Miori-*.txt").Where(Safe).Take(40).Select(f=>f.Name).ToArray()));return 0;
   }
   if(action!="archive"||Path.GetFileName(text)!=text)return 11;
   var source=new FileInfo(Path.Combine(dir,text));
   if(!Safe(source))return 11;
   var dest=Path.Combine(Archive(dir),text);
   if(!MioriNative.Confirm("Move this report into Archive? No overwrite. Undo manually in Explorer.\n"+source.FullName+"\n→ "+dest))return 3;
   Directory.CreateDirectory(Archive(MioriNative.Reports()));
   source.Refresh();
   if(dir!=MioriNative.Reports()||dest!=Path.Combine(Archive(dir),text)||!Safe(source))return 11;
   File.Move(source.FullName,dest);
   if(!File.Exists(dest)||File.Exists(source.FullName))return 2;
   Console.Write("Archived "+text);return 0;
 }
}

