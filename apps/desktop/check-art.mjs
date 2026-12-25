import fs from 'node:fs'
import {createHash} from 'node:crypto'
const path='public/miori.png'
const manifest={version:1,path:'miori.png',sha256:'5aaf6f8d3bc4232968b8f6c1c576a000c513fceb39f83d62a8cfbef1b0ed97a0',capabilities:['still'],rights:'User supplied portrait. Personal preview only. Redistribution unverified.'}
if(fs.existsSync(path)){
 const art=fs.readFileSync(path)
 if(art.length>5000000||art.toString('ascii',1,4)!=='PNG'||createHash('sha256').update(art).digest('hex')!==manifest.sha256)throw Error('Unexpected avatar file. Review the artwork before changing its manifest.')
 manifest.width=art.readUInt32BE(16);manifest.height=art.readUInt32BE(20)
}
fs.writeFileSync('public/avatar.json',JSON.stringify(manifest,null,2))
