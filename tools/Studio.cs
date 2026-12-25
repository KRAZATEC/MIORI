using System;
using System.Net.WebSockets;
using System.Threading;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;
using System.Collections.Generic;

static class Studio {
 static JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=65536,RecursionLimit=12};
 static Dictionary<string,object> Call(ClientWebSocket ws,string name,object data,int ms=3000){
   var id=Guid.NewGuid().ToString("N");
   var payload=new {apiName="VTubeStudioPublicAPI",apiVersion="1.0",requestID=id,messageType=name+"Request",data};
   using(var timeout=new CancellationTokenSource(ms))
   using(var output=new MemoryStream()){
     ws.SendAsync(new ArraySegment<byte>(Encoding.UTF8.GetBytes(json.Serialize(payload))),WebSocketMessageType.Text,true,timeout.Token).Wait();
     var buf=new byte[4096];
     while(true){
       var chunk=ws.ReceiveAsync(new ArraySegment<byte>(buf),timeout.Token).Result;
       if(chunk.MessageType!=WebSocketMessageType.Text||output.Length+chunk.Count>65536)throw new InvalidDataException();
       output.Write(buf,0,chunk.Count);
       if(chunk.EndOfMessage)break;
     }
     var response=json.Deserialize<Dictionary<string,object>>(Encoding.UTF8.GetString(output.ToArray()));
     if((string)response["requestID"]!=id||(string)response["messageType"]!=name+"Response")throw new InvalidDataException();
     return (Dictionary<string,object>)response["data"];
   }
 }
 static object Param(string id,double value){return new{id,value};}
 public static int Run(){
   using(var ws=new ClientWebSocket()){
     ws.Options.Proxy=null;
     using(var timeout=new CancellationTokenSource(4000))
       ws.ConnectAsync(new Uri("ws://127.0.0.1:8001"),timeout.Token).Wait();
     const string pluginName="MIORI Desktop",pluginDeveloper="MIORI";
     var token=Call(ws,"AuthenticationToken",new{pluginName,pluginDeveloper},60000);
     var auth=Call(ws,"Authentication",new{pluginName,pluginDeveloper,authenticationToken=(string)token["authenticationToken"]});
     if(!(bool)auth["authenticated"])return 3;
     var model=Call(ws,"CurrentModel",new{});
     if(!(bool)model["modelLoaded"])return 4;
     string line;
     bool ready=false;
     var timer=System.Diagnostics.Stopwatch.StartNew();
     while((line=Console.ReadLine())!=null){
       var parts=line.Split(' ');
       var mode=parts[0];
       double t=timer.Elapsed.TotalSeconds;
       bool rest=mode=="Resting";
       double eye=rest?0:Math.Min(1,Math.Abs(t%4.3-2.15)*7);
       double angle=mode=="Thinking"?11:mode=="Listening"?-8:rest?-15:Math.Sin(t)*2;
       double mouth=mode=="Speaking"?Math.Min(100,Math.Max(0,int.Parse(parts[1])))/100.0:mode=="Reminder"?.4:0;
       var values=new[]{Param("FaceAngleZ",angle),Param("FaceAngleY",mode=="Focusing"||mode=="Reading"?-12:Math.Sin(t*1.7)*2),Param("EyeOpenLeft",eye),Param("EyeOpenRight",eye),Param("MouthOpen",mouth),Param("MouthSmile",mode=="Happy"||mode=="Waving"?1:0.25)};
       Call(ws,"InjectParameterData",new{mode="set",parameterValues=values});
       if(!ready){Console.WriteLine("ready");Console.Out.Flush();ready=true;}
     }
     return 0;
   }
 }
}
