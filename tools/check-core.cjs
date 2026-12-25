const {spawn}=require('child_process'),fs=require('fs'),crypto=require('crypto'),os=require('os'),path=require('path'),assert=require('assert')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'miori-'))
const child=spawn(process.argv[2],[],{windowsHide:true})
child.stderr.pipe(process.stderr)
const token=crypto.randomUUID()
const timer=setTimeout(()=>child.kill(),90000)
child.stdin.write(JSON.stringify({dir,token})+'\n')
child.stdout.once('data',async line=>{
const url='http://127.0.0.1:'+Number(line)+'/v1/health'
try{
assert.equal((await fetch(url)).status,401)
assert.equal((await fetch(url,{headers:{Authorization:'Bearer '+token}})).status,200)
console.log('Packaged service verified')
}finally{child.stdin.end()}
})
child.on('exit',code=>{clearTimeout(timer);console.log('Service exited',code);assert.equal(code,0);fs.rmSync(dir,{recursive:true})})

