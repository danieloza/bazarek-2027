// Ceny i ikonki dzikich kart: public/dzikie.json oraz arkusze public/dzikie/N.webp (4x4 ikonki po 96 px).
// Uruchomienie: node research/katalog/dzikie.mjs <folder na pobrane pliki>
// Pobrane pliki zostają w tym folderze. Żeby odświeżyć ceny, podaj pusty folder.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const projekt = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const cache = path.resolve(process.argv[2] ?? '')
if (!process.argv[2]) throw Error('Podaj folder na pobrane pliki.')
fs.mkdirSync(cache, { recursive: true })

const wait = (ms) => new Promise((done) => setTimeout(done, ms))
async function get(url, tries = 7) {
  const file = path.join(cache, crypto.createHash('sha1').update(url).digest('hex').slice(0, 20))
  if (fs.existsSync(file)) return fs.readFileSync(file)
  for (let i = 1; ; i++) {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'katalog-prototyp/1.0', Accept: '*/*' },
      signal: AbortSignal.timeout(90000),
    }).catch((e) => ({ ok: false, status: e.name }))
    if (res.ok) {
      const body = Buffer.from(await res.arrayBuffer())
      fs.writeFileSync(file, body)
      return body
    }
    if (i === tries) throw Error(res.status + ' ' + url)
    await wait(i * 3000)
  }
}
const json = async (url, tries) => JSON.parse((await get(url, tries)).toString('utf8'))
const round = (n) => (n >= 100 ? Math.round(n) : Math.round(n * 100) / 100)

