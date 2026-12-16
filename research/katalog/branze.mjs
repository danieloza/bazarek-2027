// Dopisuje do public/stocks.json branżę każdej spółki: jeden znak na pozycję, w kolejności listy „stocks”.
// Znak to numer z tablicy „kinds” w src/catalog.ts zapisany w układzie 36, a „0” oznacza brak danych.
// GPW i NewConnect mają sektory giełdy (gpw-sektory.json), reszta branże z FinanceDatabase.
// Parametr: katalog projektu. Uruchamiaj w folderze roboczym z podfolderem fd, opis w README.md obok.
import fs from 'node:fs'
import { csv } from './fd.mjs'
const projekt = process.argv[2]
const [TECH, GRY, CZIPY, WYDOBYCIE, ENERGIA, FINANSE, ZDROWIE, AUTA, ZBROJENIA, ZYWNOSC, HANDEL, MEDIA, BUDOWA, TRANSPORT, PODROZE, PRZEMYSL] =
  Array.from({ length: 16 }, (_, i) => i + 1)

// Sektory giełdy: trzycyfrowy numer, w NewConnect dokładniejszy niż na głównym rynku.
const gpw = [
  [GRY, [650]],
  [TECH, [820, 821, 822, 823, 829, 830, 890, 612]],
  [WYDOBYCIE, [320, 322, 330, 331, 442, 185]],
  [ENERGIA, [210, 212, 220, 222, 230, 290]],
  [FINANSE, [110, 120, 129, 130, 131, 132, 150, 160, 170, 180]],
  [ZDROWIE, [710, 720, 730, 740, 750, 790]],
  [AUTA, [540, 541, 549]],
  [ZYWNOSC, [510, 511, 512, 513, 519, 611]],
  [HANDEL, [520, 521, 522, 529, 530, 531, 532, 539, 590, 610, 620, 621, 622, 629, 660, 690]],
  [MEDIA, [640, 641, 642, 643, 644, 649, 810]],
  [BUDOWA, [140, 141, 142, 149, 410, 411, 412, 413, 414, 415, 419]],
  [TRANSPORT, [430, 431, 432, 439]],
  [PODROZE, [630, 631, 632, 633, 634, 639]],
  [PRZEMYSL, [310, 312, 319, 350, 351, 359, 360, 361, 362, 369, 370, 399, 420, 421, 422, 423, 424, 440, 441, 443, 449, 450]],
]
const sektor = Object.fromEntries(gpw.flatMap(([rodzaj, numery]) => numery.map((n) => [n, rodzaj])))

const branza = {
  Entertainment: MEDIA, 'Internet Media & Services': TECH, Media: MEDIA,
  'Fixed & Integrated Telecom': MEDIA, 'Wireless Telecom': MEDIA,
  'Auto Parts': AUTA, Automobiles: AUTA,
  'Apparel & Luxury Goods': HANDEL, 'Household Durables': HANDEL, 'Leisure Products': PODROZE,
  'Consumer Services': PODROZE, 'Hospitality & Leisure': PODROZE,
  'General & Online Retail': HANDEL, 'Specialty Retail': HANDEL, 'Wholesale Distributors': HANDEL,
  Beverages: ZYWNOSC, 'Food Products': ZYWNOSC, Tobacco: ZYWNOSC,
  'Household Products': HANDEL, 'Personal Care': HANDEL, 'Grocery & Drug Retail': HANDEL,
  'Aerospace & Defense': ZBROJENIA,
  'Building Products': BUDOWA, 'Construction & Engineering': BUDOWA, 'Building Materials': BUDOWA,
  Airlines: TRANSPORT, 'Freight & Logistics': TRANSPORT, 'Rail & Road Transport': TRANSPORT, Shipping: TRANSPORT, 'Transport Infrastructure': TRANSPORT,
  'Semiconductors & Chip Equipment': CZIPY, 'Mining & Metals': WYDOBYCIE,
}
const dzial = {
  'Communication Services': MEDIA, Energy: ENERGIA, Utilities: ENERGIA, Financials: FINANSE, 'Health Care': ZDROWIE,
  Industrials: PRZEMYSL, Materials: PRZEMYSL, 'Information Technology': TECH, 'Real Estate': BUDOWA, 'Consumer Staples': ZYWNOSC,
}
// Baza nie wydziela producentów gier, więc rozpoznaje ich opis działalności. Hazard to nie gry wideo.
const gra = /\b(video|mobile|online|computer|console|pc|digital|social|web|browser|smartphone|casual|multiplayer|interactive|free-to-play|network) ?-?(based )?(and \w+ )?games?\b|\bgame (software|development|developer|publish|studio|content|engine)|\b(develop|publish|produc|operat)\w*[^.]{0,60}\bgames\b|esports/i
const hazard = /casino|gambling|lotter|slot machine|betting|bingo|wager/i
const gry = new Set(['Entertainment', 'Software', 'Internet Media & Services', 'Leisure Products', 'IT Services', 'Media'])
// Poprawki ręczne po przejrzeniu listy: znani producenci gier oraz telewizje i dostawcy kasyn, których opis myli.
const recznie = Object.fromEntries(
  [
    [GRY, 'US:RBLX US:TTWO US:U US:PLTK US:SKLZ US:GRVY JP:7974 JP:9697 JP:9684 JP:3659 JP:7832 JP:9766 JP:3635 JP:6460 HK:9999 US:NTES KR:259960 KR:036570 KR:251270 FR:UBI SE:EMBRAC-B'],
    [MEDIA, 'US:MSGE US:IQ US:BBGI US:CAST CN:600637 CN:000917 CN:600880 CN:002343 JP:4816 JP:3791 GB:FUTR'],
    [TECH, 'US:APLD US:SONY JP:6758 KR:041020 JP:4442'],
    [PODROZE, 'SE:HACK SE:ASMDEE-B'],
  ].flatMap(([r, ids]) => ids.split(' ').map((id) => [id, r])),
)

