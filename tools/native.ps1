$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$speech=(Get-ChildItem "$env:windir/Microsoft.NET/assembly/GAC_MSIL/System.Speech/*/System.Speech.dll" | Select-Object -First 1).FullName
New-Item -ItemType Directory -Force "$root/apps/desktop/src-tauri/target/debug" | Out-Null
& "$env:windir/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:exe /platform:x64 "/out:$root\apps\desktop\src-tauri\target\debug\miori-native.exe" "/reference:$speech" /reference:System.Web.Extensions.dll /reference:System.Windows.Forms.dll /reference:System.Drawing.dll "$PSScriptRoot\Cloud.cs" "$PSScriptRoot\Native.cs" "$PSScriptRoot\Wake.cs" "$PSScriptRoot\Acoustic.cs" "$PSScriptRoot\Studio.cs" "$PSScriptRoot\Actions.cs"
if ($LASTEXITCODE -ne 0){throw 'Native helper failed'}