// --- Mieszkania: NBP, ceny transakcyjne na rynku wtórnym, ostatni kwartał w pliku.
function unzip(buffer) {
  const files = new Map()
  let end = buffer.length - 22
  while (buffer.readUInt32LE(end) !== 0x06054b50) end--
  let at = buffer.readUInt32LE(end + 16)
  for (let n = buffer.readUInt16LE(end + 10); n > 0; n--) {
    const [method, size] = [buffer.readUInt16LE(at + 10), buffer.readUInt32LE(at + 20)]
    const [name, extra, note] = [28, 30, 32].map((o) => buffer.readUInt16LE(at + o))
    const local = buffer.readUInt32LE(at + 42)
    const from = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28)
    const data = buffer.subarray(from, from + size)
    files.set(buffer.toString('utf8', at + 46, at + 46 + name), () =>
      (method ? zlib.inflateRawSync(data) : data).toString('utf8'),
    )
    at += 46 + name + extra + note
  }
  return files
}
// Tych miast NBP nie bada. GUS podaje dla nich medianę z rynku wtórnego, ale z dużym opóźnieniem.
async function smaller() {
  const api = 'https://bdl.stat.gov.pl/api/v1/'
  const { results } = await json(api + 'variables/search?subject-id=P3793&lang=pl&format=json&page-size=60')
  const quarters = [1, 2, 3, 4].map(
    (q) => results.find((v) => v.n1 === q + ' kwartał' && v.n2 === 'rynek wtórny' && v.n3 === 'ogółem').id,
  )
  const list = []
  let period = ''
  for (const city of ['Toruń', 'Sopot', 'Gorzów Wielkopolski']) {
    const units = await json(
      api + `units/search?name=${encodeURIComponent(city)}&level=5&lang=pl&format=json`,
    )
    const unit = units.results.find((u) => u.name === 'Powiat m. ' + city)
    const { results: data } = await json(
      api +
        `data/by-unit/${unit.id}?${quarters.map((id) => 'var-id=' + id).join('&')}&year=${new Date().getFullYear()}&year=${new Date().getFullYear() - 1}&lang=pl&format=json`,
    )
    const [latest] = data
      .flatMap(({ id, values }) =>
        values.filter((v) => v.val).map((v) => ({ year: +v.year, q: quarters.indexOf(id), val: v.val })),
      )
      .sort((a, b) => b.year - a.year || b.q - a.q)
    const name = `${['I', 'II', 'III', 'IV'][latest.q]} kw. ${latest.year}`
    if (period && period !== name) throw Error('GUS: różne kwartały dla miast')
    period = name
    list.push([city, Math.round(latest.val)])
    await wait(1500)
  }
  return { period, list }
}
async function cities() {
  const book = unzip(await get('https://static.nbp.pl/dane/rynek-nieruchomosci/ceny_mieszkan.xlsx'))
  const strings = [
    ...book
      .get('xl/sharedStrings.xml')()
      .matchAll(/<si>([\s\S]*?)<\/si>/g),
  ].map((m) => [...m[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((t) => t[1]).join(''))
  const names = [
    ...book
      .get('xl/workbook.xml')()
      .matchAll(/<sheet [^>]*name="([^"]+)"/g),
  ].map((m) => m[1])
  const sheet = book.get(`xl/worksheets/sheet${names.indexOf('Rynek wtórny') + 1}.xml`)()
  const rows = [...sheet.matchAll(/<row [^>]*>([\s\S]*?)<\/row>/g)].map(
    ([, row]) =>
      new Map(
        [...row.matchAll(/<c r="([A-Z]+)\d+"([^>]*)>(?:<f[^>]*>[^<]*<\/f>|<f[^>]*\/>)?<v>([^<]*)<\/v>/g)].map(
          ([, col, type, v]) => [col, type.includes('t="s"') ? strings[v] : v],
        ),
      ),
  )
  // Lewa tabela to ceny ofertowe, druga (od kolumny X) transakcyjne.
  const kinds = rows.find((r) => r.get('Y') === 'Ceny transakcyjne')
  const head = rows.find((r) => r.get('X') === 'Kwartał')
  if (!kinds || !head) throw Error('NBP zmienił układ arkusza „Rynek wtórny”.')
  const last = rows.filter((r) => /^[IV]+ \d{4}$/.test(r.get('X') ?? '')).at(-1)
  const between = [...head].filter(([col]) => col.length === 2 && col >= 'AA' && col <= 'AO')
  const list = [['Y', head.get('Y')], ['Z', head.get('Z')], ...between].map(([col, city]) => [
    city.replace(/\*+$/, ''),
    Math.round(last.get(col)),
  ])
  const [quarter, year] = last.get('X').split(' ')
  return { period: `${quarter} kw. ${year}`, list, other: await smaller() }
}

// --- Karty: ceny rynkowe TCGplayer w dolarach, przeliczone kursem średnim NBP.
// Nazwy z pierwszej wersji listy. Zostają, bo mogą być w zapisanych składach.
const known = {
  'base1-4': 'Charizard · Base Set 4/102',
  'swsh7-215': 'Umbreon VMAX · 215/203',
  'base1-2': 'Blastoise · Base Set 2/102',
  'base1-15': 'Venusaur · Base Set 15/102',
  'base1-10': 'Mewtwo · Base Set 10/102',
  'neo1-9': 'Lugia · Neo Genesis 9/111',
  'swsh7-218': 'Rayquaza VMAX · 218/203',
  'swsh11-186': 'Giratina V · 186/196',
  'sv3pt5-199': 'Charizard ex · 199/165',
}
// Listę i obrazki daje pokemontcg.io, ale jego ceny bywają sprzed miesięcy. Dzisiejsze ma TCGdex, pod nieco innymi numerami.
const fresh = Date.now() - 14 * 864e5
const setIds = { rsv10pt5: 'sv10.5w', zsv10pt5: 'sv10.5b', swsh35: 'swsh3.5', sm35: 'sm3.5' }
async function today(card) {
  const [set, number] = [card.id.slice(0, card.id.lastIndexOf('-')), card.number]
  const modern = setIds[set] ?? set.replace(/^(sv|me)(\d)(?!\d)/, '$10$2').replace(/^(.*\d)pt5$/, '$1.5')
  for (const id of new Set([modern, set]))
    for (const n of new Set([number, number.padStart(3, '0')])) {
      const found = await json(`https://api.tcgdex.net/v2/en/cards/${id}-${encodeURIComponent(n)}`, 1).catch(
        () => null,
      )
      const prices = found?.pricing?.tcgplayer
      const plain = (name) =>
        name
          .toLowerCase()
          .replace(/[^a-z]/g, '')
          .replace(/star$/, '')
      if (!prices || plain(found.name).slice(0, 5) !== plain(card.name).slice(0, 5)) continue
      if (Date.parse(prices.updated) < fresh) continue
      return [
        'holofoil',
        'unlimited-holofoil',
        'normal',
        'unlimited',
        'reverse-holofoil',
        '1st-edition-holofoil',
      ]
        .map((kind) => prices[kind]?.marketPrice)
        .find(Boolean)
    }
}
async function pokemon() {
  const ask = async (q, size, order = '-tcgplayer.prices.holofoil.market') =>
    (
      await json(
        `https://api.pokemontcg.io/v2/cards?${q ? 'q=' + encodeURIComponent(q) + '&' : ''}${order ? `orderBy=${order}&` : ''}pageSize=${size}&select=id,name,number,set,images,tcgplayer`,
      )
    ).data
  const head = await ask(
    Object.keys(known)
      .map((id) => 'id:' + id)
      .join(' OR '),
    20,
    '',
  )
  const lists = [
    Object.keys(known).map((id) => head.find((c) => c.id === id)),
    await ask('set.id:base1 rarity:"Rare Holo"', 20),
    await ask('name:charizard', 30),
    await ask('name:pikachu', 25),
    await ask('name:umbreon OR name:eevee OR name:gengar OR name:mew', 30),
    await ask('rarity:"Special Illustration Rare"', 60),
    await ask('', 110),
  ]
  const found = [...new Map(lists.flat().map((c) => [c?.id, c])).values()].filter(Boolean)
  const prices = new Map()
  const queue = [...found]
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let c; (c = queue.shift());) prices.set(c.id, await today(c))
    }),
  )
  console.log(
    'Pokémon bez dzisiejszej ceny:',
    found.filter((c) => !prices.get(c.id)).length,
    'z',
    found.length,
  )
  // Ta karta praktycznie nie trafia do sprzedaży. Zostaje na liście, bo była na niej od początku.
  const illustrator = { name: 'Pikachu · Illustrator', old: true }
  const cards = found.flatMap((c) => {
    const usd = prices.get(c.id)
    if (!known[c.id] && (!usd || usd < 15)) return []
    const set = c.set.name === 'Base' ? 'Base Set' : c.set.name
    return {
      name: known[c.id] ?? `${c.name.replace(' ★', ' Star')} · ${set} ${c.number}/${c.set.printedTotal}`,
      usd,
      image: c.images.small,
      // Ilustracja zwykłej karty leży w górnym oknie. Przy kartach na całą ramkę to ten sam kadr, czyli głowa postaci.
      crop: [0.11, 0.1, 0.78],
      old: c.id in known,
    }
  })
  return [cards[0], illustrator, ...cards.slice(1)]
}
async function magic() {
  const found = async (q) =>
    (await json('https://api.scryfall.com/cards/search?order=usd&unique=cards&q=' + encodeURIComponent(q)))
      .data
  const alpha = await found('set:lea (!"Black Lotus" or !"Mox Sapphire" or !"Ancestral Recall")')
  await wait(200)
  const unlimited = await found(
    'set:2ed (!"Black Lotus" or !"Mox Sapphire" or !"Mox Jet" or !"Mox Ruby" or !"Mox Pearl" or !"Mox Emerald" or !"Time Walk" or !"Ancestral Recall" or !"Timetwister")',
  )
  await wait(200)
  const reserved = await found(
    'is:reserved game:paper usd>300 -is:digital -set:cei -set:ced -set:lea -set:leb -set:2ed',
  )
  const named = (set) => (c) => ({
    name: `${c.name} · ${set ?? c.set_name}`,
    usd: +(c.prices.usd ?? 0) || undefined,
    image: c.image_uris?.art_crop,
    old: set === 'Alpha',
  })
  return [
    ...alpha.map(named('Alpha')),
    ...unlimited.map(named('Unlimited')),
    ...reserved
      .filter((c) => c.prices.usd)
      .slice(0, 28)
      .map(named()),
  ]
}
async function yugioh() {
  const list = [
    ['Blue-Eyes White Dragon', 'LOB-001'],
    ['Dark Magician', 'LOB-005'],
    ['Red-Eyes Black Dragon', 'LOB-070'],
    ['Exodia the Forbidden One', 'LOB-124'],
    ['Gaia The Fierce Knight', 'LOB-006'],
    ['Raigeki', 'LOB-053'],
    ['Monster Reborn', 'LOB-118'],
    ['Pot of Greed', 'LOB-119'],
    ['Dark Magician Girl', 'MFC-000'],
    ['Summoned Skull', 'MRD-003'],
    ['Mirror Force', 'MRD-138'],
    ['Change of Heart', 'MRD-060'],
    ['Kuriboh', 'MRD-071'],
    ['Jinzo', 'PSV-000'],
    ['Black Luster Soldier - Envoy of the Beginning', 'IOC-025'],
    ['Chaos Emperor Dragon - Envoy of the End', 'IOC-000'],
  ]
  const out = []
  for (const [name, code] of list) {
    const { data } = await json(
      'https://db.ygoprodeck.com/api/v7/cardinfo.php?name=' + encodeURIComponent(name),
    ).catch(() => ({ data: [] }))
    const [set, number] = code.split('-')
    const prints = (data[0]?.card_sets ?? []).filter(
      (s) => s.set_code.startsWith(set + '-') && s.set_code.endsWith(number),
    )
    if (!prints.length) {
      console.log('YGO bez wydania', code)
      continue
    }
    const usd = Math.max(...prints.map((s) => +s.set_price || 0)) || undefined
    const image = data[0].card_images[0].image_url_cropped
    out.push({
      name: `${name.split(' - ')[0]} · ${code}`,
      usd,
      image,
      old: ['LOB-001', 'LOB-005'].includes(code),
    })
    await wait(150)
  }
  return out
}
async function onepiece() {
  const all = await json('https://optcgapi.com/api/allSetCards/')
  const label = (c) => {
    const extra = [...c.card_name.matchAll(/\(([^)]+)\)/g)]
      .map((m) => m[1])
      .filter((t) => !/^([A-Z]+\d+-)?\d+$/.test(t))
    const name = c.card_name
      .replace(/\s*\([^)]*\)/g, '')
      .replace(/\.D\.\s*/, ' D. ')
      .trim()
    return `${name} · ${c.card_set_id}${extra.length ? ' ' + extra.join(' ') : ''}`
  }
  const main = all.find((c) => c.card_image_id === 'OP05-119')
  const top = all
    .filter((c) => +c.market_price > 0 && c !== main)
    .sort((a, b) => b.market_price - a.market_price)
    .slice(0, 14)
  return [main, ...top].map((c) => ({
    name: label(c),
    usd: +c.market_price || undefined,
    image: c.card_image,
    // Kadr kończy się nad napisem „SAMPLE” z oficjalnych skanów.
    crop: [0.22, 0.06, 0.56],
    old: c === main,
  }))
}

