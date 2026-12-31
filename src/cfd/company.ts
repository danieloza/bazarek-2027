import listed from '../../api/companies.json' with { type: 'json' }
import { amount, share } from './format'
import { offline } from './net'
import { language, local, tr } from '../lang'

// Raporty spółek z SEC. Liczby przychodzą policzone z api/company-facts.cjs, a tu powstają z nich zdania. Każde zdanie
// składa program, więc nie ma w nim liczby, której nie ma w raporcie.
export type Fig = {
  v: number
  start?: string
  end: string
  // Numery raportów, z których pochodzi liczba.
  refs: string[]
  how?: 'difference' | 'ttm' | 'long' | 'restricted'
}
export type Pair = {
  now: Fig | null
  before: Fig | null
  change: number | null
  why?: 'missing' | 'sign' | 'parts'
  // O ile dni różnią się porównywane okresy.
  uneven?: number
}
export type Period = 'quarter' | 'ttm' | 'year'
export type Line = 'revenue' | 'gross' | 'oper' | 'net' | 'cfo' | 'capex' | 'fcf'
export type Margin = 'gross' | 'oper' | 'net'
export type State = 'cash' | 'equity' | 'assets' | 'debt' | 'netDebt'
type Seen = { v: number; end: string; refs: string[]; ttm?: true }
export type Case = {
  growth: Seen & { base: number }
  margin: Seen
  revenue: number
  profit: number
  scale?: number
}
export type Fact = {
  code: 'revenue' | 'oper' | 'net' | 'fcf' | 'debt' | 'netCash'
  now: number
  before?: number
  end: string
  refs: string[]
}
export type Scenarios = {
  none?: undefined
  base: Fig
  kind: 'oper' | 'net'
  margin: Fig
  profit: Fig
  years: number
  up: Case
  down: Case
}
type Report = { form: string; filed: string; url: string }
export type Company = {
  id: string
  entity: string
  // Kiedy serwer przeczytał raporty i czy udało mu się sprawdzić, że nie ma nowszego.
  made: number
  checked: boolean
  old: boolean
  newer: (Report & { period: string }) | null
  currency: string
  bank: boolean
  end: string | null
  year: string | null
  // Spółki zagraniczne podają liczby tylko raz w roku.
  yearly: boolean
  // Czego bank nie podaje, to jest puste.
  lines: Record<Line, Record<Period, Pair> | null>
  margins: Record<Margin, Record<Period, Pair> | null>
  state: Record<State, Pair | null>
  past: { end: string; revenue: Fig | null; oper: Fig | null; net: Fig | null }[]
  scenarios: { none: 'base' | 'short' | 'margin' } | Scenarios
  facts: { up: Fact[]; down: Fact[] }
  filings: Record<string, Report>
  explains: boolean
}

export const covered = Object.keys(listed)
export const covers = (id: string) => Object.hasOwn(listed, id)

// Raport zmienia się raz na kwartał, więc w jednej wizycie wystarczy zapytać raz.
const kept = new Map<string, Promise<Company>>()
async function ask<T>(query: string, patience: number): Promise<T> {
  if (offline) throw Error('Bez internetu nie ma raportów.')
  const answer = await fetch('./api/company-facts?' + query, { signal: AbortSignal.timeout(patience) })
  if (!answer.ok) throw Error('Serwer nie podał raportów.')
  return (await answer.json()) as T
}
export function companyOf(id: string) {
  const old = kept.get(id)
  if (old) return old
  const asked = ask<Company>(`id=${id}`, 25_000)
  kept.set(id, asked)
  asked.catch(() => kept.delete(id))
  return asked
}
// Objaśnienie od modelu językowego, jeśli właściciel strony go włączył. Pusty tekst: model wymyślił liczbę i jego
// odpowiedź nie przeszła kontroli.
export const noteOf = (id: string) =>
  ask<{ text: string | null; model: string }>(`id=${id}&note=${language.view()}`, 90_000)

