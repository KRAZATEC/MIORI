const fs=require('fs'),b=Buffer.alloc(62+64*64*4+512)
b.writeUInt16LE(1,2);b.writeUInt16LE(1,4);b[6]=b[7]=64;b[10]=1;b[12]=32;b.writeUInt32LE(b.length-22,14);b[18]=22;b[22]=40;b[26]=64;b[30]=128;b[34]=1;b[36]=32
for(let i=0;i<4096;i++){
const x=i%64-32,y=(i>>6)-32,d=Math.hypot(x,y)
b.writeUInt32LE(d>31?0:Math.sqrt(Math.abs(x))+Math.sqrt(Math.abs(y))<5?0xff241942:0xffc2a5ff,62+4*i)}
const dir="apps/desktop/src-tauri/icons";fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(dir+"/icon.ico",b)