// --- Skórki: najniższa oferta na Skinport. Z pięciu stanów bierzemy ten, którego jest tam najwięcej.
const wears = {
  'Factory New': 'FN',
  'Minimal Wear': 'MW',
  'Field-Tested': 'FT',
  'Well-Worn': 'WW',
  'Battle-Scarred': 'BS',
}
// Polskie nazwy z pierwszej wersji listy. Dalej działają w wyszukiwarce.
const polish = {
  'Dragon Lore': 'Smocza wiedza',
  'Gold Arabesque': 'Złoty arabesk',
  'Tiger Tooth': 'Tygrysi kieł',
  Sapphire: 'Szafir',
  Ruby: 'Rubin',
  Emerald: 'Szmaragd',
  'Black Pearl': 'Czarna perła',
}
// Najbardziej znane skórki otwierają listę. Reszta idzie od najdroższej.
const icons =
  `AWP · Dragon Lore;M4A4 · Howl;AWP · Gungnir;AWP · Medusa;AK-47 · Fire Serpent;AK-47 · Case Hardened
AK-47 · Wild Lotus;AK-47 · Gold Arabesque;Karambit · Fade;Karambit · Doppler Sapphire;Butterfly Knife · Doppler Phase 2
Butterfly Knife · Fade;Karambit · Tiger Tooth;M9 Bayonet · Crimson Web;Sport Gloves · Pandora's Box;AK-47 · Redline;AWP · Asiimov
M4A1-S · Knight;M4A1-S · Hot Rod;Desert Eagle · Blaze;Glock-18 · Fade;USP-S · Kill Confirmed;AK-47 · Vulcan;AWP · Lightning Strike
AWP · Fade;AWP · The Prince;M4A1-S · Welcome to the Jungle;Karambit · Gamma Doppler Emerald;Sport Gloves · Vice;AK-47 · Bloodsport`
    .split(/[;\n]/)
    .map((name) => name.trim())
