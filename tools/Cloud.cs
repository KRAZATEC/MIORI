using System;
using System.IO;
using System.Net;
using System.Text;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using System.Collections.Generic;

static class Cloud {
 static JavaScriptSerializer json=new JavaScriptSerializer();
 public class Request {public string jpeg {get;set;} public string model {get;set;} public Message[] messages {get;set;}}
 public class Message {public string role {get;set;} public string content {get;set;}}
 public class Reply {public Choice[] choices {get;set;} public object error {get;set;}}
 public class Choice {public Message delta {get;set;}}
 static string Model(string alias){
   switch(alias){
     case "@vision":return "nvidia/nemotron-3.5-super-vl:free";
     case "@groq":return "llama-3.1-8b-instant";
     case "@nemotron":return "nvidia/nemotron-3.5-lightning:free";
     case "@ultra":return "nvidia/nemotron-3-ultra-550b-a55b:free";
     default:throw new InvalidDataException();
   }
 }
 static bool Parse(TextReader reader,Action<string> emit){
   string line;int size=0;bool any=false;
   while((line=reader.ReadLine())!=null && (size+=line.Length)<2097152){
     if(!line.StartsWith("data:",StringComparison.Ordinal))continue;
     string data=line.Substring(5).Trim();
     if(data=="[DONE]")return any;
     var reply=json.Deserialize<Reply>(data);
     if(reply.error!=null)return false;
     if(reply.choices==null || reply.choices.Length==0)continue;
     var d=reply.choices[0].delta;
     if(d!=null&&!String.IsNullOrEmpty(d.content)){emit(d.content);any=true;}
   }
   return false;
 }
 public static int Test(){
   string output="";
   var sample=": keepalive\ndata: {\"choices\":[{\"delta\":{\"content\":\"hello\"}}]}\n\ndata: [DONE]\n";
   if(!Parse(new StringReader(sample),s=>output+=s)||output!="hello"||Parse(new StringReader("data: [DONE]"),s=>{})||!Model("@nemotron").EndsWith(":free")||!Model("@ultra").EndsWith(":free"))return 8;
   try{Model("other");return 8;}catch(InvalidDataException){}
   Console.WriteLine("Cloud stream and model checks passed");return 0;
 }
 public static int Run(string text){
   var request=json.Deserialize<Request>(text);
   var model=Model(request.model);
   bool groq=request.model=="@groq";
   string name=groq?"Groq":"OpenRouter";
   string env=groq?"GROQ_API_KEY":"OPENROUTER_API_KEY";
   var key=Environment.GetEnvironmentVariable(env);
   var messages=request.messages;
   using(var form=new Form{Text="MIORI  /  Send online to "+name+"?",Width=600,Height=460,StartPosition=FormStartPosition.CenterScreen,TopMost=true}){
     var summary=new Label{Left=18,Top=16,Width=545,Height=48,Text=name+"  /  "+model+"\r\nReview all text below. Provider data policies and usage limits apply."};
     var preview=new TextBox{Left=18,Top=66,Width=540,Height=215,ReadOnly=true,Multiline=true,ScrollBars=ScrollBars.Vertical};
     foreach(var m in messages)preview.AppendText(m.role.ToUpperInvariant()+"\r\n"+m.content+"\r\n\r\n");
     if(request.jpeg!=null){if(request.model!="@vision"||request.jpeg.Length>1450000)return 13;preview.Width=305;var picture=new PictureBox{Left=330,Top=66,Width=226,Height=215,SizeMode=PictureBoxSizeMode.Zoom};using(var source=new MemoryStream(Convert.FromBase64String(request.jpeg)))using(var decoded=System.Drawing.Image.FromStream(source,true,true)){if(decoded.Width>1440||decoded.Height>1440)return 13;picture.Image=new System.Drawing.Bitmap(decoded);}form.Controls.Add(picture);summary.Text+=" One image included.";}
     preview.Select(0,0);preview.ScrollToCaret();
     var label=new Label{Left=18,Top=294,Width=540,Text=String.IsNullOrWhiteSpace(key)?"Enter a one-time API key or configure "+env+" before launch.":"Using "+env+" from the environment."};
     var input=new TextBox{Left=18,Top=318,Width=540,UseSystemPasswordChar=true,Visible=String.IsNullOrWhiteSpace(key),MaxLength=512};
     var send=new Button{Left=418,Top=365,Width=140,Height=32,Text="Send to "+name,DialogResult=DialogResult.OK};
     var cancel=new Button{Left=310,Top=365,Width=98,Height=32,Text="Cancel",DialogResult=DialogResult.Cancel};
     form.Controls.AddRange(new Control[]{summary,preview,label,input,send,cancel});form.CancelButton=cancel;
     if(form.ShowDialog()!=DialogResult.OK)return 10;
     if(String.IsNullOrWhiteSpace(key))key=input.Text;
   }
   if(String.IsNullOrWhiteSpace(key))return 11;
   ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
   var http=(HttpWebRequest)WebRequest.Create(groq?"https://api.groq.com/openai/v1/chat/completions":"https://openrouter.ai/api/v1/chat/completions");
   http.AllowAutoRedirect=false;http.Method="POST";http.ContentType="application/json";http.Timeout=90000;http.ReadWriteTimeout=60000;
   http.Headers["Authorization"]="Bearer "+key.Trim();
   var outgoing=new List<object>(messages);if(request.jpeg!=null){int last=messages.Length-1;outgoing[last]=new {role="user",content=new object[]{new {type="text",text=messages[last].content},new {type="image_url",image_url=new {url="data:image/jpeg;base64,"+request.jpeg}}}};}
   byte[] body=Encoding.UTF8.GetBytes(json.Serialize(new {model,messages=outgoing,stream=true,max_tokens=2048}));
   try{
     using(var stream=http.GetRequestStream())stream.Write(body,0,body.Length);
     using(var response=http.GetResponse())
     using(var reader=new StreamReader(response.GetResponseStream(),Encoding.UTF8))
       return Parse(reader,s=>{Console.WriteLine(json.Serialize(s));Console.Out.Flush();})?0:14;
   }catch(WebException ex){
     var response=ex.Response as HttpWebResponse;
     if(response==null)return 15;
     using(response){int status=(int)response.StatusCode;return status==401||status==403?11:status==429||status==402?12:13;}
   }
 }
}
