import fs from 'node:fs'
const rows=fs.readFileSync('catalog.tsv','utf8').split('\n').slice(1).map(l=>l.split('\t')).filter(r=>r[0]==='crypto')
const have=new Map(rows.map(r=>[r[1],r[5]]))
const all=[];for(let p=1;p<=4;p++){for(let t=0;t<4;t++){const r=await fetch(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=${p}`,{signal:AbortSignal.timeout(30000)});if(r.ok){all.push(...await r.json());break}console.log('czekam',r.status);await new Promise(s=>setTimeout(s,25000))}await new Promise(s=>setTimeout(s,6000))}
console.log('ranking',all.length)
const stable=/\b(usd|usdt|usdc|dollar|eur|euro|stable\w*|wrapped|staked|bridged|restaked|pegged|tether|binance-peg|gold|treasury|yield)\b|usd/i
const seen=new Set(),out=[],brak=[]
for(const c of all){const s=c.symbol.toUpperCase();if(seen.has(s))continue;if(stable.test(c.name)||stable.test(s)||/^(dai|frax|weth|wbtc|steth|wsteth|reth|cbbtc|cbeth|paxg|xaut|lseth|meth|ezeth|rseth|weeth|solvbtc|lbtc|tbtc|btcb|bnsol|jitosol|msol|jupsol)$/i.test(s))continue;seen.add(s);if(!have.has(s)){brak.push(s+' '+c.name);continue}
 const a=have.get(s).toLowerCase().replace(/[^a-z0-9]/g,''),b=c.name.toLowerCase().replace(/[^a-z0-9]/g,'');out.push({symbol:s,name:c.name,gsl:have.get(s),zgodne:a.includes(b.slice(0,4))||b.includes(a.slice(0,4))})}
fs.writeFileSync('krypto.json',JSON.stringify(out));console.log(out.length,'niezgodne nazwy:',out.filter(x=>!x.zgodne).length,out.filter(x=>!x.zgodne).slice(0,30).map(x=>`${x.symbol}: ${x.name} / ${x.gsl}`).join(' | '));console.log(out.slice(0,60).map(x=>x.symbol).join(' '));console.log('BRAK',brak.slice(0,40).join(' | '))
