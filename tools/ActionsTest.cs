using System;
using System.IO;
using System.Linq;
class MioriNative {
 static string dir=Path.Combine(Path.GetTempPath(),"miori-fixture-"+Guid.NewGuid().ToString("N"));
 static bool accept;
 public static string Reports(){return dir;}
 public static bool Confirm(string msg){return accept;}
 static void Check(bool ok){if(!ok)throw new Exception("Failed file operation check");}
 static void Main(){
   Check(Actions.Run("briefing","Test")==3 && !Directory.Exists(dir));
   Check(Actions.Run("mail_draft","Test")==3 && !Directory.Exists(dir));
   accept=true;
   Check(Actions.Run("briefing","Test")==0);
   var path=Directory.GetFiles(dir).Single();
   Check(File.ReadAllText(path)=="Test");
   Check(Actions.Run("inventory","")==0);
   Check(Actions.Run("archive",@"..\bad.txt")==11);
   Check(Actions.Run("archive",Path.GetFileName(path))==0);
   var moved=Path.Combine(dir,"Archive",Path.GetFileName(path));
   Check(!File.Exists(path)&&File.ReadAllText(moved)=="Test");
   Check(Actions.Run("archive",Path.GetFileName(path))==11);
   Check(Actions.Run("github","example/../bad")==11); Check(Actions.Run("github","private:example/../bad")==11);
   string data="BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nSUMMARY:Testing\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
   Check(Actions.Run("calendar",data.Replace("SUMMARY:","ATTACH:"))==11);
   Check(Actions.Run("calendar",data)==0);
   var ics=Directory.GetFiles(dir,"*.ics").Single();
   Check(File.ReadAllText(ics)==data);
   string mail="Test\r\nTo: invalid@example.invalid\r\nBody"; Check(Actions.Run("mail_draft",mail)==0);
   var eml=Directory.GetFiles(dir,"*.eml").Single(); var result=File.ReadAllText(eml);Check(result.StartsWith("X-Unsent: 1") && !result.Contains("To:") && result.Contains(Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(mail))));File.Delete(eml);
   File.Delete(ics);File.Delete(moved);Directory.Delete(Path.Combine(dir,"Archive"));Directory.Delete(dir);
   Console.WriteLine("\nReport, calendar, archive and denial checks passed");
 }
}
