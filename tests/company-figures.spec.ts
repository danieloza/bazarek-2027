import { expect, test } from '@playwright/test'
import { companyFile, factsOf, load, moments, plain, row, type Tags } from './company.base'

// Obliczenia z raportów SEC. Oczekiwane liczby Apple i Amazona są przepisane z ich raportów, a nie z kodu.
test.skip(({ isMobile, browserName }) => isMobile || browserName === 'webkit', 'Bez przeglądarki.')

const { digest, freshness } = load('../api/company-figures.cjs')
const real = (id: 'AAPL' | 'AMZN') => {
  const { facts } = companyFile(id)
  return digest([{ cik: facts.cik, facts: facts.facts }])
}
const made = (tags: Tags, options?: object, unit?: string, norm?: string) =>
  digest([{ cik: 1, facts: factsOf(tags, unit, norm) }], options)
const years = { 2021: 100, 2022: 110, 2023: 99, 2024: 118.8, 2025: 130.68 }
const assets = moments('Assets', { '2025-09-30': 500, '2025-12-31': 510, '2026-09-30': 520 })
const firm = (more: Tags = {}) =>
  made({
    ...plain('Revenues', years, [30, 35, 40]),
    ...plain('NetIncomeLoss', { ...years, 2025: 13 }, [3, 3, 5]),
    ...assets,
    ...more,
  })

test('Apple: rok, marże, przepływy i dług zgadzają się z raportem rocznym', () => {
  const { lines, margins, state, currency, end, year, yearly } = real('AAPL')
  expect([currency, end, year, yearly]).toEqual(['USD', '2026-09-26', '2026-09-26', false])
  expect(lines.revenue.year.now.v).toBe(478_834e6)
  expect(lines.revenue.year.before.v).toBe(416_161e6)
  expect(lines.revenue.year.change).toBeCloseTo(0.1506, 4)
  expect(lines.net.year.now.v).toBe(132_175e6)
  expect(margins.gross.year.now.v).toBeCloseTo(233_602 / 478_834, 10)
  expect(margins.oper.year.now.v).toBeCloseTo(158_063 / 478_834, 10)
  expect(margins.net.year.now.v).toBeCloseTo(132_175 / 478_834, 10)
  expect(lines.fcf.year.now.v).toBe((145_097 - 9_041) * 1e6)
  // Obligacje długo- i krótkoterminowe oraz papiery komercyjne.
  expect(state.debt.now.v).toBe((68_208 + 9_906 + 1_997) * 1e6)
  expect(state.netDebt.now.v).toBe((68_208 + 9_906 + 1_997 - 36_305) * 1e6)
})

test('Apple: czwarty kwartał to rok minus dziewięć miesięcy i wskazuje oba raporty', () => {
  const { now, before, change } = real('AAPL').lines.revenue.quarter
  expect([now.v, now.start, now.end, now.how]).toEqual([114_477e6, '2026-06-28', '2026-09-26', 'difference'])
  expect(now.refs.map((r: { form: string }) => r.form).sort()).toEqual(['10-K', '10-Q'])
  // 102 466 mln to kwartał lipiec–wrzesień 2025 z ogłoszenia wyników spółki.
  expect(before.v).toBe(102_466e6)
  expect(change).toBeCloseTo(114_477 / 102_466 - 1, 10)
})

test('Amazon: ostatnie 12 miesięcy zgadzają się z sumą, którą spółka podaje sama', () => {
  const { lines, year } = real('AMZN')
  // Raport kwartalny ma też okresy po 364 dni. To nie jest rok obrotowy.
  expect(year).toBe('2025-12-31')
  const own = (tag: string) =>
    companyFile('AMZN').facts.facts['us-gaap'][tag].units.USD.findLast(
      (r: { start?: string; end: string }) => r.start === '2025-10-01' && r.end === '2026-09-30',
    ).val
  expect(lines.net.ttm.now.v).toBe(own('NetIncomeLoss'))
  expect(lines.cfo.ttm.now.v).toBe(own('NetCashProvidedByUsedInOperatingActivities'))
  expect(lines.capex.ttm.now.v).toBe(own('PaymentsToAcquireProductiveAssets'))
  expect(lines.net.ttm.now).toMatchObject({ start: '2025-10-01', end: '2026-09-30', how: 'ttm' })
  expect(lines.fcf.ttm.now.v).toBeLessThan(0)
})

