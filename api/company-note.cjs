// Opis wyników prostymi słowami, pisany przez model językowy. Domyślnie wyłączony: strona działa wtedy na zdaniach
// składanych z liczb. Włączają go COMPANY_NOTE_URL i COMPANY_NOTE_MODEL, na przykład darmowa Ollama na własnym
// komputerze. Model dostaje tylko gotowe liczby z publicznych raportów, nigdy danych gracza. Niczego nie liczy, a tekst
// z liczbą, której nie dostał, nie trafia na stronę.
const LIMIT = 900
const words = {
  pl: {
    locale: 'pl-PL',
    units: { B: 'mld', M: 'mln' },
    lines: {
      revenue: 'Przychody',
      net: 'Zysk netto (ujemny to strata)',
      fcf: 'Wolna gotówka po inwestycjach',
      debt: 'Dług',
      cash: 'Gotówka',
      oper: 'Marża operacyjna',
      share: 'Marża netto',
    },
    spans: { quarter: 'ostatni kwartał', ttm: 'ostatnie 12 miesięcy', year: 'ostatni rok obrotowy' },
    before: 'rok wcześniej',
    change: 'zmiana',
    end: 'Dane do dnia',
    ask: `Wyjaśnij po polsku te wyniki komuś, kto nie zna się na finansach. Napisz od 3 do 5 krótkich zdań zwykłym
tekstem, bez list i nagłówków. Używaj tylko liczb z listy i przepisuj je dokładnie razem z jednostką. Niczego nie
licz, nie zaokrąglaj i nie dodawaj od siebie. Nie pisz „dwukrotnie”, „połowa” ani podobnie. Nie podawaj przyczyn,
których nie ma na liście, nie prognozuj i niczego nie doradzaj.`,
  },
  en: {
    locale: 'en-US',
    units: { B: 'billion', M: 'million' },
    lines: {
      revenue: 'Revenue',
      net: 'Net income (negative means a loss)',
      fcf: 'Free cash flow',
      debt: 'Debt',
      cash: 'Cash',
      oper: 'Operating margin',
      share: 'Net margin',
    },
    spans: { quarter: 'latest quarter', ttm: 'last 12 months', year: 'latest fiscal year' },
    before: 'a year earlier',
    change: 'change',
    end: 'Data up to',
    ask: `Explain these results in English to someone who knows nothing about finance. Write 3 to 5 short sentences of
plain text, without lists or headings. Use only numbers from the list and copy them exactly with their unit. Do not
calculate, round or add anything. Do not write "doubled", "half" or similar. Do not give reasons that are not on the
list, do not forecast and do not give advice.`,
  },
}

// Lista faktów dla modelu. Te same zaokrąglenia ma strona.
function factsFor(name, data, lang) {
  const { locale, units, lines, spans, before, change, end } = words[lang]
  const digits = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const money = (v) => {
    const [size, unit] = Math.abs(v) >= 1e9 ? [1e9, units.B] : [1e6, units.M]
    return `${digits.format(v / size)} ${unit} ${data.currency}`
  }
  const share = (v) => digits.format(v * 100) + '%'
  const line = (label, { now, before: old, change: by } = {}, show = money, span) => {
    if (!now) return []
    const more = [old && `${before}: ${show(old.v)}`, by && show === money && `${change}: ${share(by)}`]
    return [
      `${label}${span ? `, ${spans[span]}` : ''}: ${show(now.v)}${more.filter(Boolean).length ? ` (${more.filter(Boolean).join(', ')})` : ''}`,
    ]
  }
  const main = data.yearly ? 'year' : 'quarter',
    long = data.yearly ? 'year' : 'ttm'
  const day = new Date(data.end).toLocaleDateString(locale, { dateStyle: 'long', timeZone: 'UTC' })
  return [
    name,
    `${end}: ${day}`,
    ...line(lines.revenue, data.lines.revenue[main], money, main),
    ...line(lines.net, data.lines.net[main], money, main),
    ...line(lines.oper, data.margins.oper?.[main], share, main),
    ...(data.margins.oper?.[main].now ? [] : line(lines.share, data.margins.net[main], share, main)),
    ...line(lines.fcf, data.lines.fcf?.[long], money, long),
    ...line(lines.debt, data.state.debt ?? undefined),
    ...line(lines.cash, data.state.cash ?? undefined),
  ].join('\n')
}

