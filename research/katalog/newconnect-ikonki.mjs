import fs from 'node:fs'
import crypto from 'node:crypto'
const nc=JSON.parse(fs.readFileSync('nc.json')),k=JSON.parse(fs.readFileSync('kafle.json')),www=JSON.parse(fs.readFileSync('www.json'))
const brak=nc.filter(x=>x.site&&!k['www:'+x.site]);console.log('brak',brak.length)
const kind=b=>b[0]===0x89&&b[1]===0x50?'png':b[0]===0xff&&b[1]===0xd8?'jpeg':b.toString('latin1',0,4)==='RIFF'?'webp':b.toString('latin1',0,3)==='GIF'?'gif':b.length>70&&b.readUInt32LE(0)===0x00010000?'x-icon':''
let n=0
await Promise.all(brak.map(async(x,i)=>{await new Promise(r=>setTimeout(r,i*60))
  const host=x.site.replace(/\/.*/,'')
  for(const h of [...new Set([host,host.replace(/^www\./,'')])])for(const u of [`https://www.google.com/s2/favicons?domain=${h}&sz=128`,`https://icons.duckduckgo.com/ip3/${h}.ico`]){
    try{const r=await fetch(u,{signal:AbortSignal.timeout(12000)});if(!r.ok)continue;const b=Buffer.from(await r.arrayBuffer()),t=kind(b);if(!t)continue
      const w=t==='png'?b.readUInt32BE(16):t==='x-icon'?(b[6]||256):0
      if(w&&w<32)continue
      const f=crypto.createHash('sha1').update(b).digest('hex').slice(0,16);fs.writeFileSync('www/'+f,b);www[x.site]={f,k:t,from:'https://'+h+'/'};delete k['www:'+x.site];n++;return}catch{}}
}))
console.log('znalezione',n);fs.writeFileSync('www.json',JSON.stringify(www));fs.writeFileSync('kafle.json',JSON.stringify(k))
