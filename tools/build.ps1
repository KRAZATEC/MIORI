$ErrorActionPreference = 'Stop'
Set-Location "$PSScriptRoot/.."
function Assert-MioriResult { if ($LASTEXITCODE -ne 0) { throw "Build failed ($LASTEXITCODE)" } }
uv sync --directory services/core --frozen
Assert-MioriResult
Set-Location services/core
uv run --frozen ruff check .
Assert-MioriResult
uv run --frozen python contracts.py --check
Assert-MioriResult
uv run --frozen pytest -q . ../../tools/test_backup.py
Assert-MioriResult
.venv/Scripts/python.exe -m PyInstaller --noconfirm --onedir --name miori-core main.py
Assert-MioriResult
Set-Location ../../apps/desktop
npm.cmd ci
Assert-MioriResult
Set-Location ../..
if(!(Test-Path apps/desktop/public/miori.png)){throw "Supply the original MIORI portrait before packaging the personal build."}
node tools/rig/full.mjs
Assert-MioriResult
node tools/rig/export.mjs
Assert-MioriResult
Set-Location apps/desktop
npm.cmd test
Assert-MioriResult
npm.cmd run build
Assert-MioriResult
node layers.mjs
Assert-MioriResult
npm.cmd run build
Assert-MioriResult
foreach($fixture in 'quick.mjs','character.mjs','workflow.mjs','smoke.mjs'){
  node $fixture
  Assert-MioriResult
}
cargo test --locked --manifest-path src-tauri/Cargo.toml
Assert-MioriResult
cargo build --release -j 3 --locked --manifest-path src-tauri/Cargo.toml
Assert-MioriResult
Set-Location ../..
& "$PSScriptRoot/acoustic.ps1"
& "$PSScriptRoot/native.ps1"
& "$PSScriptRoot/release.ps1"