test('ostatnie 12 miesięcy: rok plus ten rok do dziś minus to samo rok wcześniej', () => {
  const { ttm, quarter } = firm().lines.revenue
  expect(ttm.now.v).toBeCloseTo(130.68 + 105 - 0.7 * 130.68, 6)
  expect(ttm.before.v).toBeCloseTo(118.8 + 0.7 * 130.68 - 0.7 * 118.8, 6)
  expect(quarter.now.v).toBe(40)
  expect(quarter.change).toBeCloseTo(40 / (0.25 * 130.68) - 1, 10)
})

test('zmiana od straty, do straty i od zera nie ma procentów', () => {
  const change = (before: number, now: number) => {
    const { quarter } = firm({
      NetIncomeLoss: [
        ...[row('2025-01-01', '2025-12-31', 1, '10-K'), row('2025-07-01', '2025-09-30', before)],
        row('2026-07-01', '2026-09-30', now),
      ],
    }).lines.net
    return [quarter.change, quarter.why]
  }
  expect(change(-5, 10)).toEqual([null, 'sign'])
  expect(change(5, -1)).toEqual([null, 'sign'])
  expect(change(0, 10)).toEqual([null, 'sign'])
  expect(change(4, 5)[0]).toBeCloseTo(0.25, 10)
})

test('brakująca pozycja zostaje pusta i nic się z niej nie liczy', () => {
  const { lines, margins, state } = firm()
  expect(lines.oper.year).toEqual({ now: null, before: null, change: null, why: 'missing' })
  expect(margins.oper.ttm.now).toBeNull()
  expect(margins.gross.ttm.now).toBeNull()
  expect([lines.capex.ttm.now, lines.fcf.ttm.now]).toEqual([null, null])
  expect([state.debt.now, state.cash.now, state.netDebt.now]).toEqual([null, null, null])
})
test('są przepływy bez inwestycji: wolnej gotówki nie zgadujemy', () => {
  const { lines } = firm(plain('NetCashProvidedByUsedInOperatingActivities', years, [5, 6, 7]))
  expect(lines.cfo.quarter.now.v).toBe(7)
  expect(lines.fcf.quarter).toMatchObject({ now: null, why: 'missing' })
})
test('bez poprzedniego roku jest liczba, ale nie ma zmiany', () => {
  const { revenue } = made({
    Revenues: [row('2025-01-01', '2025-12-31', 50, '10-K')],
    NetIncomeLoss: [row('2025-01-01', '2025-12-31', 5, '10-K')],
    ...assets,
  }).lines
  expect(revenue.year.now.v).toBe(50)
  expect(revenue.year).toMatchObject({ before: null, change: null, why: 'missing' })
})
test('raport bez liczb to błąd, a nie zera', () => {
  expect(() => made(assets)).toThrow('Brak liczb')
})

