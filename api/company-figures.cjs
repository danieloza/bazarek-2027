// Liczby spółki z oficjalnych raportów SEC. Tu są same obliczenia: bez sieci, bez zegara i bez modelu językowego,
// więc z tych samych raportów zawsze wychodzi to samo. Nazwy pozycji w raportach i granice długości okresów wzięte
// z dokumentacji EdgarTools (MIT), a reszta zasad opisana w docs/analiza-ai.md.
const DAY = 864e5
const at = (date) => Date.parse(date)
const lengthOf = ({ start, end }) => Math.round((at(end) - at(start)) / DAY)
const near = (a, b, days) => Math.abs(at(a) - at(b)) <= days * DAY
const shift = (date, days) => new Date(at(date) + days * DAY).toISOString().slice(0, 10)
const between = (n, [from, to]) => n >= from && n <= to
// Kwartał ma u jednych 13 tygodni, a u Costco i PepsiCo od 12 do 17.
const QUARTER = [70, 125],
  YEAR = [330, 420]
// Po tylu dniach od końca okresu powinien być już następny raport: kwartalny albo, u spółek zagranicznych, roczny.
const LATE = { quarter: 185, year: 500 }

// Jedna rzecz ma w raportach różne nazwy. Pierwsza pasująca wygrywa, więc najpierw stoją te najpełniejsze: u American
// Express przychody z umów to tylko część całości.
const names = {
  revenue: [
    'RevenuesNetOfInterestExpense',
    'Revenues',
    'RevenueFromContractWithCustomerExcludingAssessedTax',
    'RevenueFromContractWithCustomerIncludingAssessedTax',
    'SalesRevenueNet',
    'Revenue',
    'RevenueFromContractsWithCustomers',
    'RevenueAndOperatingIncome',
    'RevenueFromSaleOfGoods',
  ],
  gross: ['GrossProfit'],
  cost: ['CostOfRevenue'],
  oper: ['OperatingIncomeLoss', 'ProfitLossFromOperatingActivities'],
  net: [
    'NetIncomeLoss',
    'ProfitLossAttributableToOwnersOfParent',
    'ProfitLoss',
    'NetIncomeLossAvailableToCommonStockholdersBasic',
  ],
  cfo: [
    'NetCashProvidedByUsedInOperatingActivities',
    'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations',
    'CashFlowsFromUsedInOperatingActivities',
  ],
  capex: [
    'PaymentsToAcquirePropertyPlantAndEquipment',
    'PaymentsToAcquireProductiveAssets',
    'PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities',
    'PaymentsToAcquireOtherPropertyPlantAndEquipment',
  ],
  cash: [
    'CashAndCashEquivalentsAtCarryingValue',
    'CashAndCashEquivalents',
    'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents',
  ],
  equity: [
    'StockholdersEquity',
    'EquityAttributableToOwnersOfParent',
    'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest',
    'Equity',
  ],
  assets: ['Assets'],
}
// Dług spółki podają w kawałkach. LongTermDebt stoi na końcu, bo u części z nich ma w sobie też raty na ten rok.
const debtNames = {
  long: ['LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations', 'LongTermNotesAndLoans'],
  whole: ['LongTermDebt'],
  soon: ['DebtCurrent'],
  due: ['LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent', 'NotesPayableCurrent'],
  short: ['ShortTermBorrowings', 'CommercialPaper', 'OtherShortTermBorrowings'],
  paper: ['CommercialPaper'],
  // Międzynarodowe standardy (TSMC): obligacje, kredyty i ich raty na ten rok.
  world: [
    'NoncurrentPortionOfNoncurrentBondsIssued',
    'LongtermBorrowings',
    'CurrentPortionOfLongtermBorrowings',
  ],
}