const fdx = { US: ['NMS', 'NYQ', 'ASE', 'NCM', 'NGM'], JP: ['JPX', 'FKA', 'NAN', 'SAP'], KR: ['KSC', 'KOE'], CN: ['SHH', 'SHZ'], HK: ['HKG'], TW: ['TAI', 'TWO'], AU: ['ASX'], SG: ['SES'], IN: ['NSE', 'NSI'], GB: ['LSE'], DE: ['GER'], FR: ['PAR'], NL: ['AMS'], CH: ['EBS'], DK: ['CPH'], FI: ['HEL'], SE: ['STO'], IT: ['MIL'], ES: ['MCE'], CA: ['TOR'], BE: ['BRU'], NO: ['OSL'], GR: ['ATH'], BR: ['SAO'], AT: ['VIE'], PT: ['LIS'], CZ: ['PRA'], HU: ['BUD'], ZA: ['JNB'], MX: ['MEX'], TR: ['IST'], ID: ['JKT'], TH: ['SET'], MY: ['KLS'], IL: ['TLV'], NZ: ['NZE'], IE: ['ISE'], SA: ['SAU'], IS: ['ICE'], EE: ['TAL'], LV: ['RIS'], LT: ['LIT'] }
const zapis = (kraj, s) => (kraj === 'HK' ? s.replace(/^0+/, '').padStart(4, '0') : s.replace(/[._ ]/g, '-'))
const skrot = (s) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(the|incorporated|inc|corporation|corp|company|co|limited|ltd|plc|s\.?a|ag|se|n\.?v|ab|asa|a\/s|oyj|s\.?p\.?a|holdings?|group|adr|class [a-c]|common stock)\b/g, '')
    .replace(/[^a-z0-9]/g, '')
function rodzaj([, , opis, , sector, , industry]) {
  const poczatek = opis.slice(0, 420)
  if (gry.has(industry) && gra.test(poczatek) && !hazard.test(poczatek)) return GRY
  // Wyposażenie domu miesza w bazie deweloperów, elektronikę i meble.
  if (industry === 'Household Durables') {
    if (/homebuild|residential|builds? homes|housing/i.test(poczatek)) return BUDOWA
    if (/electronic|audio|television/i.test(poczatek)) return TECH
  }
  return branza[industry] ?? dzial[sector] ?? 0
}
const symbole = new Map()
const nazwy = new Map()
for (const [kraj, pliki] of Object.entries(fdx))
  for (const plik of pliki)
    for (const w of [...csv(fs.readFileSync('fd/' + plik + '.csv', 'utf8'))].slice(1)) {
      const r = rodzaj(w)
      if (!r) continue
      const id = kraj + ':' + zapis(kraj, kraj === 'US' ? w[0] : w[0].replace(/\.[^.]+$/, ''))
      if (!symbole.has(id) || w[21] === 'False') symbole.set(id, r)
      const n = skrot(w[1])
      if (n.length > 4 && !nazwy.has(n)) nazwy.set(n, r)
    }

const cel = projekt + '/public/stocks.json'
const katalog = JSON.parse(fs.readFileSync(cel, 'utf8'))
const gielda = JSON.parse(fs.readFileSync(new URL('./gpw-sektory.json', import.meta.url), 'utf8'))
const ile = Array(17).fill(0)
const kinds = katalog.stocks.map(([m, symbol, nazwa]) => {
  const [kraj, rynek] = katalog.markets[m]
  const id = kraj + ':' + symbol
  const r =
    rynek === 'GPW' || rynek === 'NewConnect'
      ? sektor[gielda[rynek === 'GPW' ? 'gpw' : 'newconnect'][symbol]] ?? 0
      : recznie[id] ?? symbole.get(kraj + ':' + zapis(kraj, symbol)) ?? nazwy.get(skrot(nazwa)) ?? 0
  ile[r]++
  return r
})
katalog.kinds = kinds.map((r) => r.toString(36)).join('')
fs.writeFileSync(cel, JSON.stringify(katalog))
console.log('bez branży', ile[0], 'z', kinds.length, 'rozkład', ile.slice(1).join(' '))
