using System;
using System.IO;
using System.Linq;
using System.Speech.Recognition;
using System.Speech.Synthesis;
using System.Threading;
using System.Diagnostics;
using System.Windows.Forms;
using System.Drawing;

partial class MioriNative {
 static readonly string[] phrases={"hey miori","hey me or ee","hey me ori","hey miyori","hey me oh ree","hey me or he","hey assistant"};
 static readonly string[] intents={"list today","list tasks","list projects","list reminders","focus twenty five","remind me to take a break in ten minutes"};
 static SpeechRecognitionEngine WakeEngine(){
   var e=English();
   Tune(e);
   var g=new GrammarBuilder{Culture=e.RecognizerInfo.Culture};
   g.Append(new Choices(phrases));
   g.Append(new Choices(intents),0,1);
   var cmd=new GrammarBuilder{Culture=e.RecognizerInfo.Culture};
   cmd.Append(new Choices(intents));
   e.LoadGrammar(new Grammar(g){Name="wake"});
   e.LoadGrammar(new Grammar(cmd){Name="followup"});
   e.EndSilenceTimeout=TimeSpan.FromMilliseconds(470);
   e.EndSilenceTimeoutAmbiguous=TimeSpan.FromMilliseconds(900);
   e.InitialSilenceTimeout=TimeSpan.Zero;
   e.BabbleTimeout=TimeSpan.Zero;
   return e;
 }
 class Session {
   public bool awake;
   public string command;
   public int peak;
   public bool detected;
   public int attempts;
   public readonly Stopwatch clock=Stopwatch.StartNew();
   public double end=55;
   public void Handle(RecognitionResult result){
     if(result==null||command!=null||clock.Elapsed.TotalSeconds>end)return;
     attempts++;
     string words=result.Text.ToLowerInvariant().Trim();
     string match=phrases.FirstOrDefault(s=>words==s||words.StartsWith(s+" "));
     if(match!=null){
       string tail=words.Substring(match.Length).Trim();
       if(result.Confidence<(tail.Length>0?.43f:.55f))return;
       if(!awake){awake=true;end=clock.Elapsed.TotalSeconds+9;}
       if(intents.Contains(tail))command=tail;
     }else if(awake&&result.Confidence>=.53f&&intents.Contains(words))command=words;
   }
 }
 static int Wake(bool fixture){
   using(var e=WakeEngine()){
     if(fixture){
       int failed=0;
       using(var t=new SpeechSynthesizer()){
        foreach(var voice in t.GetInstalledVoices().Where(v=>v.Enabled&&v.VoiceInfo.Culture.TwoLetterISOLanguageName=="en")){
         t.SelectVoice(voice.VoiceInfo.Name);
         foreach(var phrase in new[]{"List today","Set a timer","Hey Miori","Hey assistant","Hey Miori list today","Hey assistant list reminders","Hey Miori focus twenty five"}){
          using(var b=new MemoryStream()){
           t.SetOutputToWaveStream(b);t.Speak(phrase);t.SetOutputToNull();b.Position=0;
           e.SetInputToWaveStream(b);
           var session=new Session();
           var heard=e.Recognize();session.Handle(heard);
           bool expected=phrase.StartsWith("Hey");
           var tail=intents.FirstOrDefault(i=>expected&&phrase.EndsWith(i));
           bool ok=session.awake==expected&&session.command==tail;
           Console.WriteLine(voice.VoiceInfo.Name+" "+phrase+" "+ok+" "+(heard==null?0:heard.Confidence));
           e.SetInputToNull();
           if(!ok)failed++;
          }
         }
        }
       }
       return failed==0?0:8;
     }
     Meter(e);
     var s=new Session();
     e.SetInputToDefaultAudioDevice();
     e.AudioLevelUpdated+=(sender,a)=>s.peak=Math.Max(s.peak,a.AudioLevel);
     e.SpeechRecognized+=(sender,a)=>{lock(s){bool was=s.awake;s.Handle(a.Result);
        if(s.awake&&!was){Console.WriteLine("awake");Console.WriteLine("ready");Console.Out.Flush();}
     }};
     s.clock.Restart();
     e.RecognizeAsync(RecognizeMode.Multiple);
     while(true){lock(s){if(s.command!=null||s.clock.Elapsed.TotalSeconds>s.end)break;}Thread.Sleep(50);}
     e.RecognizeAsyncCancel();
     if(s.command==null)return s.peak<3?6:s.awake?7:8;
     Console.WriteLine("text "+(s.command=="focus twenty five"?"focus 25":s.command));return 0;
   }
 }
 static int MicTest(){
   using(var e=WakeEngine())
   using(var window=new Form()){
    var session=new Session();
    window.StartPosition=FormStartPosition.CenterScreen;window.TopMost=true;
    window.Text="MIORI · Local wake check";window.ClientSize=new Size(565,172);
    window.BackColor=Color.FromArgb(27,24,44);
    var label=new Label{ForeColor=Color.Lavender,Dock=DockStyle.Fill,TextAlign=ContentAlignment.MiddleCenter,Font=new Font("Segoe UI",14)};
    var bar=new ProgressBar{Dock=DockStyle.Bottom,Height=16,Maximum=100};
    window.Controls.Add(label);window.Controls.Add(bar);
    var timer=new System.Windows.Forms.Timer{Interval=100};
    var countdown=Stopwatch.StartNew();
    bool listening=false;int level=0;
    e.SpeechDetected+=(sender,a)=>session.detected=true;
    e.AudioLevelUpdated+=(sender,a)=>{level=a.AudioLevel;session.peak=Math.Max(level,session.peak);};
    e.SpeechRecognized+=(sender,a)=>session.Handle(a.Result);
    timer.Tick+=(sender,a)=>{
      if(!listening&&countdown.Elapsed.TotalSeconds>=5){
        e.SetInputToDefaultAudioDevice();
        session.clock.Restart();listening=true;
        micTimeout=new System.Threading.Timer(_=>Environment.Exit(6),null,11900,Timeout.Infinite);
        e.RecognizeAsync(RecognizeMode.Multiple);
      }
      bar.Value=Math.Min(100,level);
      string state=!listening?"Starting in "+Math.Ceiling(5-countdown.Elapsed.TotalSeconds):session.awake?"Wake matched · say list today":"Listening · "+Math.Ceiling(11-session.clock.Elapsed.TotalSeconds)+" s";
      label.Text=state+"\nSay “Hey Miori, list today”\nClose to stop. No audio is saved.";
      if(listening&&(session.clock.Elapsed.TotalSeconds>=11||session.command!=null)){timer.Stop();window.Close();}
    };
    timer.Start();Application.Run(window);timer.Stop();
    if(listening)e.RecognizeAsyncCancel();
    Console.WriteLine("Detected="+session.detected+" peak="+session.peak+" recognized="+session.attempts+" wake="+session.awake+" commandMatch="+(session.command=="list today"));
    return session.command=="list today"?0:8;
   }
 }
}
