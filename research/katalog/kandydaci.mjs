import fs from 'node:fs'
import { read } from './fd.mjs'
// Parametr: katalog projektu. Uruchamiaj w osobnym folderze roboczym, opis w README.md obok.
const raw=JSON.parse(fs.readFileSync(process.argv[2]+'/public/stocks.json'))
const old=Array.isArray(raw)?raw:raw.stocks.map(([m,symbol,name])=>({symbol,name,country:raw.markets[m][0],market:raw.markets[m][1]})).filter(x=>x.market!=='NewConnect')
const dirs={us:'US',china:'CN',hongkong:'HK',taiwan:'TW',japan:'JP',korea:'KR',australia:'AU',singapore:'SG',in:'IN',uk:'GB',germany:'DE',france:'FR',netherlands:'NL',switzerland:'CH',denmark:'DK',finland:'FI',sweden:'SE',italy:'IT',spain:'ES',canada:'CA'}
const gsl={}
for(const l of fs.readFileSync('catalog.tsv','utf8').split('\n').slice(1)){const [m,s,,ex,,en,a]=l.split('\t');if(dirs[m]&&a==='stock')(gsl[dirs[m]]??=new Map()).set(s,{path:`logos/${m}/${s}.svg`,ex,en})}
const markets={SZSE:'SZSE',SSE:'SSE',TPEX:'TPEx',TWSE:'TWSE',HKEX:'HKEX',TSE:'Tokyo',NAG:'Nagoya',FSE:'Fukuoka',SAPSE:'Sapporo',KRX:'KRX',ASX:'ASX',LSE:'LSE',NSE:'NSE',OMXSTO:'Stockholm',TSX:'TSX',SGX:'SGX',XETR:'Xetra',FWB:'Xetra',MIL:'Milan',BME:'Madrid',SIX:'SIX',OMXHEX:'Helsinki',OMXCOP:'Copenhagen'}
const euro={FR:'Paris',NL:'Amsterdam'}
const fdx={US:['NMS','NYQ','ASE','NCM','NGM'],JP:['JPX'],KR:['KSC','KOE'],CN:['SHH','SHZ'],HK:['HKG'],TW:['TAI','TWO'],AU:['ASX'],SG:['SES'],IN:['NSE','NSI'],GB:['LSE'],DE:['GER'],FR:['PAR'],NL:['AMS'],CH:['EBS'],DK:['CPH'],FI:['HEL'],SE:['STO'],IT:['MIL'],ES:['MCE'],CA:['TOR'],BE:['BRU'],NO:['OSL'],GR:['ATH'],BR:['SAO'],AT:['VIE'],PT:['LIS'],CZ:['PRA'],HU:['BUD'],ZA:['JNB'],MX:['MEX'],TR:['IST'],ID:['JKT'],TH:['SET'],MY:['KLS'],IL:['TLV'],NZ:['NZE'],IE:['ISE'],SA:['SAU'],IS:['ICE'],EE:['TAL'],LV:['RIS'],LT:['LIT']}
const label={BE:'Brussels',NO:'Oslo',GR:'Athens',BR:'B3',AT:'Vienna',PT:'Lisbon',CZ:'Prague',HU:'Budapest',ZA:'JSE',MX:'BMV',TR:'Istanbul',ID:'IDX',TH:'SET',MY:'Bursa Malaysia',IL:'Tel Aviv',NZ:'NZX',IE:'Dublin',SA:'Tadawul',IS:'Iceland',EE:'Tallinn',LV:'Riga',LT:'Vilnius'}
const land={BE:'Belgium',NO:'Norway',GR:'Greece',BR:'Brazil',AT:'Austria',PT:'Portugal',CZ:'Czech Republic',HU:'Hungary',ZA:'South Africa',MX:'Mexico',TR:'Turkey',ID:'Indonesia',TH:'Thailand',MY:'Malaysia',IL:'Israel',NZ:'New Zealand',IE:'Ireland',SA:'Saudi Arabia',IS:'Iceland',EE:'Estonia',LV:'Latvia',LT:'Lithuania'}
const norm=(c,s)=>c==='HK'?s.replace(/^0+/,'').padStart(4,'0'):s.replace(/[._ ]/g,'-')
const info=new Map()
for(const [c,xs] of Object.entries(fdx))for(const x of xs)for(const r of read(x)){const s=norm(c,r.full.replace(/\.[^.]+$/,(m)=>c==='US'?m:''));const k=c+':'+s;if(!info.has(k)||r.del==='False')info.set(k,{...r,s})}
const bad=/\b(funds?|etfs?|etns?|warrants?|bonds?|certificates?|sicav|ucits|preferred|preference|pref|CDR|BDR|REIT units|subscription rights?|notes?|debentures?|acquisition|blank check|SPAC|investment trust)\b/i
const out=new Map(), drop={}
const tidy=n=>n.replace(/\s+/g,' ').replace(/ (Class|Cl\.?) [A-Z]\d?( Shares?)?$/i,'').replace(/,? (Incorporated|Inc\.?|Corporation|Corp\.?|Ltd\.?|Limited|Co\.?,? ?Ltd\.?|PLC|S\.?A\.?|AG|SE|N\.?V\.?|AB|ASA|A\/S|Oyj|S\.p\.A\.|SpA|Bhd\.?|Tbk\.?)$/i,'').replace(/^PT /,'').replace(/[,&]$/,'').trim()
const put=(c,s,name,market,src,cap,site)=>{const k=c+':'+s;if(!out.has(k))out.set(k,{country:c,symbol:s,name,market,src,cap,site})}
// 1. dotychczasowy katalog: nazwy zostają
for(const x of old){const k=x.country+':'+x.symbol;if(x.country==='PL'){put('PL',x.symbol,x.name,x.market,'gpw','');continue}
  if(/\bCDR \(CAD/i.test(x.name)||/-P[A-Z]?$/.test(x.symbol)&&x.country==='CA'){drop.cdr=(drop.cdr||0)+1;continue}
  const g=gsl[x.country];const t=x.country==='HK'?x.symbol.replace(/^0+/,''):x.symbol
  const base=t.replace(/[-.][A-Z]{1,3}$/,'')
  const hit=g&&([t,t.replace(/-/g,'.'),t.replace(/-/g,'_'),t.replace(/\./g,'_'),t.replace(/[-.]/g,'')].find(a=>g.has(a))??(/[-.]/.test(t)?[...'ABCDR'].flatMap(q=>[base+'_'+q,base+'.'+q]).concat(base).find(a=>g.has(a)):x.country==='DE'?[t.replace(/3$/,''),t.replace(/3$/,'')+'3'].find(a=>a&&g.has(a)):undefined))
  const i=info.get(k);put(x.country,x.symbol,x.name,x.market,hit?g.get(hit).path:'',i?.cap||'',i?.site||'')}
// 2. główne parkiety ze zbioru ikonek
for(const [c,m] of Object.entries(gsl)){if(c==='US')continue;for(const [s0,g] of m){const s=norm(c,s0);const i=info.get(c+':'+s);const name=i?.name||g.en;if(!name||!/[a-z]/i.test(name)){drop.bezNazwy=(drop.bezNazwy||0)+1;continue}
  if(bad.test(name)||bad.test(g.en)){drop.niespolki=(drop.niespolki||0)+1;continue}
  put(c,s,tidy(g.en||name),g.ex==='EURONEXT'?euro[c]:markets[g.ex],g.path,i?.cap||'',i?.site||'')}}
// 3. pozostałe giełdy, ikonka ze strony spółki
for(const [c,lab] of Object.entries(label))for(const x of fdx[c])for(const r of read(x)){if(r.del!=='False'||!r.name||!r.site)continue;if(!(r.isin.startsWith(c)||(!r.isin&&r.country===land[c])))continue;if(r.country!==land[c]&&!r.isin.startsWith(c))continue;if(bad.test(r.name))continue
  const s=norm(c,r.full.replace(/\.[^.]+$/,''));if(!/^[A-Z0-9&-]{1,12}$/.test(s))continue
  if(!out.has(c+':'+s)&&!/Mega|Large|Mid|Small|Micro/.test(r.cap))continue
  if(['ID','TH','MY','IL','SA','TR'].includes(c)&&!/Mega|Large|Mid|Small/.test(r.cap))continue
  put(c,s,tidy(r.name),lab,'',r.cap,r.site)}
const list=[...out.values()];fs.writeFileSync('kandydaci.json',JSON.stringify(list))
const t={};for(const x of list){const q=t[x.country]??={n:0,ikonka:0,strona:0,nic:0};q.n++;x.src?q.ikonka++:x.site?q.strona++:q.nic++}
console.table(t);console.log(list.length,'z ikonką',list.filter(x=>x.src).length,'do pobrania ze stron',new Set(list.filter(x=>!x.src&&x.site).map(x=>x.site)).size,drop)
