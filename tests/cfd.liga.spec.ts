import { expect, test } from '@playwright/test'
import { nights } from '../src/cfd/hours'
import {
  advance,
  again,
  bill,
  closePosition,
  follow,
  fresh,
  levelFor,
  nightOf,
  openPosition,
  placeOrder,
  profit,
  returnOf,
  roundAt,
  shareAt,
  START,
  triesOf,
} from '../src/cfd/ledger'
import { assetOf } from '../src/cfd/market'

// Zasady dołożone z grą na wspólny ranking. Liczą się tak samo w przeglądarce i na serwerze.
test.beforeEach(({ isMobile }) => test.skip(isMobile))

const t = (time: string) => Date.parse(time)
const now = t('2026-12-15T12:00:00+01:00')
const december = roundAt(now)
const btc = (more = {}) => ({ asset: 'BTC', long: true, stake: 1000, lever: 10, ...more })
const opened = (more = {}, price = 50_000) => openPosition(fresh(december, now), btc(more), price, now)

test('noc mija o 23:00 czasu polskiego, także przy zmianie czasu', () => {
  expect(nights(now, now + 36e5)).toBe(0)
  expect(nights(t('2026-12-15T22:59:59+01:00'), t('2026-12-15T23:00:00+01:00'))).toBe(1)
  expect(nights(t('2026-12-15T23:00:00+01:00'), t('2026-12-16T22:59:59+01:00'))).toBe(0)
  expect(nights(now, now + 7 * 864e5)).toBe(7)
  // Zegar przestawia się w nocy z 27 na 28 marca i z 30 na 31 października.
  expect(nights(t('2027-03-27T22:30:00+01:00'), t('2027-03-28T23:00:00+02:00'))).toBe(2)
  expect(nights(t('2027-10-30T23:00:00+02:00'), t('2027-10-31T22:59:00+01:00'))).toBe(0)
  expect(nights(t('2027-10-30T23:00:00+02:00'), t('2027-10-31T23:00:00+01:00'))).toBe(1)
})

test('każda noc kosztuje część kwoty, którą obraca pozycja, i przybliża margin call', () => {
  const [p] = opened().open
  expect(nightOf(assetOf('BTC'))).toBe(0.0005)
  expect(nightOf(assetOf('CDR'))).toBe(0.0002)
  const later = bill(p, now + 3 * 864e5)
  // 1000 $ × 10 × 0,05% × 3 noce.
  expect(profit(later, 50_000) - profit(p, 50_000)).toBeCloseTo(-15, 2)
  expect(levelFor(later, -1)).toBeGreaterThan(levelFor(p, -1))
  expect(shareAt(later, levelFor(later, -1))).toBeCloseTo(-1, 9)
  // Drugie naliczenie tego samego czasu niczego nie dodaje.
  expect(bill(later, now + 3 * 864e5)).toBe(later)
  // Pozycja sprzed tej zasady nie ma stawki, więc nic nie płaci.
  expect(bill({ ...p, night: undefined }, now + 9 * 864e5).paid).toBeUndefined()
})

test('zamknięcie po nocach zabiera ich koszt także wtedy, gdy nikt wcześniej go nie naliczył', () => {
  const account = opened()
  const { closed, cash } = closePosition(account, account.open[0].id, 50_000, now + 2 * 864e5, 'hand')
  expect(closed[0].paid).toBeCloseTo(0.01, 9)
  expect(closed[0].pnl).toBeCloseTo(-6 - 10, 1)
  expect(cash).toBeCloseTo(START + closed[0].pnl, 2)
})

test('sam koszt nocy może uruchomić stop loss, a wtedy liczy się cena z rynku', () => {
  const [p] = opened({ sl: -0.01, lever: 100, stake: 100 }).open
  // Spread zabrał już 6% wkładu, więc przyjmijmy stop loss tuż pod obecnym wynikiem.
  const tight = { ...p, sl: -0.08 }
  const { hit } = follow(tight, [{ t: now + 864e5, high: 50_000, low: 49_999 }])
  expect(hit).toMatchObject({ why: 'sl' })
  expect(hit!.mid).toBeLessThanOrEqual(50_000)
})

test('część pozycji zamyka się osobno, a reszta gra dalej na tych samych warunkach', () => {
  const account = opened()
  const [p] = account.open
  const after = closePosition(account, p.id, 51_000, now + 60_000, 'hand', 0.25)
  expect(after.closed).toHaveLength(1)
  expect(after.closed[0]).toMatchObject({ stake: 250, lever: 10, entry: p.entry, why: 'hand' })
  expect(after.open).toEqual([{ ...p, stake: 750 }])
  expect(after.closed[0].id).not.toBe(p.id)
  expect(after.closed[0].pnl).toBeCloseTo(profit(p, 51_000) / 4, 1)
  expect(after.cash).toBeCloseTo(START - 1000 + 250 + after.closed[0].pnl, 2)
  // Druga część ma własny numer, a zamknięcie całości zostawia porządek na rachunku.
  const next = closePosition(after, p.id, 51_000, now + 120_000, 'hand', 0.5)
  const done = closePosition(next, p.id, 51_000, now + 180_000, 'hand')
  expect(new Set(done.closed.map(({ id }) => id)).size).toBe(3)
  expect(done.open).toEqual([])
  expect(done.closed.reduce((sum, c) => sum + c.stake, 0)).toBe(1000)
})

