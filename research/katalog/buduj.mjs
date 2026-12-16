// Składa katalog: public/stocks.json oraz arkusze public/ikony/N.webp (4x4 ikonki po 64 px).
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const projekt=process.argv[2]
const { chromium } = createRequire(projekt+'/package.json')('@playwright/test')
const czytaj=f=>JSON.parse(fs.readFileSync(f))
const kand=czytaj('kandydaci.json'),nc=czytaj('nc.json'),krypto=czytaj('krypto.json'),kafle=czytaj('kafle.json'),top=czytaj('top.json'),featured=czytaj('featured.json')
// Kolejność listy: ręczna czołówka, potem wielkość spółki.
const gpw='CDR PKO KGH XTB PKN ALE DNP LPP PEO PZU 11B BDX ZAB MBK ALR EBP SPL KTY CPS PGE OPL CCC MDV PCO TPE ENA JSW KRU GPW ING BNP MIL BHW ASB ACP DVL DOM ATT TEN PLW HUG CBF DIA SNT RBW APR VRC MRB BFT LWB WPL ABE ASE NEU CIG TXT PXM CAR EAT BRS BMC COG GRX UNI TOR MRC ECH 1AT SGN VGO CLN SLV RVU CRJ DAT LVC AMB BOW COL CMP DCR ELT ENT ERB FRO FTE GEA GTN KGN KRK MLG MNC MOC NWG PEP PBX PCR PLW QRS RPC SHO SKH STP STX SWG TAR TOA TRK ULG WLT WWL XTP ZEP'.split(' ')
const swiat='US:NVDA US:AAPL US:MSFT US:TSLA US:GOOGL US:AMZN US:META US:NFLX US:AMD US:PLTR NL:ASML DE:RHM US:INTC US:AVGO US:TSM US:COIN US:MSTR US:HOOD US:DIS US:KO US:PEP US:MCD US:NKE US:SBUX US:COST US:WMT US:JPM US:V US:MA US:BRK.B US:LLY US:PFE US:JNJ US:UNH US:XOM US:CVX US:BA US:CRM US:ORCL US:ADBE US:UBER US:ABNB US:SPOT US:PYPL US:RBLX US:RDDT US:SNAP US:GME US:AMC US:ARM US:MU US:QCOM US:SMCI US:IONQ US:RGTI US:RKLB US:ACHR US:JOBY US:SOFI US:CRWD US:NET US:SNOW US:DELL US:IBM US:GE US:CAT US:F US:GM US:RIVN US:NIO US:BABA US:BIDU US:PDD US:DUOL US:TTWO DE:SAP DE:SIE DE:ALV DE:ADS DE:BMW DE:MBG DE:VOW3 DE:P911 DE:BAYN DE:DTE DE:ZAL FR:MC FR:AIR FR:RMS FR:OR FR:TTE FR:SAF FR:UBI IT:RACE IT:ENI IT:LDO CH:NESN CH:NOVN DK:NOVO-B DK:MAERSK-B SE:SAAB-B SE:VOLV-B SE:ERIC-B SE:EVO NO:EQNR GB:SHEL GB:AZN GB:HSBA GB:BP GB:RR GB:BA GB:GAW ES:ITX ES:SAN JP:7203 JP:7974 JP:6758 JP:7267 JP:9984 KR:005930 KR:000660 KR:005380 HK:0700 HK:9988 HK:1211 HK:1810 HK:3690 TW:2330 CN:600519 CN:300750 CA:SHOP CA:RY AU:BHP IN:RELIANCE IN:TCS BR:PETR4 BR:VALE3 SA:2222 CZ:CEZ HU:OTP HU:MOL AT:EBS'.split(' ')
const klucz=x=>x.src==='gpw'?'gpw:'+x.symbol:x.src||'www:'+x.site
const kraj=new Set(kand.map(x=>x.country+':'+x.symbol));console.log('brak w czołówce:',[...gpw.map(s=>'PL:'+s),...swiat].filter(k=>!kraj.has(k)).join(' '))
const wyr=new Set(featured.filter(f=>f.market==='us').map(f=>'US:'+f.symbol)),cap=['Mega Cap','Large Cap','Mid Cap','Small Cap','Micro Cap','Nano Cap','']
const rank=x=>{const id=x.country+':'+x.symbol
  if(x.market==='GPW'){const i=gpw.indexOf(x.symbol);return i<0?9e3:1e3+i}
  if(x.market==='NewConnect')return 9e9
  const i=swiat.indexOf(id);if(i>=0)return 2e3+i
  const t=x.src.replace(/^logos\/|\.svg$/g,'')
  return wyr.has(id)?3e3:cap.indexOf(x.cap)===0?4e3:top[t]?5e3:1e4+cap.indexOf(x.cap||'')*10+(x.country==='US'?0:1)}
