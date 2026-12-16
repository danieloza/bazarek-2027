import fs from 'node:fs'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
const ua={'user-agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36','accept-language':'en,pl;q=0.8'}
async function get(url,max,ms=12000){try{const r=await fetch(url,{headers:ua,signal:AbortSignal.timeout(ms),redirect:'follow'});if(!r.ok){await r.body?.cancel();return}const chunks=[];let n=0;for await(const c of r.body){chunks.push(c);n+=c.length;if(n>max)break}return{buf:Buffer.concat(chunks),url:r.url,n}}catch{}}
async function pool(items,k,fn){let i=0,d=0;await Promise.all(Array.from({length:k},async()=>{while(i<items.length){const x=items[i++];await fn(x);if(++d%200===0)console.log(d,'/',items.length,new Date().toISOString().slice(11,19))}}))}
const kind=b=>b.length<70?'':b[0]===0x89&&b[1]===0x50?'png':b[0]===0xff&&b[1]===0xd8?'jpeg':b.toString('latin1',0,4)==='RIFF'?'webp':b.toString('latin1',0,3)==='GIF'?'gif':b.readUInt32LE(0)===0x00010000?'x-icon':/<svg[\s>]/i.test(b.toString('latin1',0,1500))&&!/<html/i.test(b.toString('latin1',0,500))?'svg+xml':''
async function icon(site){
  let u;try{u=new URL(/^https?:/.test(site)?site:'https://'+site)}catch{return}
  if(!/\.[a-z]{2,}$/i.test(u.hostname))return
  const home=await get(u.href,600000)??(u.protocol==='http:'?await get('https://'+u.host,600000):await get('https://'+(u.hostname.startsWith('www.')?u.hostname.slice(4):'www.'+u.hostname),600000))
  const base=home?.url||u.href, html=home?.buf.toString('utf8')||''
  const found=[]
  for(const [t] of html.matchAll(/<link\b[^>]*>/gi)){const rel=t.match(/\brel\s*=\s*["']?([^"'>]+)/i)?.[1]?.toLowerCase()||'';if(!/\bicon\b|apple-touch-icon/.test(rel)||/mask/.test(rel))continue;const h=t.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);const href=(h?.[1]||h?.[2]||h?.[3]||'').replace(/&amp;/g,'&');if(!href||href.startsWith('data:'))continue;const size=+(t.match(/sizes\s*=\s*["']?(\d+)/i)?.[1]||0);let s=/apple/.test(rel)?Math.max(size,180):size||(/\.svg/i.test(href)?170:24);if(s>400)s=100;try{found.push([s,new URL(href,base).href])}catch{}}
  found.sort((a,b)=>b[0]-a[0])
  const tries=[...new Set([...found.slice(0,4).map(x=>x[1]),...['/apple-touch-icon.png','/favicon.ico'].map(p=>new URL(p,base).href)])]
  for(const t of tries){const r=await get(t,400000,9000);if(!r||r.n>400000)continue;const k=kind(r.buf);if(k)return{k,buf:r.buf,from:r.url}}
}
fs.mkdirSync('www',{recursive:true})
const mapa=fs.existsSync('www.json')?JSON.parse(fs.readFileSync('www.json')):{}
const one=async site=>{if(mapa[site]!==undefined)return;const r=await icon(site);if(!r){mapa[site]=null;return}const f=crypto.createHash('sha1').update(r.buf).digest('hex').slice(0,16);fs.writeFileSync('www/'+f,r.buf);mapa[site]={f,k:r.k,from:r.from}}
// NewConnect: nazwa i symbol z listy, adres strony z karty spółki
if(!fs.existsSync('nc.json')){const t=fs.readFileSync('nc-lista.html','utf8');const nc=[...t.matchAll(/isin=([A-Z0-9]{12})">\s*<strong class="name">\s*([^<]+?)\s*<span class="grey">\(([^)]+)\)/g)].map(m=>({isin:m[1],name:m[2],symbol:m[3]}));console.log('NewConnect',nc.length)
  // Serwer NewConnect odrzuca zapytania z Node, więc karty spółek pobiera curl (jest w Windows i w systemach unixowych).
  fs.mkdirSync('nc-strony',{recursive:true});fs.writeFileSync('nc.cfg',nc.map(x=>`url = "https://newconnect.pl/spolka?isin=${x.isin}"\noutput = "nc-strony/${x.isin}.html"`).join('\n'))
  spawnSync('curl',['-s','--parallel','--parallel-max','5','--max-time','30','--retry','2','-K','nc.cfg'],{stdio:'inherit'})
  for(const x of nc){let h='';try{h=fs.readFileSync(`nc-strony/${x.isin}.html`,'utf8')}catch{}
    x.site=[...h.matchAll(/<a href="[^"]*" target="_blank">\s*(?:https?:\/\/)?([a-z0-9.-]+\.[a-z]{2,})[^<]*<\/a>/gi)].map(m=>m[1].toLowerCase()).find(s=>!/gpw|newconnect|youtube|flickr|bondspot|facebook|linkedin|twitter/.test(s))||''}
  fs.writeFileSync('nc.json',JSON.stringify(nc));console.log('ze stroną',nc.filter(x=>x.site).length)}
const nc=JSON.parse(fs.readFileSync('nc.json'))
const list=[...new Set([...nc.map(x=>x.site),...JSON.parse(fs.readFileSync('kandydaci.json')).filter(x=>!x.src).map(x=>x.site)].filter(Boolean))]
console.log('stron',list.length)
await pool(list,48,one)
fs.writeFileSync('www.json',JSON.stringify(mapa))
console.log('ikonki',Object.values(mapa).filter(Boolean).length,'brak',Object.values(mapa).filter(x=>!x).length)
process.exit(0)