test('gdy zostałoby mniej niż najmniejszy wkład, zamyka się całość', () => {
  const account = opened({ stake: 15 })
  const after = closePosition(account, account.open[0].id, 50_000, now + 1, 'hand', 0.5)
  expect(after.open).toEqual([])
  expect(after.closed[0].stake).toBe(15)
})

test('kroczący stop loss idzie za ceną, nie cofa się i zamyka po spadku o swój odstęp', () => {
  for (const long of [true, false]) {
    const [p] = opened({ long, trail: 0.2 }).open
    const at = (move: number) => 50_000 * (1 + (long ? move : -move))
    const span = (i: number, a: number, b: number) => ({
      t: now + i * 60_000,
      high: Math.max(at(a), at(b)),
      low: Math.min(at(a), at(b)),
    })
    // Od wejścia stop loss stoi 20% wkładu niżej.
    expect(p.sl).toBeCloseTo(shareAt(p, 50_000) - 0.2, 9)
    const up = follow(p, [span(1, 0, 0.03), span(2, 0.03, 0.05)])
    expect(up.hit).toBeNull()
    expect(up.p.sl).toBeCloseTo(shareAt(p, at(0.05)) - 0.2, 9)
    const calm = follow(up.p, [span(3, 0.035, 0.04)])
    expect(calm.hit).toBeNull()
    expect(calm.p.sl).toBe(up.p.sl)
    const { hit } = follow(calm.p, [span(4, 0.04, 0.02)])
    expect(hit).toMatchObject({ why: 'sl', t: now + 4 * 60_000 })
    expect(shareAt(p, hit!.mid)).toBeCloseTo(up.p.sl!, 9)
  }
})

test('w jednej świecy stary poziom liczy się przed przesunięciem', () => {
  const [p] = opened({ trail: 0.2 }).open
  // Świeca urosła o 5% i zeszła o 1%. Stary stop loss leży 2% pod wejściem, więc zostaje cały.
  const { hit, p: after } = follow(p, [{ t: now + 60_000, high: 52_500, low: 49_500 }])
  expect(hit).toBeNull()
  expect(after.sl).toBeGreaterThan(0.25)
})

test('rachunek po drodze cen pamięta przesunięty stop loss i naliczone noce', () => {
  const account = opened({ trail: 0.5 })
  const path = [1, 2, 3].map((d) => ({ t: now + d * 864e5, high: 50_000 + d * 500, low: 50_000 }))
  const after = advance(account, new Map([['BTC', path]]), () => {})
  expect(after.closed).toEqual([])
  expect(after.open[0].paid).toBeCloseTo(0.015, 9)
  expect(after.open[0].sl).toBeGreaterThan(account.open[0].sl!)
  // Bez zmian na pozycji rachunek jest tym samym obiektem, więc nie ma czego zapisywać.
  expect(advance(after, new Map([['BTC', []]]), () => {})).toBe(after)
})

test('zlecenie z kroczącym stop lossem zakłada go po wejściu', () => {
  const account = placeOrder(fresh(december, now), btc({ trail: 0.3 }), 49_000, 50_000, now)
  const after = advance(account, new Map([['BTC', [{ t: now + 1, high: 50_000, low: 48_950 }]]]), () => {})
  expect(after.open[0]).toMatchObject({ trail: 0.3 })
  expect(after.open[0].sl).toBeLessThan(-0.3)
  expect(after.open[0].sl).toBeGreaterThan(-0.32)
})

test('nowe podejście daje świeży rachunek, ale wynik liczy się od wszystkich pieniędzy', () => {
  const account = opened({ stake: START, lever: 50 })
  expect(again(account, now + 1)).toBe(account)
  const lost = closePosition(account, account.open[0].id, 40_000, now + 5, 'burn')
  expect(lost.out).toBe(now + 5)
  const second = again(lost, now + 10)
  expect(second).toMatchObject({ cash: START, open: [], again: [now + 10] })
  expect(second.out).toBeUndefined()
  expect(second.closed).toHaveLength(1)
  expect(triesOf(account)).toBe(1)
  expect(triesOf(second)).toBe(2)
  expect(returnOf(START, 1)).toBe(0)
  expect(returnOf(START, 2)).toBe(-50)
  expect(returnOf(3 * START, 2)).toBe(50)
})
