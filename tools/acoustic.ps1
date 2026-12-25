$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$cache=Join-Path $root 'apps/desktop/src-tauri/target/voice05'
$out=Join-Path $root 'apps/desktop/src-tauri/target/debug'
New-Item -ItemType Directory -Force $cache,$out | Out-Null
function Get-MioriDependency($url,$name,$digest,$dir){
 $path=Join-Path $cache $name
 if(!(Test-Path $path)){Invoke-WebRequest $url -OutFile $path}
 if((Get-FileHash $path).Hash -ne $digest){throw "Unexpected download for $name"}
 if(!(Test-Path "$cache/$dir")){Expand-Archive $path -DestinationPath "$cache/$dir"}
}
Get-MioriDependency 'https://api.nuget.org/v3-flatcontainer/vosk/0.3.38/vosk.0.3.38.nupkg' vosk.zip D01F96E306F3B6ABD68BD0EEF6D8AACB15C870B7873A74074C775B13DD50397F sdk
Get-MioriDependency 'https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip' model.zip 30F26242C4EB449F948E42CB302DD7A686CB29A3423A8367F99FF41780942498 models
Copy-Item "$cache/sdk/build/lib/win-x64/*.dll" $out -Force
New-Item -ItemType Directory -Force "$out/english" | Out-Null
Copy-Item "$cache/models/vosk-model-small-en-us-0.15/*" "$out/english" -Recurse -Force