// Wszystkie wiersze jednej pozycji w walucie, w której spółka prowadzi księgi. sources to surowe odpowiedzi SEC,
// każda z numerem spółki: Exxon od lipca 2026 ma nowy numer, a wcześniejsze lata leżą pod starym.
function shelf(sources) {
  const units = {}
  for (const { facts } of sources)
    for (const [unit, rows] of Object.entries(factOf(facts, 'Assets')?.units ?? {}))
      units[unit] = (units[unit] ?? 0) + rows.length
  // TSMC podaje obok dolarów tajwańskich przeliczenie na amerykańskie, ale tylko dla ostatniego roku.
  const currency = Object.keys(units).sort((a, b) => units[b] - units[a])[0]
  const kept = new Map()
  const rows = (tag) => {
    if (!kept.has(tag)) {
      const seen = new Set(),
        list = []
      for (const { cik, facts } of sources)
        for (const row of factOf(facts, tag)?.units[currency] ?? []) {
          const key = [row.accn, row.start, row.end].join()
          // Dokument na walne zgromadzenie (DEF 14A) powtarza zysk z raportu. Źródłem ma być sam raport.
          if (/^(DEF|PRE)/.test(row.form)) continue
          // Koniec okresu po dacie złożenia to literówka w raporcie.
          if (seen.has(key) || !Number.isFinite(row.val) || row.end > row.filed) continue
          seen.add(key)
          list.push({ ...row, cik })
        }
      kept.set(tag, list)
    }
    return kept.get(tag)
  }
  return { currency, rows }
}
const factOf = (facts, tag) => facts?.['us-gaap']?.[tag] ?? facts?.['ifrs-full']?.[tag]

const latest = (rows) => rows.reduce((a, b) => (!a || b.filed > a.filed ? b : a), undefined)
const figure = (row) =>
  row && { v: row.val, ...(row.start && { start: row.start }), end: row.end, refs: [row] }
const joined = (...figures) => [
  ...new Map(figures.flatMap(({ refs }) => refs).map((r) => [r.accn, r])).values(),
]
const minus = (a, b, start) => ({
  v: a.v - b.v,
  start,
  end: a.end,
  refs: joined(a, b),
  how: 'difference',
})

// Końce lat obrotowych. Amazon w raportach kwartalnych podaje też sumy za ostatnie 12 miesięcy, a to nie jest rok
// obrotowy, więc liczą się tylko raporty roczne.
function calendarOf(rows) {
  const flows = [...names.revenue, ...names.net].flatMap(rows).filter(({ start }) => start)
  const yearly = flows.filter((r) => /^(10-K|20-F|40-F)/.test(r.form) && between(lengthOf(r), YEAR))
  const years = [...new Set(yearly.map(({ end }) => end))].sort()
  const ends = [...new Set(flows.filter((r) => lengthOf(r) <= YEAR[1]).map(({ end }) => end))].sort()
  return { years, ends, last: ends.at(-1), year: years.at(-1) }
}
const yearBefore = (ends, end) => {
  const goal = shift(end, -365)
  return ends
    .filter((other) => near(other, goal, 20))
    .sort((a, b) => Math.abs(at(a) - at(goal)) - Math.abs(at(b) - at(goal)))[0]
}

// Wartość pozycji za rok, za ostatnie 12 miesięcy albo za kwartał, który kończy się danego dnia.
function reader(list, { years }) {
  const flows = list.filter(({ start }) => start)
  // since: tylko okresy od tego dnia. Tygodnie ruchomego roku mogą przesunąć początek o parę dni.
  const find = (end, days, since) =>
    figure(
      latest(
        flows.filter(
          (r) => r.end === end && between(lengthOf(r), days) && (!since || near(r.start, since, 6)),
        ),
      ),
    )
  const startOf = (end) => {
    const past = years.filter((y) => y < end).at(-1)
    return past && shift(past, 1)
  }
  const year = (end) => (years.includes(end) ? find(end, YEAR) : undefined)
  // Od początku roku obrotowego do tego dnia.
  const sofar = (end) => year(end) ?? (startOf(end) && find(end, [70, 300], startOf(end)))
  const quarter = (end) => {
    const own = find(end, QUARTER)
    if (own) return own
    // Czwartego kwartału nikt nie podaje osobno, a przepływy pieniężne są zawsze od początku roku.
    const whole = sofar(end),
      goal = shift(end, -91),
      part =
        whole &&
        latest(flows.filter((r) => near(r.start, whole.start, 6) && near(r.end, goal, 30) && r.end < end))
    return part && minus(whole, figure(part), shift(part.end, 1))
  }
  const ttm = (end) => {
    if (years.includes(end)) return year(end)
    const past = years.filter((y) => y < end).at(-1),
      full = past && year(past),
      now = full && sofar(end)
    if (!now) return undefined
    const before = latest(
      flows.filter(
        (r) =>
          near(r.start, full.start, 6) &&
          near(r.end, shift(end, -365), 20) &&
          Math.abs(lengthOf(r) - lengthOf(now)) <= 10,
      ),
    )
    if (!before) return undefined
    const old = figure(before)
    return {
      v: full.v + now.v - old.v,
      start: shift(old.end, 1),
      end,
      refs: joined(now, full, old),
      how: 'ttm',
    }
  }
  const moment = (end) => figure(latest(list.filter((r) => !r.start && r.end === end)))
  return { year, quarter, ttm, moment, flows }
}

