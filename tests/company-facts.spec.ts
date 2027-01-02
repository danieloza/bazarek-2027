import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { assets } from '../src/cfd/market'
import { companyFile, load } from './company.base'

// Funkcja serwera z raportami spółek. SEC i model są podstawione, więc nic nie wychodzi do internetu.
test.skip(({ isMobile, browserName }) => isMobile || browserName === 'webkit', 'Bez przeglądarki.')

const { createCompanyFactsHandler } = load('../api/company-facts.cjs')
const { faultOf, factsFor, numbersIn } = load('../api/company-note.cjs')
const companies: Record<string, { cik: number; before?: number; bank?: true }> = load('../api/companies.json')

const now = Date.parse('2026-12-31T12:00:00Z')
const clock = Date.now
const HOUR = 3_600_000
let time: number, asked: { url: string; headers: Headers; body?: string }[], status: number, pauses: number[]
let reports: boolean, model: (body: string) => string
test.beforeEach(() => {
  time = now
  asked = []
  pauses = []
  status = 200
  reports = true
  model = () => ''
  Date.now = () => time
  for (const key of ['SEC_USER_AGENT', 'COMPANY_NOTE_URL', 'COMPANY_NOTE_MODEL', 'COMPANY_NOTE_KEY'])
    delete process.env[key]
  globalThis.fetch = async (input, init) => {
    const url = String(input)
    asked.push({ url, headers: new Headers(init?.headers), body: init?.body as string })
    if (url.startsWith('http://model.test'))
      return Response.json({ choices: [{ message: { content: model(String(init?.body)) } }] })
    if (status !== 200) return new Response('', { status })
    const { facts, submissions } = companyFile('AAPL')
    if (!url.includes('/submissions/')) return Response.json(facts)
    return reports ? Response.json(submissions) : new Response('', { status: 500 })
  }
})
test.afterEach(() => {
  Date.now = clock
})
const start = () => {
  const handler = createCompanyFactsHandler({
    wait: async (ms: number) => void pauses.push(ms),
  })
  return async (query: string, method = 'GET') => {
    const made = { status: 0, headers: new Headers(), text: '' }
    const response = {
      writeHead: (code: number, headers: Record<string, string>) => {
        made.status = code
        made.headers = new Headers(headers)
        return response
      },
      end: (body = '') => void (made.text = body),
    }
    await handler({ url: '/' + query, method }, response)
    return { ...made, json: () => JSON.parse(made.text) }
  }
}
const withModel = () => {
  process.env.COMPANY_NOTE_URL = 'http://model.test/v1/chat/completions'
  process.env.COMPANY_NOTE_MODEL = 'maly-model'
}

test('każda spółka z listy jest w grze jako akcja ze Stanów, a każda taka akcja jest na liście', () => {
  // Te nie mają w SEC liczb do policzenia: są na giełdzie od niedawna albo składają raporty w innej postaci.
  const silent = ['SPCX', 'ANT', 'CBRS', 'SKHY', 'IBN', 'CNI']
  const american = assets
    .filter(({ market, group }) => market === 'usa' && group === 'Akcje')
    .map(({ id }) => id)
    .filter((id) => !silent.includes(id))
  expect(Object.keys(companies).sort()).toEqual(american.sort())
  const ciks = Object.values(companies).map(({ cik }) => cik)
  expect(new Set(ciks).size).toBe(ciks.length)
})