test('po przeliczeniu starych lat porównanie idzie z jednego raportu', () => {
  // Spółka sprzedała część firmy: w nowym raporcie 2024 ma już tylko 60, a w starym miał 100.
  const { year } = firm({
    Revenues: [
      row('2024-01-01', '2024-12-31', 100, '10-K', '2025-02-01'),
      row('2024-01-01', '2024-12-31', 60, '10-K', '2026-02-01'),
      row('2025-01-01', '2025-12-31', 66, '10-K', '2026-02-01'),
    ],
  }).lines.revenue
  expect(year.change).toBeCloseTo(0.1, 10)
  expect(year.before.refs[0].filed).toBe('2026-02-01')
})
test('późniejszy raport bez poprzedniego roku nie psuje porównania', () => {
  const { year } = firm({
    Revenues: [
      row('2024-01-01', '2024-12-31', 60, '10-K', '2026-02-01'),
      row('2025-01-01', '2025-12-31', 66, '10-K', '2026-02-01'),
      row('2025-01-01', '2025-12-31', 80, '10-Q', '2026-05-01'),
    ],
  }).lines.revenue
  expect([year.now.v, year.before.v]).toEqual([66, 60])
})

test('rok z dodatkowym tygodniem jest oznaczony', () => {
  const long = made({
    Revenues: [row('2024-09-29', '2025-09-27', 100, '10-K'), row('2025-09-28', '2026-10-03', 110, '10-K')],
    NetIncomeLoss: [row('2025-09-28', '2026-10-03', 11, '10-K')],
    ...assets,
  })
  expect(long.lines.revenue.year.uneven).toBe(7)
})

test('dług: części się sumują, a ta sama kwota pod dwiema nazwami liczy się raz', () => {
  const debt = (values: Record<string, number>) =>
    firm(Object.assign({}, ...Object.entries(values).map(([tag, v]) => moments(tag, { '2026-09-30': v }))))
      .state.debt.now
  expect(debt({ LongTermDebtNoncurrent: 40, LongTermDebtCurrent: 5, ShortTermBorrowings: 12 }).v).toBe(57)
  expect(debt({ LongTermDebtNoncurrent: 40, DebtCurrent: 9, LongTermDebtCurrent: 5 }).v).toBe(49)
  // IBM podaje 7,009 i 7,013 mld pod dwiema nazwami.
  expect(
    debt({ LongTermDebtNoncurrent: 40, LongTermDebtCurrent: 7.009, ShortTermBorrowings: 7.013 }).v,
  ).toBeCloseTo(47.013, 6)
  // U PepsiCo raty i papiery komercyjne mieszczą się w sumie.
  expect(
    debt({
      LongTermDebtNoncurrent: 40,
      LongTermDebtCurrent: 1.6,
      ShortTermBorrowings: 9.2,
      CommercialPaper: 4.8,
    }).v,
  ).toBeCloseTo(49.2, 6)
  // LongTermDebt ma raty w sobie.
  expect(debt({ LongTermDebt: 45, LongTermDebtCurrent: 5 }).v).toBe(45)
  expect(debt({ LongTermDebtNoncurrent: 40 })).toMatchObject({ v: 40, how: 'long' })
})
test('dług w dwóch różnych zakresach nie ma zmiany rok do roku', () => {
  const { debt } = firm({
    ...moments('LongTermDebtNoncurrent', { '2025-09-30': 30, '2026-09-30': 40 }),
    ...moments('LongTermDebtCurrent', { '2026-09-30': 5 }),
  }).state
  expect(debt).toMatchObject({ change: null, why: 'parts' })
})

test('bank nie dostaje marży operacyjnej, długu ani wolnej gotówki', () => {
  const { lines, margins, state } = made(
    {
      ...plain('RevenuesNetOfInterestExpense', years, [30, 35, 40]),
      ...plain('NetIncomeLoss', years, [9, 9, 9]),
      ...assets,
      ...moments('LongTermDebt', { '2026-09-30': 400 }),
    },
    { bank: true },
  )
  expect([lines.oper, lines.fcf, margins.gross, state.debt, state.netDebt]).toEqual([
    null,
    null,
    null,
    null,
    null,
  ])
  expect(margins.net.quarter.now.v).toBeCloseTo(9 / 40, 10)
})
test('pełne przychody wygrywają z samą częścią z umów', () => {
  const { revenue } = firm(
    plain('RevenueFromContractWithCustomerExcludingAssessedTax', years, [10, 10, 10]),
  ).lines
  expect(revenue.quarter.now.v).toBe(40)
})
test('zysk brutto wychodzi z przychodów i kosztu sprzedaży, gdy spółka go nie podaje', () => {
  const { margins, lines } = firm(plain('CostOfRevenue', years, [12, 14, 10]))
  expect(margins.gross.quarter.now.v).toBeCloseTo(0.75, 10)
  expect(lines.gross.quarter.now.how).toBe('difference')
})

