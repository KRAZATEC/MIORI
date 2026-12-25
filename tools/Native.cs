using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Drawing;
using System.Diagnostics;
using System.Speech.Recognition;
using System.Speech.Synthesis;
using System.Threading;
using System.Windows.Forms;

partial class MioriNative {
 static System.Threading.Timer micTimeout;
 static void Tune(SpeechRecognitionEngine engine){
   engine.BabbleTimeout=TimeSpan.FromSeconds(4);
   engine.EndSilenceTimeout=TimeSpan.FromMilliseconds(750);
   engine.EndSilenceTimeoutAmbiguous=TimeSpan.FromMilliseconds(1150);
   engine.MaxAlternates=4;
 }
 static SpeechRecognitionEngine English(){
   var info=SpeechRecognitionEngine.InstalledRecognizers().FirstOrDefault(r=>r.Culture.TwoLetterISOLanguageName=="en");
   if(info==null)throw new NotSupportedException();
   return new SpeechRecognitionEngine(info);
 }
 static void Meter(SpeechRecognitionEngine engine){
   var clock=Stopwatch.StartNew();
   engine.AudioLevelUpdated+=(sender,a)=>{
    if(clock.ElapsedMilliseconds>=150){Console.WriteLine("level "+a.AudioLevel);Console.Out.Flush();clock.Restart();}
   };
 }
 static int Capture(bool commands){
   using(var e=commands?English():Recognizer()){
    if(commands){
      Tune(e);
      var g=new GrammarBuilder{Culture=e.RecognizerInfo.Culture};
      g.Append(new Choices("list today","list tasks","list projects","list reminders","focus twenty five","remind me to take a break in ten minutes"));
      e.LoadGrammar(new Grammar(g));
    }
    Meter(e);int peak=0;
    e.AudioLevelUpdated+=(sender,a)=>{peak=Math.Max(peak,a.AudioLevel);};
    e.SetInputToDefaultAudioDevice();
    Console.WriteLine("ready");Console.Out.Flush();
    var result=e.Recognize(TimeSpan.FromSeconds(7));
    if(result==null)return peak<3?6:7;
    if(result.Confidence<(commands?0.60f:0.40f))return 7;
    var text=result.Text.Trim().TrimEnd('.','!','?').Replace("\r"," ").Replace("\n"," ");
    if(text.Equals("focus twenty five",StringComparison.OrdinalIgnoreCase))text="focus 25";
    Console.Write("text "+text);
    return 0;
   }
 }
 static SpeechRecognitionEngine Recognizer(){
   var engine=new SpeechRecognitionEngine();
   Tune(engine);
   engine.LoadGrammar(new DictationGrammar());
   if(engine.RecognizerInfo.Culture.TwoLetterISOLanguageName=="en"){
      var commands=new GrammarBuilder{Culture=engine.RecognizerInfo.Culture};
      commands.Append(new Choices("list today","list tasks","list reminders","list projects","remind me to take a break in ten minutes"));
      engine.LoadGrammar(new Grammar(commands){Weight=1.0f});
   }
   return engine;
 }
 static void Talk(string text,bool test){
   using(var speaker=new SpeechSynthesizer())
   using(var buffer=new MemoryStream()){
     if(test)speaker.SetOutputToWaveStream(buffer);
     else speaker.SetOutputToDefaultAudioDevice();
     if(!test&&text.StartsWith("Zira\n")){speaker.SelectVoice("Microsoft Zira Desktop");text=text.Substring(5);}
     if(!test&&text.StartsWith("David\n")){speaker.SelectVoice("Microsoft David Desktop");text=text.Substring(6);}
     speaker.VisemeReached+=(sender,e)=>{Console.WriteLine(e.Viseme);Console.Out.Flush();};
     speaker.Speak(text);
     if(test){speaker.SetOutputToNull();if(buffer.Length<2048)throw new InvalidDataException();Console.WriteLine("WAV bytes "+buffer.Length);}
   }
 }
 public static bool Confirm(string label) {
   return MessageBox.Show(label, "MIORI • Allow once", MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2)==DialogResult.Yes;
 }
 public static string Reports() {
   var root=Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
   if(string.IsNullOrEmpty(root)||root.StartsWith(@"\\")||new DriveInfo(Path.GetPathRoot(root)).DriveType!=DriveType.Fixed)throw new IOException();
   for(var d=new DirectoryInfo(root);d!=null;d=d.Parent)if((d.Attributes&FileAttributes.ReparsePoint)!=0)throw new IOException();
   var dir=Path.Combine(root,"MIORI");
   if(Directory.Exists(dir)&&(File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0)throw new IOException();
   return dir;
 }
 [STAThread]
 static int Main(string[] args){
   Console.InputEncoding=new UTF8Encoding(false);
   Console.OutputEncoding=new UTF8Encoding(false);
   try{
     if(args[0]=="studio")return Studio.Run();
     if(args.Length==2 && (args[0]=="cloud"||args[0]=="wake"||args[0]=="listen"||args[0]=="commands")){
       var owner=Process.GetProcessById(int.Parse(args[1]));
       var watchdog=new Thread(()=>{owner.WaitForExit();Environment.Exit(9);});
       watchdog.IsBackground=true;watchdog.Start();
     }
     var text=Console.In.ReadToEnd();
     switch(args[0]){
       case "cloud":return Cloud.Run(text);case "cloud-test":return Cloud.Test();
       case "devices":
         Console.Write(SpeechRecognitionEngine.InstalledRecognizers().Count+" recognizers");
         return 0;
       case "listen":
         return Capture(false);
       case "commands":return Capture(true);
       case "wake":return text=="windows"?Wake(false):Vosk(false,text);case "inputs":return Inputs();case "acoustic-test":return Vosk(true,"");
       case "wake-test":return Wake(true);
       case "github-test":case "archive":case "inventory":case "calendar":case "github":case "briefing":case "mail_draft":
         return Actions.Run(args[0],text);
       case "mic-test":
         return MicTest();
       case "roundtrip":
         using(var memory=new MemoryStream())
         using(var synth=new SpeechSynthesizer())
         using(var engine=Recognizer()){
           synth.SetOutputToWaveStream(memory);
           synth.Speak("Remind me to take a break in ten minutes.");
           synth.SetOutputToNull();
           memory.Position=0;
           engine.SetInputToWaveStream(memory);
           var heard=engine.Recognize();
           if(heard==null)return 2;
           Console.WriteLine(heard.Text+" • confidence "+heard.Confidence);
           return heard.Text.ToLowerInvariant().Contains("take a break")?0:4;
         }
       case "sample":
         using(var recognition=Recognizer()){
            recognition.SetInputToWaveFile(args[1]);
            var result=recognition.Recognize();
            if(result==null)return 2;
            Console.WriteLine(result.Text+" • confidence "+result.Confidence);
            return 0;
         }
       case "tts-test":Talk("Your focus session is ready.",true); return 0;
       case "voices":
         using(var tts=new SpeechSynthesizer()){Console.WriteLine(String.Join(", ",tts.GetInstalledVoices().Select(v=>v.VoiceInfo.Name)));}
         return 0;
       case "speak":
         Talk(text,false);
         return 0;
       case "alert":
         using(var icon=new NotifyIcon()){
           icon.Icon=SystemIcons.Information;
           bool displayed=false;
           icon.BalloonTipShown+=(s,e)=>{displayed=true;};
           icon.Visible=true;
           icon.ShowBalloonTip(5500,"MIORI",text,ToolTipIcon.Info);
           for(int i=0;i<65;i++){Application.DoEvents();Thread.Sleep(100);}
           Console.Write(displayed?"shown":"submitted");
         }
         return 0;
       case "calculator":
         var app=Path.Combine(Environment.SystemDirectory,"calc.exe");
         if(!Confirm("Launch Windows Calculator?\n"+app))return 3;
         using(var p=Process.Start(new ProcessStartInfo(app){UseShellExecute=false})){ Console.Write("Launch requested • PID "+p.Id); }
         return 0;
       case "folder":
         var folder=Reports();
         if(!Directory.Exists(folder))return 4;
         if(!Confirm("Open this report folder?\n"+folder))return 3;
         Process.Start(new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe"),"\""+folder+"\""){UseShellExecute=false});
         Console.Write("Open requested • "+folder);
         return 0;
       case "report":
         var dir=Reports();
         var file=Path.Combine(dir,"Miori-"+DateTime.Now.ToString("yyyyMMdd-HHmmss")+"-"+Guid.NewGuid().ToString("N").Substring(0,8)+".txt");
         if(!Confirm("Save the reviewed report ("+text.Length+" characters) to\n"+file+"?"))return 3;
         Directory.CreateDirectory(dir);
         if(dir!=Reports())return 2;
         using(var stream=new FileStream(file,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
           var bytes=Encoding.UTF8.GetBytes(text);
           stream.Write(bytes,0,bytes.Length);
         }
         if(File.ReadAllText(file)!=text)return 2;
         Console.Write(file);
         return 0;
     }
   }catch(System.Net.WebException e){Console.Error.WriteLine(e.Status+" "+(e.Response==null?"":((System.Net.HttpWebResponse)e.Response).StatusCode.ToString()));return 12;}catch(UnauthorizedAccessException){return 5;}catch(NotSupportedException){return 10;}catch(Exception e){Console.Error.WriteLine(e.GetType().Name);return 2;}
   return 2;
 }
}





