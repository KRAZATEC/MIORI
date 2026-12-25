$ErrorActionPreference = 'Stop'
Set-Location "$PSScriptRoot/.."
New-Item -ItemType Directory -Path portable -Force | Out-Null
Copy-Item services/core/dist/miori-core/* portable -Recurse -Force
Copy-Item apps/desktop/src-tauri/target/debug/miori.exe portable/MIORI.exe -Force
node tools/check-core.cjs portable/miori-core.exe
if ($LASTEXITCODE -ne 0) { throw 'Core smoke failed' }
Compress-Archive -Path portable -DestinationPath MIORI-Windows-x64.zip -Force