// Zmiana rok do roku. Procent od zera, od straty albo do straty nic nie mówi, więc go nie ma.
function pair(now, before) {
  const made = { now: now ?? null, before: before ?? null, change: null }
  if (!now || !before) return { ...made, why: 'missing' }
  if (now.start && before.start) {
    const uneven = lengthOf(now) - lengthOf(before)
    // Rok albo kwartał z dodatkowym tygodniem.
    if (Math.abs(uneven) >= 5) made.uneven = uneven
  }
  if (before.v <= 0 || now.v < 0) return { ...made, why: 'sign' }
  return { ...made, change: now.v / before.v - 1 }
}
// Obie liczby z jednego raportu, jeśli się da. Po sprzedaży części firmy spółka przelicza też poprzedni rok, a stary
// raport zna go tylko sprzed zmiany.
function fromOne(flows, now, before) {
  if (!now || !before || now.how || before.how) return [now, before]
  const same = (figure) => (r) => r.start === figure.start && r.end === figure.end
  const olds = new Map(flows.filter(same(before)).map((r) => [r.accn, r]))
  const row = latest(flows.filter(same(now)).filter((r) => olds.has(r.accn)))
  return row ? [figure(row), figure(olds.get(row.accn))] : [now, before]
}

const spans = ['year', 'quarter', 'ttm']
function digest(sources, { bank = false } = {}) {
  const { currency, rows } = shelf(sources),
    calendar = calendarOf(rows),
    { years, ends, last, year } = calendar
  if (!last || !year) throw new Error('Brak liczb w raportach')
  const readers = new Map()
  const read = (tag) => {
    if (!readers.has(tag)) readers.set(tag, reader(rows(tag), calendar))
    return readers.get(tag)
  }
  const endOf = { year, quarter: last, ttm: last }
  // Ta sama nazwa pozycji dla obu lat, bo różne nazwy znaczą czasem co innego.
  const compare = (tags, span) => {
    const end = endOf[span],
      old = yearBefore(ends, end)
    let single
    for (const tag of tags) {
      const { flows, ...by } = read(tag),
        now = by[span](end)
      if (!now) continue
      const before = old && by[span](old)
      if (before) return pair(...fromOne(flows, now, before))
      single ??= now
    }
    return pair(single)
  }
  const both = (f, a, b) => {
    const count = (when) => {
      const [x, y] = [a[when], b[when]]
      return x && y && near(x.start, y.start, 6) && x.end === y.end ? f(x, y) : undefined
    }
    return pair(count('now'), count('before'))
  }
  const lines = {}
  for (const key of ['revenue', 'gross', 'oper', 'net', 'cfo', 'capex'])
    lines[key] = Object.fromEntries(spans.map((span) => [span, compare(names[key], span)]))
  const cost = Object.fromEntries(spans.map((span) => [span, compare(names.cost, span)]))
  lines.fcf = {}
  for (const span of spans) {
    // Kto nie podaje zysku brutto, podaje zwykle cały koszt sprzedaży.
    if (!lines.gross[span].now)
      lines.gross[span] = both((x, y) => minus(x, y, x.start), lines.revenue[span], cost[span])
    lines.fcf[span] = both((x, y) => minus(x, y, x.start), lines.cfo[span], lines.capex[span])
  }
  const margins = {}
  for (const key of ['gross', 'oper', 'net'])
    margins[key] = Object.fromEntries(
      spans.map((span) => [span, marginOf(lines[key][span], lines.revenue[span])]),
    )

  const old = yearBefore(ends, last)
  const moment = (tags, end) => {
    for (const tag of end ? tags : []) {
      const found = read(tag).moment(end)
      if (found) return tag.includes('Restricted') ? { ...found, how: 'restricted' } : found
    }
    return undefined
  }
  const state = Object.fromEntries(
    ['cash', 'equity', 'assets'].map((key) => [key, pair(moment(names[key], last), moment(names[key], old))]),
  )
  state.debt = pair(debtAt(moment, last), debtAt(moment, old))
  // Dług z jednego kawałka i z dwóch to nie to samo, więc zmiany między nimi nie liczymy.
  if (state.debt.now?.how !== state.debt.before?.how && state.debt.before)
    Object.assign(state.debt, { change: null, why: 'parts' })
  const netDebt = (when) => {
    const [debt, cash] = [state.debt[when], state.cash[when]]
    return debt && cash ? { v: debt.v - cash.v, end: debt.end, refs: joined(debt, cash) } : undefined
  }
  state.netDebt = pair(netDebt('now'), netDebt('before'))
  if (bank) {
    // Bank zarabia na pożyczaniu, więc dług i przepływy znaczą u niego co innego niż w zwykłej firmie.
    for (const key of ['gross', 'oper', 'cfo', 'capex', 'fcf']) lines[key] = null
    for (const key of ['gross', 'oper']) margins[key] = null
    for (const key of ['debt', 'cash', 'netDebt']) state[key] = null
  }

  const past = history(read, calendar)
  const result = {
    currency,
    bank,
    end: last,
    year,
    yearly: !lines.revenue.quarter.now,
    lines,
    margins,
    state,
  }
  return { ...result, past, scenarios: scenariosOf(result, past), facts: factsOf(result) }
}
function marginOf(part, whole) {
  const count = (when) => {
    const [x, y] = [part[when], whole[when]]
    // Marża ma sens tylko z tego samego okresu i przy dodatniej sprzedaży.
    if (!x || !y || y.v <= 0 || x.end !== y.end || !near(x.start, y.start, 6)) return null
    return { v: x.v / y.v, start: y.start, end: y.end, refs: joined(x, y) }
  }
  const now = count('now'),
    before = count('before')
  // Zmiana w punktach, czyli jako różnica udziałów.
  return { now, before, change: now && before ? now.v - before.v : null }
}
function debtAt(moment, end) {
  const world = debtNames.world.map((tag) => moment([tag], end))
  if (world[0]) return sum(world.filter(Boolean), end)
  const whole = moment(debtNames.whole, end),
    long = moment(debtNames.long, end) ?? whole,
    soon = moment(debtNames.soon, end),
    short = moment(debtNames.short, end),
    paper = moment(debtNames.paper, end)
  // LongTermDebt ma raty na ten rok już w sobie.
  let due = long === whole ? undefined : moment(debtNames.due, end)
  if (!long) return undefined
  // Raty bywają też częścią długu krótkoterminowego. U IBM to ta sama kwota pod dwiema nazwami, a u PepsiCo raty razem
  // z papierami komercyjnymi mieszczą się w podanej sumie.
  if (
    due &&
    short &&
    (Math.abs(short.v - due.v) <= 0.02 * due.v || (paper?.v && paper.v + due.v <= short.v * 1.01))
  )
    due = undefined
  const near = soon ? [soon] : [due, short].filter(Boolean)
  return { ...sum([long, ...near], end), ...(!near.length && long !== whole && { how: 'long' }) }
}
const sum = (parts, end) => ({ v: parts.reduce((all, { v }) => all + v, 0), end, refs: joined(...parts) })

