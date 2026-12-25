$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/.."
Add-Type -AssemblyName System.IO.Compression.FileSystem
$folder='MIORI-0.8'
foreach($line in Get-Content "SHA256SUMS-0.8.txt"){
 $hash,$name=$line -split '  '
 if($name -eq 'MIORI.exe'){$name="$folder/$name"}
 if((Get-FileHash -LiteralPath $name).Hash -ne $hash){throw "Hash mismatch in $name"}
 Write-Host "Verified $name"
}
foreach($pair in @(
 @("apps/desktop/src-tauri/target/release/miori.exe","MIORI.exe"),
 @("apps/desktop/src-tauri/target/debug/miori-native.exe","miori-native.exe"),
 @("services/core/dist/miori-core/miori-core.exe","miori-core.exe")
)){
 if((Get-FileHash $pair[0]).Hash -ne (Get-FileHash "$folder/$($pair[1])").Hash){throw "Stale binary $($pair[1])"}
}
foreach($path in 'MIORI-FullBody-0.8.zip','MIORI-0.8-Windows-x64.zip'){
 $zip=[IO.Compression.ZipFile]::OpenRead((Resolve-Path $path))
 try{
   $entries=@{}
   foreach($entry in $zip.Entries){
    $relative=$entry.FullName.Replace('\','/')
    if($relative.StartsWith('/') -or $relative.Contains('../') -or $entries.ContainsKey($relative) -or $relative -match '(\.env|\.db|\.sqlite|\.log)$'){throw "Unexpected entry $relative"}
    $entries[$relative]=$entry
   }
   foreach($rig in 'MIORI-Live2D-Layered','MIORI-Live2D','MIORI-FullBody'){
    if($path -like '*FullBody*' -and $rig -ne 'MIORI-FullBody'){continue}
    foreach($file in Get-ChildItem $rig -Recurse -File){
     $name=[IO.Path]::GetRelativePath($PWD.Path,$file.FullName).Replace('\','/')
     if(!$entries.ContainsKey($name)){throw "Missing $name"}
     $stream=$entries[$name].Open()
     try{if((Get-FileHash -InputStream $stream).Hash -ne (Get-FileHash $file.FullName).Hash){throw "Changed $name"}}finally{$stream.Dispose()}
    }
   }
   Write-Host "Validated $($entries.Count) paths and model contents in $path"
 }finally{$zip.Dispose()}
}
