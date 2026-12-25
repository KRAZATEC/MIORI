const fs=require('fs')
const {execFileSync}=require('child_process')
const npm=JSON.parse(fs.readFileSync('apps/desktop/package-lock.json','utf8'))
const rust=JSON.parse(execFileSync('cargo',['metadata','--format-version','1','--locked','--offline','--filter-platform','x86_64-pc-windows-msvc','--manifest-path','apps/desktop/src-tauri/Cargo.toml'],{maxBuffer:64000000}))
const python=JSON.parse(execFileSync('services/core/.venv/Scripts/python.exe',['-c','import importlib.metadata as m,json;print(json.dumps([[p.name,p.version,p.metadata.get("License-Expression") or (p.metadata.get("License") or "Review")[:80]] for p in m.distributions()]))']))
const out={build:'MIORI 0.8',scope:'Development and runtime dependency inventory. Includes build-only tools. Metadata supplied by packages.',npm:Object.entries(npm.packages).filter(([name])=>name).map(([name,p])=>[name,p.version,p.license||'Review']),rust:rust.packages.map(p=>[p.name,p.version,p.license||'Review']),python}
fs.writeFileSync('docs/progress/dependencies.json',JSON.stringify(out,null,2))
for(const k of ['npm','rust','python'])console.log(k,out[k].length,'without license metadata',out[k].filter(r=>r[2]==='Review').length)