test('oddaje policzone liczby, a przy każdej raport z datą i odnośnikiem do SEC', async () => {
  const answer = await start()('?id=AAPL')
  expect(answer.status).toBe(200)
  const data = answer.json()
  expect(data).toMatchObject({
    id: 'AAPL',
    entity: 'Apple Inc.',
    cik: 320193,
    old: false,
    newer: null,
    checked: true,
  })
  expect(data).toMatchObject({ made: now, explains: false })
  const { now: revenue } = data.lines.revenue.year
  expect(revenue.v).toBe(478_834e6)
  expect(data.filings[revenue.refs[0]]).toEqual({
    form: '10-K',
    filed: '2026-11-03',
    url: 'https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm',
  })
  // Każda liczba ma źródło, które jest na liście raportów.
  const walk = (value: unknown): void => {
    if (!value || typeof value !== 'object') return
    if ('v' in value) {
      const { refs } = value as unknown as { refs: string[] }
      expect(refs.length).toBeGreaterThan(0)
      for (const accn of refs) expect(data.filings[accn].url).toMatch(/^https:\/\/www\.sec\.gov\/Archives\//)
    }
    Object.values(value).forEach(walk)
  }
  walk({ ...data, filings: undefined })
  // Z kilku megabajtów zostaje kilkanaście kilobajtów.
  expect(answer.text.length).toBeLessThan(25_000)
})

test('pyta tylko SEC, raz na spółkę, z odstępem i bez niczyich danych', async () => {
  const call = start()
  await Promise.all([call('?id=AAPL'), call('?id=AAPL'), call('?id=AAPL')])
  expect(asked.map(({ url }) => url)).toEqual([
    'https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json',
    'https://data.sec.gov/submissions/CIK0000320193.json',
  ])
  expect(asked[0].headers.get('User-Agent')).toBe('company-facts-client/1.0')
  // Co najmniej 100 ms, bo limit SEC to 10 pytań na sekundę.
  expect(pauses).toHaveLength(2)
  expect(Math.min(...pauses)).toBeGreaterThanOrEqual(100)
  await call('?id=MSFT')
  expect(asked).toHaveLength(4)
})
test('podpis dla SEC ustawia właściciel strony', async () => {
  process.env.SEC_USER_AGENT = 'Moja Strona kontakt@przyklad.test'
  await start()('?id=AAPL')
  expect(asked[0].headers.get('User-Agent')).toBe('Moja Strona kontakt@przyklad.test')
})
test('Exxon ma dwa numery, więc pytania są o oba', async () => {
  await start()('?id=XOM')
  expect(asked.map(({ url }) => url.match(/CIK0*(\d+)/)![1])).toEqual([
    '2115436',
    '34088',
    '2115436',
    '34088',
  ])
})

test('odpowiedź żyje sześć godzin, także na serwerach pośrednich', async () => {
  const call = start()
  const first = await call('?id=AAPL')
  expect(first.headers.get('Cache-Control')).toBe(
    'public, max-age=0, s-maxage=21600, stale-while-revalidate=86400',
  )
  time = now + 5.9 * HOUR
  const later = await call('?id=AAPL')
  // Serwer pośredni nie może trzymać dłużej niż nasz.
  expect(later.headers.get('Cache-Control')).toContain('s-maxage=360,')
  expect(asked).toHaveLength(2)
  time = now + 6.1 * HOUR
  await call('?id=AAPL')
  expect(asked).toHaveLength(4)
})
test('gdy SEC milknie, zostaje poprzednia odpowiedź z jej datą', async () => {
  const call = start()
  await call('?id=AAPL')
  time = now + 7 * HOUR
  status = 500
  const answer = await call('?id=AAPL')
  expect(answer.status).toBe(200)
  expect(answer.json().made).toBe(now)
  expect(answer.headers.get('Cache-Control')).toContain('s-maxage=60,')
})
test('bez poprzedniej odpowiedzi jest błąd, którego nikt nie zapamięta, i przerwa', async () => {
  const call = start()
  status = 500
  const answer = await call('?id=AAPL')
  expect([answer.status, answer.text, answer.headers.get('Cache-Control')]).toEqual([503, '', 'no-store'])
  const count = asked.length
  await call('?id=AAPL')
  expect(asked).toHaveLength(count)
  status = 200
  time += 61_000
  expect((await call('?id=AAPL')).status).toBe(200)
})
test('po przekroczeniu limitu SEC przez 10 minut nie ma żadnych pytań, także o inne spółki', async () => {
  const call = start()
  status = 429
  await call('?id=AAPL')
  const count = asked.length
  status = 200
  time += 9 * 60_000
  expect((await call('?id=MSFT')).status).toBe(503)
  expect(asked).toHaveLength(count)
  time += 2 * 60_000
  expect((await call('?id=MSFT')).status).toBe(200)
})
test('bez listy raportów są liczby, a odnośnik prowadzi do spisu plików', async () => {
  reports = false
  const answer = await start()('?id=AAPL'),
    data = answer.json()
  expect(data).toMatchObject({ checked: false, newer: null })
  expect(data.filings['0000320193-26-000026'].url).toBe(
    'https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm',
  )
  expect(answer.headers.get('Cache-Control')).toContain('s-maxage=60,')
})

test('nieznane pytania odpadają, zanim ktokolwiek zapyta SEC', async () => {
  const call = start()
  for (const query of [
    '',
    '?id=CDR',
    '?id=aapl',
    '?id=toString',
    '?id=__proto__',
    '?id=../submissions',
    '?id=AAPL&cik=1',
    '?id=AAPL&note=de',
    '?note=pl',
    '?id=https://example.com',
  ])
    expect((await call(query)).status, query).toBe(400)
  expect((await call('?id=AAPL', 'POST')).status).toBe(405)
  expect(asked).toHaveLength(0)
})
test('w kodzie funkcji nie ma adresu e-mail ani klucza', () => {
  for (const file of ['company-facts', 'company-figures', 'company-note'])
    expect(readFileSync(`api/${file}.cjs`, 'utf8')).not.toMatch(/[\w.]+@[\w-]+\.\w+|sk-[\w-]{8,}/)
})

test('model: wyłączony nie istnieje, a włączony dostaje tylko liczby z raportu', async () => {
  expect((await start()('?id=AAPL&note=pl')).status).toBe(404)
  expect(asked).toHaveLength(0)
  withModel()
  process.env.COMPANY_NOTE_KEY = 'tajny-klucz'
  model = () => 'Apple sprzedało w kwartale za 114,5 mld USD.'
  const call = start()
  expect((await call('?id=AAPL')).json().explains).toBe(true)
  const answer = await call('?id=AAPL&note=pl')
  expect(answer.json()).toEqual({ text: 'Apple sprzedało w kwartale za 114,5 mld USD.', model: 'maly-model' })
  const sent = asked.at(-1)!
  expect(sent.headers.get('Authorization')).toBe('Bearer tajny-klucz')
  expect(sent.body).toContain('114,5 mld USD')
  // Klucz zostaje na serwerze.
  expect(answer.text + JSON.stringify([...answer.headers])).not.toContain('tajny-klucz')
  const count = asked.length
  await call('?id=AAPL&note=pl')
  expect(asked).toHaveLength(count)
})
test('model: tekst ze zmyśloną liczbą nie trafia na stronę', async () => {
  withModel()
  model = () => 'Apple sprzedało w kwartale za 120 mld USD.'
  const answer = await start()('?id=AAPL&note=pl')
  expect(answer.json()).toEqual({ text: null, model: 'maly-model' })
  // Jedna szansa na poprawkę.
  expect(asked.filter(({ url }) => url.startsWith('http://model.test'))).toHaveLength(2)
})
test('model: awaria nie psuje samych liczb', async () => {
  withModel()
  model = () => {
    throw new Error('padł')
  }
  const call = start()
  expect((await call('?id=AAPL&note=en')).status).toBe(503)
  expect((await call('?id=AAPL')).status).toBe(200)
})
test('strażnik liczb łapie obce liczby, jednostki, mnożniki i porady', async () => {
  const data = (await start()('?id=AAPL')).json(),
    pl = factsFor('AAPL', data, 'pl'),
    en = factsFor('AAPL', data, 'en')
  expect(pl).toContain(
    'Przychody, ostatni kwartał: 114,5 mld USD (rok wcześniej: 102,5 mld USD, zmiana: 11,7%)',
  )
  expect(en).toContain(
    'Revenue, latest quarter: 114.5 billion USD (a year earlier: 102.5 billion USD, change: 11.7%)',
  )
  const good = 'W ostatnim kwartale Apple sprzedało za 114,5 mld USD, o 11,7% więcej niż rok wcześniej.'
  expect(faultOf(good, pl, 'pl')).toBe('')
  expect(faultOf('Revenue reached 114.5 billion USD, up 11.7% from a year earlier.', en, 'en')).toBe('')
  // Dzień, do którego są dane, też jest na liście.
  expect(faultOf('Dane są do 26 września 2026 roku.', pl, 'pl')).toBe('')
  for (const [text, fault] of [
    ['Sprzedaż wyniosła 114,5 mln USD.', 'number'],
    ['Sprzedaż wzrosła o 12%.', 'number'],
    ['Sprzedaż wyniosła 1145 mld USD.', 'number'],
    ['Do 2030 roku urośnie dalej.', 'number'],
    ['Zysk urósł dwukrotnie.', 'words'],
    ['Warto kupić te akcje.', 'advice'],
    ['Więcej na https://example.com', 'form'],
    ['a'.repeat(901), 'length'],
    ['', 'length'],
  ])
    expect(faultOf(text, pl, 'pl'), text).toBe(fault)
  expect(faultOf('Profit doubled.', en, 'en')).toBe('words')
  expect(faultOf('You should buy the stock.', en, 'en')).toBe('advice')
})
test('liczby w tekście czytają się tak samo z odstępami i bez', () => {
  expect(numbersIn('1 145,3 mld i 7%', 'pl')).toEqual([
    ['1145.3', 'mld'],
    ['7', '%'],
  ])
  expect(numbersIn('1,145.3 billion and 7 percent', 'en')).toEqual([
    ['1145.3', 'mld'],
    ['7', '%'],
  ])
})