const limits = {
  'AK-47': 32,
  AWP: 34,
  M4A4: 18,
  'M4A1-S': 20,
  'Desert Eagle': 14,
  'USP-S': 12,
  'Glock-18': 12,
}
async function skins() {
  const api = 'https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/'
  const all = await json(api + 'en/skins.json')
  const offers = await json('https://api.skinport.com/v1/items?app_id=730&currency=PLN')
  const byName = new Map()
  for (const o of offers) {
    const [, name, wear] = o.market_hash_name.match(/^(.*?)(?: \(([^)]+)\))?$/)
    const key = name + '|' + (o.version ?? '')
    if (!byName.has(key)) byName.set(key, [])
    byName.get(key).push({ wear, price: o.min_price, count: o.quantity })
  }
  const list = all.flatMap((s) => {
    const [best] = (byName.get(s.name + '|' + (s.phase ?? '')) ?? [])
      .filter((o) => o.price && o.count)
      .sort((a, b) => b.count - a.count)
    if (!best || !s.pattern || !s.image) return []
    return {
      name: `${s.weapon.name} · ${s.pattern.name}${s.phase ? ' ' + s.phase : ''}`,
      price: best.price,
      wear: wears[best.wear],
      alias: polish[s.phase] ?? polish[s.pattern.name],
      group: /Knives|Gloves/.test(s.category?.name ?? '') ? s.category.name : s.weapon.name,
      image: s.image,
      tint: s.rarity?.color,
    }
  })
  const missing = icons.filter((name) => !list.some((s) => s.name === name))
  if (missing.length) console.log('Bez oferty:', missing.join(', '))
  const rest = list.filter((s) => !icons.includes(s.name)).sort((a, b) => b.price - a.price)
  const taken = {}
  const chosen = rest.filter((s) => {
    const limit = limits[s.group] ?? (s.group === 'Knives' ? 150 : s.group === 'Gloves' ? 48 : 4)
    return (taken[s.group] = (taken[s.group] ?? 0) + 1) <= limit
  })
  return [...icons.flatMap((name) => list.find((s) => s.name === name) ?? []), ...chosen]
}

