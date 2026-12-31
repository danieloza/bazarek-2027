import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

// Wycinki prawdziwych danych SEC (własność publiczna) i sposób na zmyślone raporty do trudnych przypadków.
export const load = createRequire(import.meta.url)
export const companyFile = (id: 'AAPL' | 'AMZN') =>
  JSON.parse(readFileSync(new URL(`./company/${id}.json`, import.meta.url), 'utf8'))

type Row = { start?: string; end: string; val: number; accn: string; form: string; filed: string }
export type Tags = Record<string, Row[]>
// Raport złożony miesiąc po końcu okresu. Numer raportu to jego rodzaj i data.
export const row = (
  start: string | undefined,
  end: string,
  val: number,
  form = '10-Q',
  filed?: string,
): Row => {
  const day = filed ?? new Date(Date.parse(end) + 30 * 864e5).toISOString().slice(0, 10)
  return { ...(start && { start }), end, val, form, filed: day, accn: `${form}/${day}` }
}
export const factsOf = (tags: Tags, unit = 'USD', norm = 'us-gaap') => ({
  [norm]: Object.fromEntries(Object.entries(tags).map(([tag, rows]) => [tag, { units: { [unit]: rows } }])),
})
// Spółka z rokiem kalendarzowym: lata, a po nich trzy kwartały 2026. Każdy rok ma też 9 miesięcy z raportu za III kw.
export function plain(tag: string, years: Record<number, number>, quarters: number[] = []): Tags {
  const rows = Object.entries(years).flatMap(([year, val]) => [
    row(`${year}-01-01`, `${year}-12-31`, val, '10-K'),
    row(`${year}-01-01`, `${year}-09-30`, val * 0.7),
    row(`${year}-07-01`, `${year}-09-30`, val * 0.25),
  ])
  const ends = ['2026-03-31', '2026-06-30', '2026-09-30'],
    starts = ['2026-01-01', '2026-04-01', '2026-07-01']
  let sum = 0
  quarters.forEach((val, i) => {
    sum += val
    rows.push(row(starts[i], ends[i], val), row('2026-01-01', ends[i], sum))
  })
  return { [tag]: rows }
}
export const moments = (tag: string, values: Record<string, number>): Tags => ({
  [tag]: Object.entries(values).map(([end, val]) => row(undefined, end, val)),
})
// Odpowiedź naszego serwera policzona z prawdziwego wycinka, dokładnie ta, którą dostaje strona. Data sprawdzenia
// i świeżość są stałe, żeby testy nie zaczęły padać, gdy wycinek się zestarzeje.
export async function answerOf(id: 'AAPL' | 'AMZN') {
  const { createCompanyFactsHandler } = load('../api/company-facts.cjs'),
    { facts, submissions } = companyFile(id),
    real = globalThis.fetch
  let text = ''
  globalThis.fetch = async (url) => Response.json(String(url).includes('/submissions/') ? submissions : facts)
  try {
    const response = { writeHead: () => response, end: (body: string) => void (text = body) }
    await createCompanyFactsHandler({ wait: async () => {} })({ url: '/?id=' + id, method: 'GET' }, response)
  } finally {
    globalThis.fetch = real
  }
  return {
    ...JSON.parse(text),
    made: Date.parse('2026-12-22T14:00:00Z'),
    checked: true,
    old: false,
    newer: null,
  }
}
