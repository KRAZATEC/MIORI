$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/.."
$target=Join-Path $PWD 'apps\desktop\src-tauri\target\debug\actiontest.exe'
& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /reference:System.Web.Extensions.dll /reference:System.Windows.Forms.dll "/out:$target" "$PSScriptRoot\Actions.cs" "$PSScriptRoot\ActionsTest.cs"
if($LASTEXITCODE){throw 'Fixture compile failed'}
& $target
if($LASTEXITCODE){throw 'Fixture failed'}
