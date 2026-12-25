using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Linq;
using System.IO;
using System.Threading;
using System.Diagnostics;
using System.Web.Script.Serialization;
using System.Collections.Generic;
using System.Speech.Synthesis;
using System.Speech.AudioFormat;

partial class MioriNative {
 const string lib="libvosk.dll";
 [DllImport(lib,CallingConvention=CallingConvention.Cdecl)]static extern IntPtr vosk_model_new(byte[] path);
 [DllImport(lib,CallingConvention=CallingConvention.Cdecl)]static extern void vosk_model_free(IntPtr model);
 [DllImport(lib,CallingConvention=CallingConvention.Cdecl)]static extern IntPtr vosk_recognizer_new_grm(IntPtr model,float rate,string grammar);
 [DllImport(lib,CallingConvention=CallingConvention.Cdecl)]static extern void vosk_recognizer_free(IntPtr r);
 [DllImport(lib,CallingConvention=CallingConvention.Cdecl)]static extern void vosk_recognizer_set_words(IntPtr r,int enable);
 [DllImport(lib,CallingConvention=CallingConvention.Cdecl)]static extern int vosk_recognizer_accept_waveform(IntPtr r,byte[] data,int length);
 [DllImport(lib,CallingConvention=CallingConvention.Cdecl)]static extern IntPtr vosk_recognizer_final_result(IntPtr r);
 [DllImport(lib,CallingConvention=CallingConvention.Cdecl)]static extern IntPtr vosk_recognizer_result(IntPtr r);
 [DllImport(lib,CallingConvention=CallingConvention.Cdecl)]static extern void vosk_set_log_level(int level);
 [StructLayout(LayoutKind.Sequential,Pack=2)]struct Format{public ushort tag,channels;public uint rate,bytes;public ushort align,bits,extra;}
 [StructLayout(LayoutKind.Sequential)]struct Header{public IntPtr data;public uint size,recorded;public UIntPtr user;public uint flags,loops;public IntPtr next,reserved;}
 [DllImport("winmm.dll")]static extern uint waveInOpen(out IntPtr handle,uint id,ref Format fmt,IntPtr callback,IntPtr user,uint flags);
 [DllImport("winmm.dll")]static extern uint waveInPrepareHeader(IntPtr h,IntPtr p,int size);
 [DllImport("winmm.dll")]static extern uint waveInUnprepareHeader(IntPtr h,IntPtr p,int size);
 [DllImport("winmm.dll")]static extern uint waveInAddBuffer(IntPtr h,IntPtr p,int size);
 [DllImport("winmm.dll")]static extern uint waveInStart(IntPtr h);
 [DllImport("winmm.dll")]static extern uint waveInReset(IntPtr h);
 [DllImport("winmm.dll")]static extern uint waveInClose(IntPtr h);
 static readonly string[] sounds={"hey me or e","hey me or he","hey me or we","hey me or","hey me ore e","hey me already","hey me ori","hey me worry","hey assistant"};
 static readonly JavaScriptSerializer json=new JavaScriptSerializer();
 static IntPtr Decoder(IntPtr model){
  string grammar=json.Serialize(sounds.Concat(intents).Concat(new[]{"[unk]","good morning","hey there","hello world","thank you","hey mary","how are you","hey siri"}).ToArray());
  var r=vosk_recognizer_new_grm(model,16000,grammar);
  if(r==IntPtr.Zero)throw new InvalidOperationException();
  vosk_recognizer_set_words(r,1);return r;
 }
 static void Decode(Session s,IntPtr result,bool test){
  var data=json.Deserialize<Dictionary<string,object>>(Marshal.PtrToStringAnsi(result));
  var text=(string)data["text"];
  if(!data.ContainsKey("result"))return;
  var words=((System.Collections.IEnumerable)data["result"]).Cast<Dictionary<string,object>>().ToArray();
  if(words.Length==0)return;
  double score=words.Average(a=>Convert.ToDouble(a["conf"]));
  if(test)Console.Write(" ["+text+" "+score.ToString("F2")+"] ");
  if(score<.65||text.Contains("[unk]"))return;
  var hit=sounds.OrderByDescending(x=>x.Length).FirstOrDefault(x=>text==x||text.StartsWith(x+" "));
  if(hit!=null&&Convert.ToDouble(words[0]["conf"])>=.55){
    if(!s.awake){s.awake=true;s.end=s.clock.Elapsed.TotalSeconds+10;if(!test){Console.WriteLine("awake");Console.WriteLine("ready");Console.Out.Flush();}}
    text=text.Substring(hit.Length).Trim();
  }
  if(s.awake&&intents.Contains(text))s.command=text;
 }
 static bool Feed(Session s,IntPtr decoder,byte[] data,int n,bool test){
    var status=vosk_recognizer_accept_waveform(decoder,data,n);
    if(status==1)Decode(s,vosk_recognizer_result(decoder),test);
    return status>=0;
 }
 static int Vosk(bool test,string device){
  vosk_set_log_level(-1);
  var path=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"english");
  var model=vosk_model_new(Encoding.UTF8.GetBytes(path+"\0"));
  if(model==IntPtr.Zero)return 13;
  try{
    if(test){
     int failures=0,cases=0;
     using(var speaker=new SpeechSynthesizer()){
     foreach(var voice in speaker.GetInstalledVoices().Where(v=>v.Enabled&&v.VoiceInfo.Culture.TwoLetterISOLanguageName=="en")){
      speaker.SelectVoice(voice.VoiceInfo.Name);
      foreach(var phrase in new[]{"Hey Miori","Hey Miori list today","Hey Miori|list today","Hey assistant list reminders","List today","Hello world","Hey Mary","How are you"}){
        var r=Decoder(model);
        try{
          using(var b=new MemoryStream()){
           speaker.SetOutputToAudioStream(b,new SpeechAudioFormatInfo(16000,AudioBitsPerSample.Sixteen,AudioChannel.Mono));
           var s=new Session();cases++;
           foreach(var part in phrase.Split('|')){
             var start=(int)b.Length;speaker.Speak(part);var bytes=b.ToArray();
             for(int pos=start;pos<bytes.Length+48000;pos+=3200){
               var block=new byte[3200];if(pos<bytes.Length)Array.Copy(bytes,pos,block,0,Math.Min(3200,bytes.Length-pos));
               if(!Feed(s,r,block,block.Length,true))return 13;
             }
           }
           speaker.SetOutputToNull();
           Decode(s,vosk_recognizer_final_result(r),true);
           bool expected=phrase.StartsWith("Hey Miori")||phrase.StartsWith("Hey assistant");
           bool ok=s.awake==expected&&s.command==intents.FirstOrDefault(i=>expected&&phrase.EndsWith(i));
           Console.WriteLine(phrase+" matched expectation "+ok);if(!ok)failures++;
          }
        }finally{vosk_recognizer_free(r);}
      }
     }}
     return cases>0&&failures==0?0:8;
    }
    var decoder=Decoder(model);
    try{return Record(decoder,device);}finally{vosk_recognizer_free(decoder);}
  }finally{vosk_model_free(model);}
 }
 [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]struct Caps{
  public ushort m,p;public uint version;[MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)]public string name;
  public uint formats;public ushort channels,reserved;
 }
 [DllImport("winmm.dll")]static extern uint waveInGetNumDevs();
 [DllImport("winmm.dll",CharSet=CharSet.Unicode)]static extern uint waveInGetDevCapsW(UIntPtr id,out Caps caps,int size);
 static int Inputs(){
  var names=new List<string>();
  for(uint i=0;i<waveInGetNumDevs();i++){Caps c;names.Add(waveInGetDevCapsW((UIntPtr)i,out c,Marshal.SizeOf(typeof(Caps)))==0?c.name:"Input "+i);}
  Console.Write(json.Serialize(names));return 0;
 }
 static int Record(IntPtr decoder,string device){
  IntPtr h;
  var fmt=new Format{tag=1,channels=1,rate=16000,bytes=32000,align=2,bits=16};
  uint id=uint.MaxValue;
  if(device!=""&&(!uint.TryParse(device,out id)||id>=waveInGetNumDevs()))return 14;
  if(waveInOpen(out h,id,ref fmt,IntPtr.Zero,IntPtr.Zero,0)!=0)return 14;
  int size=Marshal.SizeOf(typeof(Header));var buffers=new List<IntPtr>();
  var data=new byte[3200];
  try{
   for(int i=0;i<12;i++){
     var p=Marshal.AllocHGlobal(size);buffers.Add(p);
     Marshal.StructureToPtr(new Header{data=Marshal.AllocHGlobal(3200),size=3200},p,false);
     if(waveInPrepareHeader(h,p,size)!=0||waveInAddBuffer(h,p,size)!=0)return 14;
   }
   if(waveInStart(h)!=0)return 14;
   var s=new Session();int index=0;
   Console.WriteLine("waiting");Console.Out.Flush();
   while(s.clock.Elapsed.TotalSeconds<s.end){
    var p=buffers[index%buffers.Count];var header=(Header)Marshal.PtrToStructure(p,typeof(Header));
    if((header.flags&1)==0){Thread.Sleep(15);continue;}
    int n=(int)header.recorded;
    Marshal.Copy(header.data,data,0,n);
    if(waveInAddBuffer(h,p,size)!=0)return 14;
    int peak=0;
    for(int k=0;k+1<n;k+=2)peak=Math.Max(peak,Math.Abs((int)BitConverter.ToInt16(data,k)));
    s.peak=Math.Max(s.peak,peak);
    if(index++%2==0){Console.WriteLine("level "+Math.Min(100,peak/125));Console.Out.Flush();}
    if(!Feed(s,decoder,data,n,false))return 13;
    if(s.command!=null)break;
   }
   if(s.command==null)Decode(s,vosk_recognizer_final_result(decoder),false);
   if(s.command==null)return s.peak<140?6:s.awake?7:8;
   Console.WriteLine("text "+(s.command=="focus twenty five"?"focus 25":s.command));return 0;
  }finally{
   waveInReset(h);
   foreach(var p in buffers){waveInUnprepareHeader(h,p,size);Marshal.FreeHGlobal(Marshal.ReadIntPtr(p));Marshal.FreeHGlobal(p);}
   waveInClose(h);
  }
 }
}

