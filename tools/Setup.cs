using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;
using System.Windows.Forms;
using System.Collections.Generic;

class MioriSetup {
 #if PUBLIC_BUILD
 const string installFolder="MIORI";
 #else
 const string installFolder="MIORI-0.8";
 #endif
 static readonly string root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs",installFolder);
 static void Safe(string path){
   for(var d=new DirectoryInfo(path);d!=null;d=d.Parent)
      if(d.Exists && (d.Attributes&FileAttributes.ReparsePoint)!=0)throw new IOException("Linked directories are not supported.");
 }
 static string FilePath(string dir,string relative){
   var path=Path.GetFullPath(Path.Combine(dir,relative));
   if(!path.StartsWith(dir+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)||relative.Contains(":"))throw new IOException("Invalid archive path");
   Safe(Path.GetDirectoryName(path));
   if(File.Exists(path)&&(File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)throw new IOException("Linked files are not supported.");
   return path;
 }
 static string Hash(Stream f){
   using(var h=SHA256.Create())return BitConverter.ToString(h.ComputeHash(f));
 }
 static int Apply(string dir,bool remove){
   Safe(dir);
   using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("payload"))
   using(var zip=new ZipArchive(stream,ZipArchiveMode.Read)){
    if(!remove){
     if(Directory.Exists(dir))throw new IOException("This build is already installed. Use this setup again to uninstall first.");
     Directory.CreateDirectory(dir);
    }
    var files=new List<string>();
    var dirs=new HashSet<string>();
    foreach(var entry in zip.Entries){
      if(entry.Name=="")continue;
      var path=FilePath(dir,entry.FullName);
      for(var d=Path.GetDirectoryName(path);d!=dir;d=Path.GetDirectoryName(d))dirs.Add(d);
      if(!remove){
        Directory.CreateDirectory(Path.GetDirectoryName(path));
        using(var output=new FileStream(path,FileMode.CreateNew,FileAccess.Write))
        using(var input=entry.Open())input.CopyTo(output);
      }
      if(File.Exists(path)){
       using(var check=File.OpenRead(path))
       using(var source=entry.Open()){
        if(Hash(check)!=Hash(source)){
          if(remove)continue;
          throw new IOException("Verification failed.");
        }
       }
       files.Add(path);
      }
    }
    if(remove){
     foreach(var file in files)File.Delete(file);
     var paths=new List<string>(dirs);
     paths.Sort((a,b)=>b.Length.CompareTo(a.Length));
     paths.Add(dir);
     foreach(var path in paths)if(Directory.Exists(path)&&Directory.GetFileSystemEntries(path).Length==0)Directory.Delete(path,false);
    }
    return files.Count;
   }
 }
 [STAThread] static int Main(string[] args){
   bool test=args.Length==1&&args[0]=="--self-test";
   try{
    if(test){
      var dir=Path.Combine(Path.GetTempPath(),"miori-test-"+Guid.NewGuid().ToString("N"));
      int count=Apply(dir,false);
      if(!File.Exists(Path.Combine(dir,"MIORI.exe"))||!File.Exists(Path.Combine(dir,"miori-core.exe"))||!File.Exists(Path.Combine(dir,"miori-native.exe")))return 4;
      return Apply(dir,true)==count&&!Directory.Exists(dir)?0:3;
    }
    bool remove=Directory.Exists(root);
    if(MessageBox.Show((remove?"Remove the installed MIORI 0.8 files from":"Install MIORI 0.8 for this Windows account in")+"\n"+root+"?\n\nQuit MIORI from the tray before continuing. Profile data stays on this computer.","MIORI preview",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return 0;
    Apply(root,remove);
    MessageBox.Show(remove?"Removed matching application files. Your profile was preserved.":"Installation verified. Open MIORI.exe in\n"+root+"\nRun this setup again to uninstall.","MIORI preview");
    return 0;
   }catch(Exception e){if(!test)MessageBox.Show(e.Message,"Setup stopped");return 1;}
 }
}