const lista=[...kand.map(x=>({...x,name:krotko(x.name)})),...nc.filter(x=>!/LIKWIDACJI|UPADŁOŚCI/i.test(x.name)).map(x=>({country:'PL',symbol:x.symbol,name:nazwa(x.name),market:'NewConnect',src:'',cap:'',site:x.site}))].filter(x=>kafle[klucz(x)])
function krotko(n){if(n===n.toUpperCase()&&!/^(ORLEN|MODIVO|ENEA|COMP)$/.test(n))n=n.replace(/[\p{L}]{3,}/gu,w=>(w.length>3?/[AEIOUYĄĘÓ]/.test(w):/^(TEN|BIG|BIO|AIR|JAR|DOM|COM|ALL|BAY|SUN|NEW|RED|THE|AND|ONE)$/.test(w))?w[0]+w.slice(1).toLowerCase():w).replace(/ W /g,' w ')
  n=n.replace(/[,.]?\s*(?:Class [A-Z]\b|Subordinate|Unsponsored|Shs|Cert\.|ADS\b|Sponsored Depositary|Spolka Akcyjna|Societe Anonyme|Societe en|Sociedad Anonima|Aktiengesellschaft).*$/i,'').trim()||n
  let p;do{p=n;n=n.replace(/\s*\(The\)$/i,'').replace(/,?\s+(?:Co\.?,?\s*Ltd\.?|Inc\.?|Corp\.?|Corporation|Incorporated|Limited|Ltd\.?|plc\.?|N\.\s?V\.?|S\.\s?A\.?|S\.p\.A\.?|SE|AG|A\/S|ASA|LLC|L\.?P\.?|PBC|ADR|Sponsored|Sponsored ADR|Public Limited Company|Company Limited)$/i,'')}while(n!==p);n=n.replace(/[.,]$/,'');return n.trim()||p}
function nazwa(n){return n.replace(/\s+(SPÓŁKA AKCYJNA|S\.A\.|ALTERNATYWNA SPÓŁKA INWESTYCYJNA|W RESTRUKTURYZACJI)(?=\s|$)/gi,'').replace(/\s+(SA|SE|PROSTA SPÓŁKA.*)$/i,'').toLowerCase().replace(/(^|[\s.\-&/("])(\p{L})/gu,(m,a,b)=>a+b.toUpperCase()).replace(/\b(It|Hm|Ai|Nft|Vr|Tv|Ii|Iii|Iv|Esg|Pcc|Eu|Ecb|Dm|Mbf|Nwai|Igoria|Jwa|Kbj|Lug|Mda|Mo|Srl|Srs|Slr)\b/g,m=>m==='Igoria'?m:m.toUpperCase()).replace(/ W /g,' w ').trim()}
const widz=new Set(),czyste=lista.filter(x=>{const id=x.country+':'+x.symbol;if(widz.has(id)){console.log('powtórka',id,x.name);return false}widz.add(id);return true})
czyste.sort((a,b)=>rank(a)-rank(b)||(a.market==='GPW'?0:a.name.localeCompare(b.name,'pl')))
const nr=new Map(),ikona=h=>{if(!nr.has(h))nr.set(h,nr.size);return nr.get(h)}
// Najpierw czołówka, potem krypto i kruszce, na końcu reszta: pierwsze arkusze wystarczą do pliku offline.
const glowne=czyste.filter(x=>rank(x)<3e3||x.market==='GPW');glowne.forEach(x=>ikona(kafle[klucz(x)]))
const kr=krypto.filter(c=>c.zgodne!==false||['LEO','POL','SUN'].includes(c.symbol)).filter(c=>kafle[`logos/crypto/${c.symbol}.svg`])
kr.slice(0,160).forEach(c=>ikona(kafle[`logos/crypto/${c.symbol}.svg`]))
const offline=Math.ceil(nr.size/16)
const rynki=[],mi=x=>{let i=rynki.findIndex(r=>r[0]===x.country&&r[1]===x.market);if(i<0)i=rynki.push([x.country,x.market])-1;return i}
const stocks=czyste.map(x=>[mi(x),x.symbol,x.name,ikona(kafle[klucz(x)]),...(x.cap==='Nano Cap'&&x.country==='US'?[1]:[])])
const crypto=kr.map(c=>[c.symbol,c.name,ikona(kafle[`logos/crypto/${c.symbol}.svg`])])
fs.writeFileSync(projekt+'/public/stocks.json',JSON.stringify({markets:rynki,stocks,crypto}))
console.log('spółek',stocks.length,'krajów',new Set(rynki.map(r=>r[0])).size,'rynków',rynki.length,'penny US',stocks.filter(s=>s[4]).length,'krypto',crypto.length,'ikonek',nr.size,'arkuszy offline',offline)
const out=projekt+'/public/ikony';fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true})
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'}),page=await browser.newPage()
const hashe=[...nr.keys()]
for(let i=0;i<hashe.length;i+=16*24){const part=hashe.slice(i,i+16*24).map(h=>fs.readFileSync('kafle/'+h).toString('base64'))
  const res=await page.evaluate(async part=>{const o=[];for(let s=0;s<part.length;s+=16){const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');await Promise.all(part.slice(s,s+16).map(async(b,j)=>{const im=new Image();im.src='data:image/webp;base64,'+b;await im.decode();x.drawImage(im,j%4*64,(j>>2)*64)}));o.push(c.toDataURL('image/webp',.84).split(',')[1])}return o},part)
  res.forEach((b,j)=>fs.writeFileSync(path.join(out,i/16+j+'.webp'),Buffer.from(b,'base64')))}
await browser.close()
const f=fs.readdirSync(out);console.log('arkuszy',f.length,'MB',(f.reduce((a,x)=>a+fs.statSync(out+'/'+x).size,0)/1e6).toFixed(1),'stocks.json KB',fs.statSync(projekt+'/public/stocks.json').size>>10)
