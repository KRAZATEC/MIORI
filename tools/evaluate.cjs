const {spawn}=require('child_process'),fs=require('fs'),crypto=require('crypto'),os=require('os'),path=require('path'),assert=require('assert')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'miori-eval-'))
const start=performance.now()
const child=spawn(process.argv[2],[],{windowsHide:true})
child.stderr.pipe(process.stderr)
const token=crypto.randomUUID()
const timer=setTimeout(()=>child.kill(),90000)
child.stdin.write(JSON.stringify({dir,token})+'\n')
const csv=['case,samples,passed,mean_ms']
let ok=false
child.stdout.once('data',async line=>{
 const url='http://127.0.0.1:'+Number(line)+'/v1/'
 async function call(endpoint,body,status=200){
  const res=await fetch(url+endpoint,{method:body?'PUT':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
  assert.equal(res.status,status)
  return res.json()
 }
 try{
 let p=await call('profile')
 csv.push('service_start_to_first_read,1,1,'+(performance.now()-start).toFixed(1))
 const t=performance.now()
 for(let i=0;i<20;i++){
  const id=crypto.randomUUID()
  const item={id,title:'Fixture '+i}
  p=await call('profile',{...p,tasks:[...p.tasks,item]})
  assert.equal((await call('profile')).tasks.at(-1).id,id)
 }
 csv.push('create_and_verify,20,20,'+((performance.now()-t)/20).toFixed(2))
 const slot={id:crypto.randomUUID(),title:'Fixture',minutes:25,start:Date.now()}
 await call('profile',{...p,work:{...p.work,blocks:[slot]}},422)
 await call('operate',{op:'shell'},422)
 const req={version:p.version,op:'preview',blocks:[slot]}
 const token=await call('operate',req)
 await call('operate',{op:'decline',key:token.key,version:p.version})
 await call('operate',{op:'approve',key:token.key,version:p.version},422)
 assert.equal((await call('profile')).work.blocks.length,0)
 csv.push('denied_mutations,3,3,')
 const next=await call('operate',req)
 await call('operate',{op:'approve',key:next.key,version:p.version})
 await call('operate',{op:'approve',key:next.key,version:p.version},409)
 assert.equal((await call('profile')).work.blocks.length,1)
 csv.push('approved_schedule_and_replay,2,2,')
 const log=await call('operate',{op:'audit'})
 assert(!JSON.stringify(log).includes('Fixture'))
 csv.push('redacted_audit,1,1,')

 const project=crypto.randomUUID()
 p=await call('profile')
 p=await call('profile',{...p,projects:[{id:project,title:"Fixture project"}],tasks:[...p.tasks,{id:crypto.randomUUID(),title:'Assigned only',project}]})
 const j=await call('operate',{op:'job_add',goal:'Project status',key:project,hours:1})
 await call('operate',{op:'job_tick'})
 for(let i=0;i<100;i++){
  const item=(await call('operate',{op:'jobs'})).items[0]
  if(item.unread){assert(item.result.includes('Assigned only')&&!item.result.includes('Fixture'));break}
  await new Promise(r=>setTimeout(r,50))
 }
 assert((await call('operate',{op:'jobs'})).items[0].unread)
 const runs=await call('operate',{op:'job_log',key:j.id})
 assert.equal(runs.runs.length,1)
 assert(runs.runs[0].result.includes('Assigned only'))
 csv.push('archived_assignment_result,1,1,')
 await call('operate',{op:'job_delete',key:j.id})
 assert.equal((await call('operate',{op:'jobs'})).items.length,0)
 csv.push('scoped_job_and_removal,2,2,')
 const delayed=await call('operate',{op:'job_add',key:project,goal:'Later',first_run:Date.now()+3600000});const tick=await call('operate',{op:'job_tick'});assert(!tick.started);await call('operate',{op:'job_delete',key:delayed.id});csv.push('scheduled_start,1,1,')
 fs.writeFileSync('docs/progress/evaluation.csv',csv.join('\n')+'\n')
 console.log(csv.join('\n'));ok=true
 }finally{child.stdin.end()}
})
child.on('exit',code=>{clearTimeout(timer);assert.equal(code,0);assert(ok);fs.rmSync(dir,{recursive:true})})