test('spółka zagraniczna: własna waluta, tylko lata i obligacje według międzynarodowych nazw', () => {
  const tags = {
    Revenue: [row('2023-01-01', '2023-12-31', 2000, '20-F'), row('2024-01-01', '2024-12-31', 2894, '20-F')],
    ProfitLossAttributableToOwnersOfParent: [row('2024-01-01', '2024-12-31', 1158, '20-F')],
    ...moments('Assets', { '2023-12-31': 5000, '2024-12-31': 6000 }),
    ...moments('NoncurrentPortionOfNoncurrentBondsIssued', { '2024-12-31': 926 }),
    ...moments('LongtermBorrowings', { '2024-12-31': 32 }),
    ...moments('CurrentPortionOfLongtermBorrowings', { '2024-12-31': 60 }),
  }
  const facts = factsOf(tags, 'TWD', 'ifrs-full')
  // Przeliczenie na dolary jest tylko za ostatni rok.
  facts['ifrs-full'].Assets.units.USD = [row(undefined, '2024-12-31', 180)]
  facts['ifrs-full'].Revenue.units.USD = [row('2024-01-01', '2024-12-31', 88, '20-F')]
  const { currency, yearly, lines, state } = digest([{ cik: 1, facts }])
  expect([currency, yearly, lines.revenue.year.now.v, state.debt.now.v]).toEqual(['TWD', true, 2894, 1018])
})
test('dwa numery jednej spółki tworzą jedną historię', () => {
  const old = { ...plain('Revenues', years), ...plain('NetIncomeLoss', years), ...assets }
  const fresh = {
    ...plain('Revenues', {}, [30, 35, 40]),
    ...plain('NetIncomeLoss', {}, [3, 3, 5]),
    ...assets,
  }
  const { lines } = digest([
    { cik: 2, facts: factsOf(fresh) },
    { cik: 1, facts: factsOf(old) },
  ])
  expect(lines.revenue.ttm.now.v).toBeCloseTo(130.68 + 105 - 0.7 * 130.68, 6)
  expect(new Set(lines.revenue.ttm.now.refs.map((r: { cik: number }) => r.cik))).toEqual(new Set([1, 2]))
})
test('data końca okresu późniejsza niż raport to literówka i odpada', () => {
  const { end } = firm({ NetIncomeLoss: [row('2026-07-01', '2027-09-30', 5, '10-Q', '2026-10-30')] })
  expect(end).toBe('2026-09-30')
})

