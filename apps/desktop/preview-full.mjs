import {build} from 'esbuild'
import fs from 'node:fs'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
const assets=Object.fromEntries(["Standing","Rest"].map(n=>["/"+n+".png","data:image/png;base64,"+fs.readFileSync("public/"+n+".png").toString("base64")]))
const code=fs.readFileSync("src/Full.tsx","utf8").replace('im.src = "/" + name + ".png";','im.src = assets["/"+name+".png"];').replace(/fetch\("\/full.json"\)\.then\(\(r\) => r.json\(\) as Promise<Model>\)/,'Promise.resolve(model as Model)')
if(code.includes('fetch(')||!code.includes('im.src = assets'))throw Error("Renderer asset loading changed")
const source=code+`
import {createRoot} from "react-dom/client"
function Demo(){
const [mode,set]=useState("Walking"),[moving,play]=useState(true)
return <main><div className="label">MIORI <span>ミオリ</span></div><section><Full mode={mode} mouth={.85} moving={moving}/></section><nav>{["Idle","Walking","Sitting","Resting","Speaking"].map((name,i)=><button key={name} aria-pressed={mode===name} onClick={()=>set(name)}>{["Idle","Walk","Sit","Sleep","Speak"][i]}</button>)}<button onClick={()=>play(!moving)}>{moving?"Pause":"Play"}</button></nav></main>
}
createRoot(document.getElementById("app")).render(<Demo/>)
`
const output=await build({stdin:{contents:source,loader:"tsx",resolveDir:process.cwd()},jsx:"automatic",bundle:true,minify:true,write:false,define:{"process.env.NODE_ENV":'"production"'}})
const file=path.resolve("../../MIORI-FullBody-Preview.html")
fs.writeFileSync(file,`<!doctype html><html lang="en"><meta charset="utf-8"><title>MIORI · Full body preview</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 50% 45%,#443267,#19162b 64%,#100e1a);color:#fbf5ff;font:16px 'Segoe UI',sans-serif}main{display:grid;grid-template-rows:auto 1fr auto;justify-items:center;gap:14px;height:100dvh;padding:19px}section{min-height:0;min-width:0;width:100%;filter:drop-shadow(0 6px 12px #0b081666)}nav{display:flex;flex-wrap:wrap;gap:4px;border-radius:22px;background:#111020aa;padding:6px;border:1px solid #aa95db63;justify-content:center}button{border:none;background:none;color:#e6d5ff;font:inherit;font-size:14px;cursor:pointer;padding:9px 15px;border-radius:17px}button[aria-pressed=true]{background:#c9affd;color:#211b36}button:hover{box-shadow:inset 0 0 0 1px #dfcaff}.label{letter-spacing:.25em;font:24px Georgia;letter-spacing:.24em}.label span{font:13px sans-serif;color:#c9b5ed}</style><div id="app"></div><script>const assets=${JSON.stringify(assets)},model=${fs.readFileSync('public/full.json','utf8')};${output.outputFiles[0].text.replaceAll('</script','<\\/script')}</script></html>`)
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
const page=await browser.newPage({viewport:{width:610,height:760}})
await page.setOfflineMode?.(true)
await page.goto(pathToFileURL(file).href)
await page.locator("canvas").waitFor({timeout:8000})
for(const name of ["Walk","Sit","Sleep"]){await page.getByRole("button",{name,exact:true}).click();await page.waitForTimeout(1600);await page.screenshot({path:"../../preview-"+name+".png"})}
console.log("Standalone local preview loaded all requested poses")
}finally{await browser.close()}