// --- Ikonki
async function draw(items) {
  const out = projekt + '/public/dzikie'
  fs.rmSync(out, { recursive: true, force: true })
  fs.mkdirSync(out, { recursive: true })
  const data = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (next < items.length) {
        const i = next++
        const url = items[i].image
        if (!url) continue
        const body = await get(url).catch((e) => void console.log('obraz', e.message))
        const type = body && (body[0] === 0x89 ? 'png' : body[0] === 0x52 ? 'webp' : 'jpeg')
        if (body) data[i] = `data:image/${type};base64,` + body.toString('base64')
      }
    }),
  )
  // Ikonki idą jedna za drugą, bez dziur po pozycjach bez obrazka.
  const drawn = items.map((item, i) => ({ item, src: data[i] })).filter((x) => x.src)
  const browser = await chromium.launch({ channel: 'chrome' })
  const page = await (await browser.newContext({ offline: true })).newPage()
  for (let i = 0; i < drawn.length; i += 16) {
    const sheet = drawn.slice(i, i + 16).map(({ item, src }) => ({ src, crop: item.crop, tint: item.tint }))
    const webp = await page.evaluate(async (sheet) => {
      const size = 96
      const c = document.createElement('canvas')
      c.width = c.height = size * 4
      const x = c.getContext('2d')
      x.imageSmoothingQuality = 'high'
      for (const [i, { src, crop, tint }] of sheet.entries()) {
        const im = new Image()
        im.src = src
        await im.decode()
        const [w, h] = [im.naturalWidth, im.naturalHeight]
        x.save()
        x.translate((i % 4) * size, Math.floor(i / 4) * size)
        x.beginPath()
        x.rect(0, 0, size, size)
        x.clip()
        if (tint) {
          // Skórka: ciemne tło z poświatą w kolorze rzadkości, broń po skosie, żeby wypełniła kwadrat.
          x.fillStyle = '#15151d'
          x.fillRect(0, 0, size, size)
          const glow = x.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size * 0.72)
          glow.addColorStop(0, tint)
          glow.addColorStop(1, tint + '00')
          x.globalAlpha = 0.62
          x.fillStyle = glow
          x.fillRect(0, 0, size, size)
          x.globalAlpha = 1
          // Obrazki mają szeroki pusty margines, więc liczy się tylko sama broń.
          const t = document.createElement('canvas')
          t.width = w
          t.height = h
          const tx = t.getContext('2d', { willReadFrequently: true })
          tx.drawImage(im, 0, 0)
          const px = tx.getImageData(0, 0, w, h).data
          let [l, r, top, b] = [w, 0, h, 0]
          for (let y = 0; y < h; y += 2)
            for (let a = 0; a < w; a += 2)
              if (px[(y * w + a) * 4 + 3] > 40) {
                l = Math.min(l, a)
                r = Math.max(r, a)
                top = Math.min(top, y)
                b = Math.max(b, y)
              }
          const [bw, bh] = [r - l, b - top]
          const turn = bw / bh > 1.7 ? -Math.PI / 5 : 0
          const spanW = bw * Math.cos(turn) + bh * Math.abs(Math.sin(turn))
          const spanH = bw * Math.abs(Math.sin(turn)) + bh * Math.cos(turn)
          const k = (size * (turn ? 1.04 : 0.9)) / Math.max(spanW, spanH)
          x.translate(size / 2, size / 2)
          x.rotate(turn)
          x.drawImage(im, l, top, bw, bh, (-bw * k) / 2, (-bh * k) / 2, bw * k, bh * k)
        } else {
          const side = crop ? w * crop[2] : Math.min(w, h)
          const [sx, sy] = crop ? [w * crop[0], h * crop[1]] : [(w - side) / 2, (h - side) / 2]
          x.drawImage(im, sx, sy, side, side, 0, 0, size, size)
        }
        x.restore()
      }
      return c.toDataURL('image/webp', 0.8).split(',')[1]
    }, sheet)
    fs.writeFileSync(`${out}/${i / 16}.webp`, Buffer.from(webp, 'base64'))
  }
  await browser.close()
  return new Map(drawn.map(({ item }, i) => [item, i]))
}