// Ostatnie lata obrotowe, od najstarszego. Wzrost liczy się z raportu, który ma oba lata.
function history(read, { years }) {
  const recent = years.slice(-6)
  const tagOf = (tags) => tags.find((tag) => read(tag).year(recent.at(-1)))
  // Alphabet w jednym z lat nazwał przychody inaczej. Druga nazwa może wypełnić lukę tylko wtedy, gdy we wszystkich
  // wspólnych latach obie znaczyły to samo.
  const same = (tag, other) => {
    const shared = years.flatMap((end) => {
      const [a, b] = [read(tag).year(end), read(other).year(end)]
      return a && b ? [Math.abs(b.v - a.v) <= 0.005 * Math.abs(a.v)] : []
    })
    return shared.length > 0 && shared.every(Boolean)
  }
  const tagsOf = (key) => {
    const main = tagOf(names[key])
    return main ? [main, ...names[key].filter((tag) => tag !== main && same(main, tag))] : []
  }
  const first = (tags, end) => tags.reduce((found, tag) => found ?? read(tag).year(end), undefined) ?? null
  const [revenue, oper, net] = ['revenue', 'oper', 'net'].map(tagsOf)
  const growthOf = (end, prior) => {
    if (!prior || !near(prior, shift(end, -365), 20)) return null
    for (const tag of revenue) {
      const { year, flows } = read(tag),
        [now, before] = fromOne(flows, year(end), year(prior))
      if (now && before && before.v > 0)
        return { v: now.v / before.v - 1, base: before.v, end, refs: joined(now, before) }
    }
    return null
  }
  return recent.map((end, i) => ({
    end,
    revenue: first(revenue, end),
    oper: first(oper, end),
    net: first(net, end),
    growth: growthOf(end, recent[i - 1]),
  }))
}

