$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/.."
$dir='MIORI-0.8'
New-Item -ItemType Directory -Force $dir | Out-Null
Copy-Item services/core/dist/miori-core/* $dir -Recurse -Force
Copy-Item apps/desktop/src-tauri/target/release/miori.exe "$dir/MIORI.exe" -Force
Copy-Item apps/desktop/src-tauri/target/debug/miori-native.exe "$dir/miori-native.exe" -Force
$native='apps/desktop/src-tauri/target/debug'
foreach($file in 'libvosk.dll','libwinpthread-1.dll','libgcc_s_seh-1.dll','libstdc++-6.dll','english'){Copy-Item "$native/$file" $dir -Recurse -Force}
Copy-Item tools/Apache-2.0.txt $dir
Copy-Item MIORI-FullBody $dir -Recurse -Force
Copy-Item apps/desktop/node_modules/pdfjs-dist/LICENSE "$dir/PDFjs-LICENSE.txt"
Copy-Item MIORI-Live2D $dir -Recurse -Force
Copy-Item MIORI-Live2D-Layered $dir -Recurse -Force
Copy-Item docs/guide.md "$dir/README.md"
'' | & "$dir/miori-native.exe" cloud-test
if($LASTEXITCODE){throw 'Provider stream fixture failed'}
'' | & "$dir/miori-native.exe" acoustic-test
if($LASTEXITCODE){throw 'Acoustic fixture failed'}
Copy-Item docs/progress/release-08.md "$dir/Release-notes.md"
node tools/check-core.cjs "$dir/miori-core.exe"
if($LASTEXITCODE -ne 0){throw 'Core smoke failed'}
$zip='MIORI-0.8-Windows-x64.zip'
$installer='MIORI-0.8-Setup.exe'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$temp=Join-Path $PWD ('payload-'+[guid]::NewGuid()+'.zip')
[IO.Compression.ZipFile]::CreateFromDirectory((Resolve-Path $dir).Path,$temp)
Move-Item -LiteralPath $temp -Destination $zip -Force
& "$env:windir/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:winexe "/out:$installer" "/resource:$zip,payload" /reference:System.IO.Compression.dll /reference:System.Windows.Forms.dll "$PSScriptRoot\Setup.cs"
if($LASTEXITCODE -ne 0){throw 'Installer build failed'}
$check=Start-Process -FilePath (Resolve-Path $installer) -ArgumentList '--self-test' -WindowStyle Hidden -Wait -PassThru
if($check.ExitCode -ne 0){throw "Installer self-test failed $($check.ExitCode)"}
Get-FileHash $zip,$installer,"$dir/MIORI.exe" | ForEach-Object {"$($_.Hash)  $(Split-Path $_.Path -Leaf)"} | Set-Content SHA256SUMS-0.8.txt
Get-Content SHA256SUMS-0.8.txt