// Zapis kwot, dat i zmian
const signs: Record<string, string> = { USD: '$', EUR: '€' }
export function money(v: number, currency: string) {
  const size = Math.abs(v),
    // Zaokrąglenie nie może dać „1000,0 mln”.
    [unit, whole] =
      size >= 999.95e9 ? [tr('bln'), 1e12] : size >= 999.95e6 ? [tr('mld'), 1e9] : [tr('mln'), 1e6],
    text = amount(size / whole, size / whole < 9.995 ? 2 : 1),
    sign = v < 0 ? '-' : '',
    mark = signs[currency] ?? currency
  if (language.view() === 'pl') return `${sign}${text}\u00a0${unit}\u00a0${mark}`
  return signs[currency] ? `${sign}${mark}${text}${unit}` : `${sign}${text}${unit}\u00a0${mark}`
}
// Podziałka wykresu: jedna jednostka dla całej osi, więc przy liczbach wystarczą same cyfry.
export function scaleOf(top: number, currency: string) {
  const [unit, whole] = top >= 1e12 ? [tr('bln'), 1e12] : top >= 1e9 ? [tr('mld'), 1e9] : [tr('mln'), 1e6]
  const mark = signs[currency] ?? currency
  return {
    name: language.view() !== 'pl' && signs[currency] ? mark + unit : `${unit} ${mark}`,
    text: (v: number) => amount(v / whole, Number.isInteger(+(v / whole).toFixed(6)) ? 0 : 1),
  }
}
export const part = (v: number, digits = 1) => share(v * 100, digits)
export const change = (v: number) => (Number((v * 100).toFixed(1)) > 0 ? '+' : '') + part(v)
export const points = (v: number) =>
  (Number((v * 100).toFixed(1)) > 0 ? '+' : '') + amount(v * 100, 1) + '\u00a0' + tr('p.p.')
const dates = local(
  (locale) =>
    new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
)
const brief = local(
  (locale) =>
    new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }),
)
const moments = local(
  (locale) =>
    new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Warsaw' }),
)
export const momentOf = (t: number) => moments().format(t)
// Daty w raportach są dniami bez godziny.
export const dateOf = (day: string) => dates().format(Date.parse(day))
export const shortDate = (day: string) => brief().format(Date.parse(day))
export const yearOf = (day: string) => day.slice(0, 4)

export const periodOf = ({ end }: { end: string }, period: Period) =>
  period === 'quarter'
    ? tr`Kwartał do ${dateOf(end)}`
    : period === 'ttm'
      ? tr`12 miesięcy do ${dateOf(end)}`
      : tr`Rok obrotowy do ${dateOf(end)}`

// Zmiana słowami. Kiedy jedna z liczb jest poniżej zera, procent nic nie znaczy.
const moved = (v: number) =>
  Math.abs(v) < 0.0005
    ? tr('tyle samo co rok wcześniej')
    : v > 0
      ? tr`o ${part(v)} więcej niż rok wcześniej`
      : tr`o ${part(-v)} mniej niż rok wcześniej`