// Każda liczba razem z jednostką. Spacje i przecinki zależą od języka, więc porównujemy same cyfry z kropką.
const unitName = {
  billion: 'mld',
  mld: 'mld',
  miliard: 'mld',
  million: 'mln',
  mln: 'mln',
  milion: 'mln',
  '%': '%',
  percent: '%',
  procent: '%',
}
function numbersIn(text, lang) {
  const found = text.matchAll(
    /(\d(?:[\d.,\u00a0\u202f ]*\d)?)[\s\u00a0\u202f]*(%|billion|million|percent|procent|mld|mln|miliard|milion)?/gi,
  )
  return [...found].map(([, digits, unit = '']) => {
    const plain = digits.replace(/[\s\u00a0\u202f]/g, '')
    const value = lang === 'pl' ? plain.replaceAll('.', '').replace(',', '.') : plain.replaceAll(',', '')
    return [String(Number(value)), unitName[unit.toLowerCase()] ?? '']
  })
}
const counting =
  /dwukrot|trzykrot|kilkukrot|podwoi|potroi|połow|dwa razy|trzy razy|doubl|tripl|\bhalf\b|\bhalved\b|\btwice\b|\bthrice\b/i
// \b nie zna polskich liter, więc granice słów są opisane wprost.
const advice =
  /(?<!\p{L})(kup|kupuj|sprzedaj|sprzedawaj|warto (kupić|sprzedać)|rekomend\p{L}*|polecam\p{L}*|(buy|sell|hold) (the |this |its )?(stock|shares?)|recommend\p{L}*|should invest)(?!\p{L})/iu
// Czego brakuje tekstowi modelu, żeby trafił na stronę. Pusty wynik to zgoda.
function faultOf(text, facts, lang) {
  if (!text || text.length > LIMIT) return 'length'
  if (/https?:|www\.|[<>{}[\]]/i.test(text)) return 'form'
  if (counting.test(text)) return 'words'
  if (advice.test(text)) return 'advice'
  const known = numbersIn(facts, lang),
    pairs = new Set(known.map(String))
  // Liczba bez jednostki też musi być na liście: rok, „12 miesięcy” albo „10-K”.
  for (const [value, unit] of numbersIn(text, lang))
    if (unit ? !pairs.has(String([value, unit])) : !known.some(([v]) => v === value)) return 'number'
  return ''
}

function createNotes() {
  const kept = new Map()
  // Model na domowym komputerze pisze jeden tekst naraz.
  let line = Promise.resolve()
  const settings = () => {
    const { COMPANY_NOTE_URL: url, COMPANY_NOTE_MODEL: model, COMPANY_NOTE_KEY: key } = process.env
    return url && model && /^https?:\/\//.test(url) ? { url, model, key } : undefined
  }
  async function ask({ url, model, key }, facts, lang) {
    const answer = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(key && { Authorization: 'Bearer ' + key }) },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 500,
        // Model, który najpierw długo myśli, nie zdążyłby odpowiedzieć.
        reasoning_effort: 'none',
        messages: [
          { role: 'system', content: words[lang].ask },
          { role: 'user', content: facts },
        ],
      }),
      signal: AbortSignal.timeout(Number(process.env.COMPANY_NOTE_TIMEOUT) || 60_000),
    })
    if (!answer.ok) throw new Error('Model: ' + answer.status)
    const { choices } = await answer.json()
    return String(choices?.[0]?.message?.content ?? '')
      .replace(/<think>[\s\S]*?<\/think>/g, '')
      .replace(/[*_#`]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  }
  async function make(name, data, lang) {
    const given = settings(),
      facts = factsFor(name, data, lang)
    for (let i = 0; i < 2; i++) {
      const text = await ask(given, facts, lang)
      if (!faultOf(text, facts, lang)) return { text, model: given.model }
    }
    // Model dwa razy napisał coś, czego nie ma w raporcie. Lepiej nic niż zmyślona liczba.
    return { text: null, model: given.model }
  }
  return {
    ready: () => Boolean(settings()),
    write(name, data, lang) {
      const key = [name, lang, data.end, settings().model, Object.keys(data.filings).sort()].join()
      if (!kept.has(key)) {
        const made = line.then(() => make(name, data, lang))
        line = made.catch(() => {})
        kept.set(key, made)
        made.catch(() => kept.delete(key))
      }
      return kept.get(key)
    },
  }
}

module.exports = { createNotes, factsFor, faultOf, numbersIn }
