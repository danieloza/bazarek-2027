// Oficjalne raporty spółek do zakładki „Analiza AI”. Podaje je SEC (data.sec.gov), za darmo i bez klucza, ale nie
// wpuszcza przeglądarek z innych stron, a jedna spółka to kilka megabajtów. Nasz serwer pobiera je więc raz na kilka
// godzin dla wszystkich, liczy (company-figures.cjs) i oddaje kilkanaście kilobajtów.
// Lista spółek jest na stałe, więc nikt nie zrobi z tego adresu przejścia do innych stron. Danych gracza tu nie ma.
const companies = require('./companies.json')
const { digest, freshness } = require('./company-figures.cjs')
const { createNotes } = require('./company-note.cjs')

const HOUR = 3600
// Raport przychodzi raz na kwartał, więc kilka godzin opóźnienia nic nie zmienia.
const KEEP = 6 * HOUR
// SEC pozwala na 10 pytań na sekundę z jednego adresu. Nam wystarczą cztery.
const GAP = 250
// Po nieudanym pytaniu tyle sekund przerwy. Kto przekroczył limit, temu SEC zamyka dostęp na 10 minut.
const REST = { usual: 60, limit: 600 }

// SEC prosi o podpis z kontaktem. Ustawia go właściciel strony w SEC_USER_AGENT, a w kodzie nie ma niczyich danych.
const signature = () => process.env.SEC_USER_AGENT?.trim() || 'company-facts-client/1.0'
const pad = (cik) => String(cik).padStart(10, '0')

function createCompanyFactsHandler({ wait = (ms) => new Promise((done) => setTimeout(done, ms)) } = {}) {
  const kept = new Map(),
    notes = createNotes()
  // Pytania do SEC idą pojedynczo, z odstępem, także gdy wiele osób otworzy naraz różne spółki.
  let line = Promise.resolve(),
    closed = 0
  const turn = () => {
    const mine = line
    line = line.then(() => wait(GAP))
    return mine
  }
  async function ask(path) {
    await turn()
    if (Date.now() < closed) throw new Error('SEC odpoczywa')
    const answer = await fetch('https://data.sec.gov' + path, {
      headers: { 'User-Agent': signature(), Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    })
    if (answer.status === 403 || answer.status === 429) closed = Date.now() + REST.limit * 1000
    if (!answer.ok) throw new Error('SEC: ' + answer.status)
    return answer.json()
  }
  async function learn(id) {
    const { cik, before, bank } = companies[id]
    const ciks = [cik, before].filter(Boolean)
    const [facts, reports] = await Promise.all([
      Promise.all(ciks.map((cik) => ask(`/api/xbrl/companyfacts/CIK${pad(cik)}.json`))),
      // Bez listy raportów dalej są liczby, tylko odnośniki prowadzą do spisu plików zamiast do samego raportu.
      Promise.all(ciks.map((cik) => ask(`/submissions/CIK${pad(cik)}.json`))).catch(() => undefined),
    ])
    const sources = facts.map((one, i) => ({ cik: ciks[i], facts: one.facts }))
    return publish(id, facts[0].entityName, digest(sources, { bank }), reports)
  }
  // Dwa równoczesne pytania o tę samą spółkę czekają na jedną odpowiedź.
  function entryOf(id) {
    const now = Date.now(),
      old = kept.get(id)
    if (old && now < old.until) return old
    const entry = { until: now + KEEP * 1000, good: old?.good }
    entry.body = learn(id).then(
      (made) => {
        // Bez listy raportów nie wiadomo, czy nie ma nowszego, więc zaraz spróbujemy znowu.
        if (!made.checked) entry.until = Date.now() + REST.usual * 1000
        entry.good = made
        return made
      },
      (error) => {
        entry.until = Date.now() + REST.usual * 1000
        // Poprzednia odpowiedź jest lepsza niż żadna. Strona pokazuje, z kiedy jest.
        if (entry.good) return entry.good
        throw error
      },
    )
    kept.set(id, entry)
    return entry
  }

  return async (request, response) => {
    const say = (status, headers, body) =>
      void response.writeHead(status, { 'X-Content-Type-Options': 'nosniff', ...headers }).end(body)
    if (request.method !== 'GET') return say(405, { Allow: 'GET' })
    const { id, note, ...other } = Object.fromEntries(new URLSearchParams(request.url.split('?')[1]))
    if (
      Object.keys(other).length ||
      !Object.hasOwn(companies, id ?? '') ||
      (note !== undefined && note !== 'pl' && note !== 'en')
    )
      return say(400, { 'Cache-Control': 'no-store' })
    // Bez włączonego modelu nie ma nawet pytania do SEC.
    if (note && !notes.ready()) return say(404, { 'Cache-Control': 'no-store' })
    try {
      const entry = entryOf(id),
        data = await entry.body,
        left = Math.max(30, Math.round((entry.until - Date.now()) / 1000)),
        body = note ? await notes.write(id, data, note) : { ...data, explains: notes.ready() }
      say(
        200,
        {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': `public, max-age=0, s-maxage=${left}, stale-while-revalidate=${24 * HOUR}`,
        },
        JSON.stringify(body),
      )
    } catch {
      say(503, { 'Cache-Control': 'no-store' })
    }
  }
}

// To, co widzi przeglądarka: liczby, a przy każdej numer raportu, z którego pochodzi.
function publish(id, entity, made, reports) {
  const documents = new Map(),
    listed = []
  for (const { cik, filings } of reports ?? []) {
    const { accessionNumber, form, filingDate, reportDate, primaryDocument } = filings.recent
    accessionNumber.forEach((accn, i) => {
      const document = primaryDocument[i]
      if (/^[\w.-]+$/.test(document)) documents.set(accn, document)
      if (reportDate[i])
        listed.push({
          form: form[i],
          period: reportDate[i],
          filed: filingDate[i],
          url: urlOf(+cik, accn, document),
        })
    })
  }
  const filings = {}
  const slim = (value) => {
    if (Array.isArray(value)) return value.map(slim)
    if (!value || typeof value !== 'object') return value
    const { refs, ...rest } = value
    const copy = Object.fromEntries(Object.entries(rest).map(([key, inner]) => [key, slim(inner)]))
    if (!refs) return copy
    for (const { accn, form, filed, cik } of refs)
      filings[accn] ??= { form, filed, url: urlOf(cik, accn, documents.get(accn)) }
    return { ...copy, refs: refs.map(({ accn }) => accn) }
  }
  const figures = slim(made),
    fresh = freshness(
      made,
      listed.sort((a, b) => (a.filed < b.filed ? 1 : -1)),
      Date.now(),
    )
  return {
    id,
    entity,
    cik: companies[id].cik,
    made: Date.now(),
    checked: Boolean(reports),
    ...fresh,
    ...figures,
    filings,
  }
}
// Raport, a gdy nie znamy nazwy jego pliku, strona z listą plików tego raportu.
function urlOf(cik, accn, document) {
  const folder = `https://www.sec.gov/Archives/edgar/data/${cik}/${accn.replaceAll('-', '')}/`
  return folder + (document && /^[\w.-]+$/.test(document) ? document : accn + '-index.htm')
}

module.exports = { createCompanyFactsHandler }
