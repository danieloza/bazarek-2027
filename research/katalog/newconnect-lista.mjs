import fs from 'node:fs'
const page=fs.readFileSync('nc.html','utf8')
const form=page.split('<form action="/spolki"')[1].split('</form>')[0].replace(/<!--[\s\S]*?-->/g,'')
const d=new URLSearchParams()
for(const [i] of form.matchAll(/<input [^>]+>/g)){const n=i.match(/ name=["']([^"']+)/)?.[1];if(!n||i.includes('checkbox')&&!i.includes('checked'))continue;d.append(n,i.match(/ value=["']([^"']*)/)?.[1]??(i.includes('checkbox')?'on':''))}
d.set('limit','600')
const r=await fetch('https://newconnect.pl/ajaxindex.php',{method:'POST',body:d,signal:AbortSignal.timeout(60000)})
const t=await r.text();fs.writeFileSync('nc-lista.html',t);console.log(r.status,t.length,d.toString().slice(0,300));console.log(t.slice(0,1800))
