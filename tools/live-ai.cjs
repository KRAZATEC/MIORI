const assert=require('node:assert/strict')
const api='http://127.0.0.1:11434/api/'
async function main(){
 const models=await (await fetch(api+'tags')).json()
 const model='qwen2.5-coder:1.5b'
 assert(models.models.some(m=>m.name===model&&!m.remote_host))
 for(const planning of [false,true]){
 const now=Date.now()
 const payload={model,stream:true,keep_alive:'10s',options:{num_ctx:2048,num_predict:160,num_thread:3,temperature:0},messages:[{role:'system',content:planning?'Return only JSON with exactly one field named steps. Its value is an array of 1 to 8 objects. Each object must have exactly three fields: tool with literal value tasks.create, title with a concise task description under 200 characters, minutes with an integer estimate from 5 to 480. Never claim execution.':'You are Miori, a helpful desktop assistant. Answer briefly.'},{role:'user',content:planning?'Plan one task titled Read for 20 minutes.':'What is 14 plus 8? Use digits.'}]}
 if(planning)payload.format='json'
 const response=await fetch(api+'chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(180000)})
 assert(response.ok,response.statusText)
 const rows=(await response.text()).trim().split('\n').map(JSON.parse)
 const result=rows.map(x=>x.message.content).join('')
 console.log(model,Date.now()-now,rows.length,result)
 assert(rows.at(-1).done)
 if(planning){const plan=JSON.parse(result);assert.equal(plan.steps[0].tool,'tasks.create');assert.equal(plan.steps[0].minutes,20)}
 else assert.match(result,/22/)
 }
}
main()
