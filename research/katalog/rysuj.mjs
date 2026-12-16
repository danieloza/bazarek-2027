// Zamienia wektory i ikonki stron na kafelki 64x64 WebP (pliki w kafle/), jeden na unikalny obraz.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
const projekt = process.argv[2]
const { chromium } = createRequire(projekt + '/package.json')('@playwright/test')
fs.mkdirSync('kafle',{recursive:true})
const kand=JSON.parse(fs.readFileSync('kandydaci.json')),krypto=JSON.parse(fs.readFileSync('krypto.json')),gpw=JSON.parse(fs.readFileSync(projekt+'/research/gpw-logos.json'))
const www=fs.existsSync('www.json')?JSON.parse(fs.readFileSync('www.json')):{},nc=fs.existsSync('nc.json')?JSON.parse(fs.readFileSync('nc.json')):[]
const mapa=fs.existsSync('kafle.json')?JSON.parse(fs.readFileSync('kafle.json')):{}
const jobs=[]
for(const x of kand){if(x.src==='gpw')jobs.push(['gpw:'+x.symbol]);else if(x.src)jobs.push([x.src])}
for(const c of krypto)jobs.push([`logos/crypto/${c.symbol}.svg`])
const ile={};for(const s in www)if(www[s]){const h=new URL(www[s].from).hostname;(ile[www[s].f]??=new Set()).add(s)}
for(const s of new Set([...kand.filter(x=>!x.src).map(x=>x.site),...nc.map(x=>x.site)]))if(s&&www[s]&&ile[www[s].f].size<3)jobs.push(['www:'+s])
const todo=[...new Map(jobs).keys()].concat(jobs.map(j=>j[0])).filter((k,i,a)=>a.indexOf(k)===i&&mapa[k]===undefined)
console.log('do narysowania',todo.length)
// bloby prosto z gita, bo Windows nie zapisze plików typu CON.svg
const cat=spawn('git',['-C','gsl','cat-file','--batch']);let buf=Buffer.alloc(0),wait=null
cat.stdout.on('data',d=>{buf=Buffer.concat([buf,d]);wait?.()})
async function blob(p){cat.stdin.write('HEAD:'+p+'\n');for(;;){const n=buf.indexOf(10);if(n>0){const head=buf.toString('utf8',0,n);if(head.endsWith('missing')){buf=buf.subarray(n+1);return}const size=+head.split(' ')[2];if(buf.length>=n+1+size+1){const out=Buffer.from(buf.subarray(n+1,n+1+size));buf=buf.subarray(n+size+2);return out}}await new Promise(r=>wait=r);wait=null}}
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'})
const context=await browser.newContext({offline:true}),page=await context.newPage()
await page.setContent('<canvas></canvas>')
const draw=items=>page.evaluate(async items=>{
  const out=[]
  for(const [uri,site,whiteWordmark] of items){try{
    const im=new Image();im.src=uri;await im.decode();const w=im.naturalWidth||64,h=im.naturalHeight||64
    if(site&&!uri.startsWith('data:image/svg')&&Math.min(w,h)<32){out.push('mala');continue}
    const r=Math.max(w,h)/Math.min(w,h);if(site&&r>2.2){out.push('szeroka');continue}
    const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high'
    const fit=(p)=>{const k=(64-2*p)/Math.max(w,h);x.drawImage(im,32-w*k/2,32-h*k/2,w*k,h*k)}
    fit(0);let d=x.getImageData(0,0,64,64).data
    const at=(a,b)=>d[(b*64+a)*4+3];const edge=[[8,1],[56,1],[8,62],[56,62],[1,8],[62,8],[1,56],[62,56]].filter(([a,b])=>at(a,b)>245).length
    if(edge<8){let L=0,n=0;for(let i=0;i<d.length;i+=4)if(d[i+3]>128){L+=.21*d[i]+.72*d[i+1]+.07*d[i+2];n++}
      if(n<60){out.push('pusta');continue}
      x.globalCompositeOperation='source-over';x.fillStyle=whiteWordmark||L/n>205?'#17171f':'#fff';x.fillRect(0,0,64,64);fit(whiteWordmark ? 4 : 8);d=x.getImageData(0,0,64,64).data}
    let lo=255,hi=0;for(let i=0;i<d.length;i+=4){const v=d[i]+d[i+1]+d[i+2];lo=Math.min(lo,v/3);hi=Math.max(hi,v/3)}
    if(hi-lo<14){out.push('jednolita');continue}
    out.push(c.toDataURL('image/webp',.82).split(',')[1])
  }catch(e){out.push('blad')}}
  return out},items)
const stat={};let done=0
for(let i=0;i<todo.length;i+=64){
  const keys=todo.slice(i,i+64),items=[],ok=[]
  for(const k of keys){let uri
    if(k.startsWith('gpw:'))uri=gpw[k.slice(4)]
    else if(k.startsWith('www:')){const w=www[k.slice(4)];uri=`data:image/${w.k};base64,`+fs.readFileSync('www/'+w.f).toString('base64')}
    else{const b=await blob(k);if(b)uri='data:image/svg+xml;base64,'+b.toString('base64')}
    if(uri){items.push([uri,k.startsWith('www:'),k==='gpw:11B']);ok.push(k)}else mapa[k]=null}
  const res=await draw(items)
  res.forEach((r,j)=>{if(r.length<12){stat[r]=(stat[r]||0)+1;mapa[ok[j]]=null;return}const b=Buffer.from(r,'base64'),h=crypto.createHash('sha1').update(b).digest('hex').slice(0,16);if(!fs.existsSync('kafle/'+h))fs.writeFileSync('kafle/'+h,b);mapa[ok[j]]=h})
  done+=keys.length;if(i%6400===0)console.log(done,new Date().toISOString().slice(11,19))
}
fs.writeFileSync('kafle.json',JSON.stringify(mapa));cat.stdin.end();await browser.close()
const v=Object.values(mapa);console.log('razem',v.length,'ok',v.filter(Boolean).length,'unikalnych',new Set(v.filter(Boolean)).size,'odrzucone',stat)