// Dwa scenariusze na następne 12 miesięcy: powtarza się najlepszy albo najgorszy wzrost i marża z ostatnich pięciu
// lat tej samej spółki. To przeliczenie przeszłości, a nie prognoza.
const LEAST_YEARS = 3
function scenariosOf({ lines, yearly, margins, bank }, past) {
  const span = yearly ? 'year' : 'ttm',
    base = lines.revenue[span]
  if (!base.now || base.now.v <= 0) return { none: 'base' }
  const recent = past.slice(-5),
    growths = recent.flatMap(({ growth }) => growth ?? []),
    key = !bank && recent.every(({ oper }) => oper) && margins.oper[span].now ? 'oper' : 'net'
  const rates = recent.flatMap(({ end, revenue, [key]: part }) =>
    part && revenue?.v > 0 ? { v: part.v / revenue.v, end, refs: joined(part, revenue) } : [],
  )
  if (growths.length < LEAST_YEARS || rates.length < LEAST_YEARS) return { none: 'short' }
  if (!yearly) {
    // Ostatnie 12 miesięcy też się liczą. Najgorszy moment może trwać właśnie teraz.
    if (base.change !== null)
      growths.push({
        v: base.change,
        base: base.before.v,
        end: base.now.end,
        refs: joined(base.now, base.before),
        ttm: true,
      })
    const { now } = margins[key][span]
    if (now) rates.push({ ...now, ttm: true })
  }
  // Gdy zysk bywał większy niż cała sprzedaż, zależy od czego innego niż od sprzedaży.
  if (rates.some(({ v }) => Math.abs(v) > 1)) return { none: 'margin' }
  const pick = (list, sign) => list.reduce((a, b) => (sign * b.v > sign * a.v ? b : a))
  const make = (sign) => {
    const growth = pick(growths, sign),
      margin = pick(rates, sign),
      revenue = base.now.v * (1 + growth.v),
      scale = base.now.v / growth.base
    return { growth, margin, revenue, profit: revenue * margin.v, ...(scale >= 2 && { scale }) }
  }
  return {
    base: base.now,
    kind: key,
    margin: margins[key][span].now,
    profit: lines[key][span].now,
    years: growths.filter(({ ttm }) => !ttm).length,
    up: make(1),
    down: make(-1),
  }
}

// Które fakty z raportów przemawiają teraz za jednym, a które za drugim scenariuszem.
function factsOf({ lines, margins, state, yearly, bank }) {
  const made = { up: [], down: [] },
    span = yearly ? 'year' : 'ttm',
    put = (good, code, { now, before }) =>
      made[good ? 'up' : 'down'].push({
        code,
        now: now.v,
        ...(before && { before: before.v }),
        end: now.end,
        refs: joined(...[now, before].filter(Boolean)),
      })
  const fresh = lines.revenue[yearly ? 'year' : 'quarter']
  if (Math.abs(fresh.change ?? 0) >= 0.01) put(fresh.change > 0, 'revenue', fresh)
  const margin = !bank && margins.oper[span].now ? ['oper', margins.oper[span]] : ['net', margins.net[span]]
  const sane = [margin[1].now, margin[1].before].every((m) => m && Math.abs(m.v) <= 1)
  if (sane && Math.abs(margin[1].change) >= 0.005) put(margin[1].change > 0, margin[0], margin[1])
  if (bank) return made
  const fcf = lines.fcf[span]
  if (fcf.now?.v) put(fcf.now.v > 0, 'fcf', fcf)
  const { debt, netDebt } = state
  if (Math.abs(debt.change ?? 0) >= 0.05) put(debt.change < 0, 'debt', debt)
  if (netDebt.now && netDebt.now.v < 0) put(true, 'netCash', netDebt)
  return made
}

// Czy to jeszcze aktualne. reports to lista raportów spółki z SEC, od najnowszego.
function freshness({ end, yearly }, reports, now) {
  const old = now - at(end) > (yearly ? LATE.year : LATE.quarter) * DAY
  // Raport już jest, ale SEC nie wczytała jeszcze jego liczb do danych.
  const newer = reports.find(
    ({ form, period }) => /^(10-K|10-Q|20-F|40-F)$/.test(form) && at(period) > at(end) + 6 * DAY,
  )
  return { old, newer: newer ?? null }
}

module.exports = { digest, freshness, names }