const rate = (await json('https://api.nbp.pl/api/exchangerates/rates/a/usd/?format=json')).rates[0]
const housing = await cities()
const unique = (list) => [...new Map(list.map((x) => [x.name, x])).values()]
const groups = await Promise.all([pokemon(), magic(), yugioh(), onepiece()])
const cards = unique(
  groups.flatMap((list, game) =>
    list.map((c) => ({ ...c, game, price: c.usd ? round(c.usd * rate.mid) : undefined })),
  ),
)
// Kolejność: znane karty, potem Pokémon i kolejne gry, w każdej od najdroższej.
cards.sort((a, b) => +b.old - +a.old || (a.old ? 0 : a.game - b.game || (b.price ?? 0) - (a.price ?? 0)))
const weapons = unique(await skins())
const at = await draw([...cards, ...weapons])
const bare = (list) => {
  const copy = [...list]
  while (copy.length > 1 && copy.at(-1) === 0) copy.pop()
  return copy
}
const result = {
  date: new Date().toISOString().slice(0, 10),
  cities: housing,
  // [nazwa, cena w złotych, numer ikonki, stan, polska nazwa do szukania], zero oznacza brak.
  cards: cards.map((c) => bare([c.name, c.price ?? 0, (at.get(c) ?? -1) + 1])),
  skins: weapons.map((s) => bare([s.name, round(s.price), (at.get(s) ?? -1) + 1, s.wear ?? 0, s.alias ?? 0])),
}
fs.writeFileSync(projekt + '/public/dzikie.json', JSON.stringify(result))
console.log(
  `kurs ${rate.mid} (${rate.effectiveDate}), miasta ${housing.list.length} (${housing.period}) + ${housing.other.list.length} (${housing.other.period}), karty ${cards.length} (bez ceny ${cards.filter((c) => !c.price).length}), skórki ${weapons.length}, ikonki ${at.size}`,
)