test('dokument na walne zgromadzenie nie podmienia zysku z raportu rocznego', () => {
  // Tesla: 3794 mln w raporcie, a 3855 mln w późniejszym DEF 14A, bo razem z udziałem mniejszości.
  const tags = plain('NetIncomeLoss', { ...years, 2025: 13 }, [3, 3, 5])
  tags.NetIncomeLoss.push(row('2025-01-01', '2025-12-31', 15, 'DEF 14A', '2026-10-19'))
  const { net } = firm(tags).lines
  expect(net.year.now.v).toBe(13)
  expect(net.year.now.refs.map(({ form }: { form: string }) => form)).toEqual(['10-K'])
})
test('scenariusze powtarzają najlepszy i najgorszy rok spółki', () => {
  const { scenarios } = firm()
  // Wzrosty w latach 2022–2025: 10%, −10%, 20%, 10%.
  expect(scenarios.up.growth).toMatchObject({ end: '2024-12-31' })
  expect(scenarios.up.growth.v).toBeCloseTo(0.2, 10)
  expect(scenarios.down.growth.v).toBeCloseTo(-0.1, 10)
  expect(scenarios.down.growth.end).toBe('2023-12-31')
  expect(scenarios.years).toBe(4)
  for (const one of [scenarios.up, scenarios.down]) {
    expect(one.revenue).toBeCloseTo(scenarios.base.v * (1 + one.growth.v), 6)
    expect(one.profit).toBeCloseTo(one.revenue * one.margin.v, 6)
    expect(one.growth.refs.length).toBeGreaterThan(0)
    expect(one.margin.refs.length).toBeGreaterThan(0)
  }
})
test('ostatnie 12 miesięcy gorsze niż każdy rok trafiają do scenariusza pesymistycznego', () => {
  const { down } = firm(plain('Revenues', years, [10, 10, 10])).scenarios
  expect(down.growth.ttm).toBe(true)
  expect(down.growth.v).toBeLessThan(-0.1)
})
test('scenariuszy nie ma przy krótkiej historii i przy zysku większym niż sprzedaż', () => {
  const short = { 2024: 100, 2025: 110 }
  expect(
    made({
      ...plain('Revenues', short, [30, 30, 30]),
      ...plain('NetIncomeLoss', short, [3, 3, 3]),
      ...assets,
    }).scenarios,
  ).toEqual({ none: 'short' })
  expect(firm(plain('NetIncomeLoss', { ...years, 2022: 500 }, [3, 3, 3])).scenarios).toEqual({
    none: 'margin',
  })
})
test('wzrost z czasów, gdy spółka była dużo mniejsza, ma podaną skalę', () => {
  const quick = { 2021: 10, 2022: 30, 2023: 60, 2024: 90, 2025: 100 }
  const { up } = made({
    ...plain('Revenues', quick, [30, 30, 30]),
    ...plain('NetIncomeLoss', quick, [3, 3, 3]),
    ...assets,
  }).scenarios
  expect(up.growth.end).toBe('2022-12-31')
  expect(up.scale).toBeCloseTo(12, 6)
})
test('fakty za scenariuszami mają wartości i źródła', () => {
  const { facts } = real('AMZN')
  const codes = (list: { code: string }[]) => list.map(({ code }) => code)
  expect(codes(facts.up)).toEqual(['revenue', 'oper'])
  expect(codes(facts.down)).toEqual(['fcf', 'debt'])
  for (const fact of [...facts.up, ...facts.down]) expect(fact.refs.length).toBeGreaterThan(0)
})

test('stare liczby i raport, którego danych jeszcze nie ma', () => {
  const now = Date.parse('2026-12-31')
  const check = (end: string, yearly: boolean, reports: [string, string][] = []) =>
    freshness(
      { end, yearly },
      reports.map(([form, period]) => ({ form, period })),
      now,
    )
  expect(check('2026-09-30', false)).toEqual({ old: false, newer: null })
  expect(check('2026-03-31', false).old).toBe(true)
  expect(check('2025-12-31', true).old).toBe(false)
  expect(check('2024-12-31', true).old).toBe(true)
  // TSMC: raport za 2025 rok jest w SEC, ale jego liczb nie ma w danych.
  expect(
    check('2024-12-31', true, [
      ['6-K', '2026-11-30'],
      ['20-F', '2025-12-31'],
    ]).newer,
  ).toMatchObject({ period: '2025-12-31' })
  // Rok obrotowy kończy się w różne dni, więc parę dni różnicy to ten sam okres.
  expect(check('2026-09-26', false, [['10-K', '2026-09-30']]).newer).toBeNull()
})
test('te same raporty dają zawsze ten sam wynik', () => {
  expect(JSON.stringify(real('AAPL'))).toBe(JSON.stringify(real('AAPL')))
})