export type Sentence = { id: string; text: string; refs: string[] }
const refsOf = (...figs: (Fig | null | undefined)[]) => [...new Set(figs.flatMap((fig) => fig?.refs ?? []))]
// Ostatnie wyniki w kilku zdaniach.
export function summaryOf({ currency, yearly, bank, lines, margins, state }: Company): Sentence[] {
  const fresh: Period = yearly ? 'year' : 'quarter',
    long: Period = yearly ? 'year' : 'ttm',
    cash = (v: number) => money(v, currency),
    list: Sentence[] = []
  const revenue = lines.revenue?.[fresh]
  if (revenue?.now) {
    const { now, before, change } = revenue,
      total = cash(now.v)
    list.push({
      id: 'revenue',
      text:
        change === null
          ? tr`Przychody wyniosły ${total}. Nie ma z czym ich porównać.`
          : tr`Przychody wyniosły ${total}, ${moved(change)}.`,
      refs: refsOf(now, before),
    })
  }
  const net = lines.net?.[fresh]
  if (net?.now) {
    const { now, before } = net,
      rate = margins.net?.[fresh].now?.v,
      sum = cash(Math.abs(now.v)),
      first =
        now.v < 0
          ? tr`Strata netto wyniosła ${sum}.`
          : rate !== undefined && rate <= 1
            ? tr`Zysk netto wyniósł ${sum}, czyli ${part(rate)} przychodów.`
            : tr`Zysk netto wyniósł ${sum}.`,
      last = !before
        ? ''
        : before.v < 0
          ? tr` Rok wcześniej spółka straciła ${cash(-before.v)}.`
          : tr` Rok wcześniej spółka zarobiła ${cash(before.v)}.`
    list.push({ id: 'net', text: first + last, refs: refsOf(now, before) })
  }
  const cfo = lines.cfo?.[long].now,
    fcf = lines.fcf?.[long].now
  if (cfo && cfo.v < 0)
    list.push({
      id: 'cash',
      text: tr`Działalność pochłonęła w 12 miesięcy ${cash(-cfo.v)} gotówki.`,
      refs: refsOf(cfo),
    })
  else if (cfo && fcf)
    list.push({
      id: 'cash',
      text:
        fcf.v >= 0
          ? tr`Działalność przyniosła w 12 miesięcy ${cash(cfo.v)} gotówki, a po inwestycjach zostało z niej ${cash(fcf.v)}.`
          : tr`Działalność przyniosła w 12 miesięcy ${cash(cfo.v)} gotówki, ale na inwestycje zabrakło ${cash(-fcf.v)}.`,
      refs: refsOf(cfo, fcf),
    })
  else if (cfo)
    list.push({
      id: 'cash',
      text: tr`Działalność przyniosła w 12 miesięcy ${cash(cfo.v)} gotówki.`,
      refs: refsOf(cfo),
    })
  const debt = state.debt?.now,
    held = state.cash?.now,
    rest = state.netDebt?.now
  if (debt && held && rest)
    list.push({
      id: 'debt',
      text:
        rest.v > 0
          ? tr`Dług finansowy to ${cash(debt.v)}, a gotówka ${cash(held.v)}, więc po jej odjęciu zostaje ${cash(rest.v)} długu.`
          : tr`Gotówki jest ${cash(held.v)}, więcej niż całego długu finansowego, który wynosi ${cash(debt.v)}.`,
      refs: refsOf(debt, held),
    })
  const equity = state.equity?.now,
    assets = state.assets?.now
  if (bank && equity && assets?.v)
    list.push({
      id: 'equity',
      text: tr`Kapitał własny to ${cash(equity.v)}, czyli ${part(equity.v / assets.v)} wszystkich aktywów.`,
      refs: refsOf(equity, assets),
    })
  return list
}

// Fakt, który dziś przemawia za scenariuszem.
export function factText({ code, now, before }: Fact, { currency, yearly }: Company) {
  const cash = (v: number) => money(v, currency),
    moved = before ? now / before - 1 : 0
  switch (code) {
    case 'revenue':
      return yearly
        ? tr`Przychody w ostatnim roku: ${change(moved)} rok do roku`
        : tr`Przychody w ostatnim kwartale: ${change(moved)} rok do roku`
    case 'oper':
      return tr`Marża operacyjna ${part(now)}, a rok wcześniej ${part(before!)}`
    case 'net':
      return tr`Marża netto ${part(now)}, a rok wcześniej ${part(before!)}`
    case 'fcf':
      return now > 0
        ? tr`Po inwestycjach zostało ${cash(now)} gotówki w 12 miesięcy`
        : tr`Po inwestycjach zabrakło ${cash(-now)} gotówki w 12 miesięcy`
    case 'debt':
      return moved < 0
        ? tr`Dług spadł w rok o ${part(-moved)}, do ${cash(now)}`
        : tr`Dług wzrósł w rok o ${part(moved)}, do ${cash(now)}`
    case 'netCash':
      return tr`Gotówki jest o ${cash(-now)} więcej niż długu`
  }
}

// Skąd wzięło się założenie: konkretny rok tej spółki.
const since = ({ end, ttm }: Seen) =>
  ttm ? tr`jak w ostatnich 12 miesiącach` : tr`jak w roku obrotowym do ${dateOf(end)}`
