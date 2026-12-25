import {chromium} from 'playwright'
const b=await chromium.launch({channel:'msedge',headless:true})
try{
const p=await b.newPage()
await p.setContent('<p>MIORI synthetic first page</p><p style="page-break-before:always">Second page</p>')
await p.pdf({path:'src-tauri/target/quick-test.pdf'})
}finally{await b.close()}