export const growthText = (growth: Seen) =>
  growth.v >= 0
    ? tr`Przychody rosną o ${part(growth.v)}, ${since(growth)}.`
    : tr`Przychody spadają o ${part(-growth.v)}, ${since(growth)}.`
export const marginText = (margin: Seen, kind: Scenarios['kind']) =>
  kind === 'oper'
    ? tr`Marża operacyjna wynosi ${part(margin.v)}, ${since(margin)}.`
    : tr`Marża netto wynosi ${part(margin.v)}, ${since(margin)}.`

// Czego nie ma w danych i co program założył. Lista zależy od tego, co naprawdę zaszło w tej spółce.
export const rowNames: Record<Line | State, () => string> = {
  revenue: () => tr('Przychody'),
  gross: () => tr('Zysk brutto ze sprzedaży'),
  oper: () => tr('Zysk operacyjny'),
  net: () => tr('Zysk netto'),
  cfo: () => tr('Gotówka z działalności'),
  capex: () => tr('Inwestycje'),
  fcf: () => tr('Wolne przepływy pieniężne'),
  debt: () => tr('Dług finansowy'),
  cash: () => tr('Gotówka'),
  netDebt: () => tr('Dług netto'),
  equity: () => tr('Kapitał własny'),
  assets: () => tr('Aktywa'),
}
export function gapsOf({ lines, state, yearly }: Company) {
  const long: Period = yearly ? 'year' : 'ttm',
    flows = Object.entries(lines).filter(([, line]) => line && !line[long].now && !line.year.now),
    states = Object.entries(state).filter(([, pair]) => pair && !pair.now)
  return [...flows, ...states].map(([id]) => rowNames[id as Line | State]())
}
export function rulesOf(company: Company) {
  const { currency, bank, yearly, lines, state } = company,
    figs = Object.values(lines).flatMap((line) => (line ? Object.values(line) : [])),
    has = (how: Fig['how']) => figs.some(({ now, before }) => now?.how === how || before?.how === how),
    uneven = lines.revenue && [lines.revenue.quarter, lines.revenue.ttm].find((pair) => pair.uneven)?.uneven
  return [
    tr`Liczby pochodzą z raportów, które spółka złożyła w SEC. Są w walucie raportu (${currency}) i zaokrąglają się dopiero na ekranie.`,
    !yearly &&
      has('difference') &&
      tr(
        'Raporty liczą rok narastająco, więc kwartał bywa różnicą dwóch raportów: na przykład rok minus dziewięć miesięcy.',
      ),
    !yearly &&
      has('ttm') &&
      tr(
        '12 miesięcy to ostatni pełny rok i obecny rok do tej pory, bez tych samych miesięcy rok wcześniej.',
      ),
    yearly && tr('Ta spółka nie podaje w SEC kwartałów w formie, którą da się policzyć, więc są tylko lata.'),
    uneven
      ? tr`Porównywane okresy różnią się o ${uneven} dni, więc część zmiany to dłuższy kalendarz.`
      : false,
    !bank &&
      tr(
        'Dług to pożyczki i obligacje, bez leasingu operacyjnego. Dług netto odejmuje samą gotówkę, bez akcji i obligacji, które spółka trzyma.',
      ),
    state.debt?.now?.how === 'long' &&
      tr('Spółka podała tylko dług długoterminowy, więc krótkoterminowego tu nie ma.'),
    state.cash?.now?.how === 'restricted' &&
      tr('Gotówka zawiera też pieniądze, których spółka nie może swobodnie wydać. Osobno ich nie podała.'),
    bank &&
      tr(
        'Bank nie dzieli wyniku na marżę brutto i operacyjną, a dług jest jego towarem, więc tych liczb tu nie ma.',
      ),
  ].filter((rule) => typeof rule === 'string')
}
// Odnośnik prowadzi tylko do SEC, nawet gdyby serwer przysłał coś innego.
export const reportsOf = ({ filings }: Company, refs: string[]) =>
  refs
    .flatMap((ref) => filings[ref] ?? [])
    .filter(({ url }) => url.startsWith('https://www.sec.gov/'))
    .sort((a, b) => (a.filed < b.filed ? 1 : -1))
