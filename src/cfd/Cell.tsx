import { useEffect, useMemo, useRef } from 'react'
import { Bell, ChevronDown, Minus, MoonStar, ShoppingCart } from 'lucide-react'
import { percent } from '../model'
import { side } from './Board'
import { Chart, useCandles, type Level } from './Chart'
import { atPart, entryOf, kindOf, midIn, nudge, part, whole, type Acts, type Deal, type Scene } from './deal'
import { orderName } from './engine'
import { offline } from './feed'
import { amount, gain, lever, quote } from './format'
import { Icon, toned } from './Icon'
import { burnOf, levelFor, profit, shareAt } from './ledger'
import { intervals, type Cell as Place, type Look } from './look'
import { assetOf, type Candle } from './market'
import { clamp } from './math'
import { Item, Menu } from './Pop'
import { boardOf, DRILL, inksOf, shapeId } from './shapes'
import { compute, tryOut, type Trial } from './studies'
import type { Hand } from './Tools'
import { Aim, Trade } from './Trade'
import { language, tr } from '../lang'

// Wybór czasu jednej świecy.
export function Steps({ value, pick }: { value: string; pick: (step: string) => void }) {
  const now = intervals.find(([id]) => id === value)!
  return (
    <Menu name={tr`Jedna świeca: ${now[2]}`} icon={now[1]} text={<ChevronDown />} className="desk-steps">
      {(close) =>
        intervals.map(([id, short, name]) => (
          <Item
            key={id}
            text={name}
            note={short}
            pressed={id === value}
            run={() => {
              pick(id)
              close()
            }}
          />
        ))
      }
    </Menu>
  )
}

// Jeden wykres z tym, co gracz ma na tym instrumencie: pozycje, zlecenia, alarmy i nowe zlecenie.
export function Cell({
  desk,
  view,
  look,
  change,
  place,
  set,
  many,
  active,
  activate,
  fresh,
  hand,
  take,
  deal,
  peek,
  setPeek,
  report,
  replay,
  tape,
  over = false,
}: {
  desk: Acts
  view: Scene
  look: Look
  change: (part: Partial<Look>) => void
  place: Place
  set: (part: Partial<Place>) => void
  many: boolean
  active: boolean
  activate: () => void
  // Trening na historii, gdy rynek jest zamknięty. W samym treningu go nie ma.
  replay?: (from: Element) => void
  // Ile razy gracz zresetował ten wykres.
  fresh: number
  hand: Hand
  take: (hand: Hand) => void
  deal: Deal
  // Kierunek, nad którym stoi kursor. Zmienia tylko podgląd na wykresie.
  peek: boolean | null
  setPeek: (long: boolean | null) => void
  // Wynik wybranej strategii na tych świecach.
  report: (trial?: Trial & { bars: number; span: number }) => void
  // Odsłonięte świece z treningu na historii. Bez nich wykres bierze świece z giełdy.
  tape?: Candle[]
  // Trening się skończył, więc daty na osi są już prawdziwe.
  over?: boolean
}) {
  const asset = assetOf(place.asset),
    id = asset.id,
    { price, day, open: trading, feed } = view.quotes.get(id)!
  const { account, alerts } = view
  const { list, failed } = useCandles(asset, +place.step, view.now, tape)
  const end = list?.[list.length - 1]
  const shows = !look.hide.includes('studies')
  const studies = useMemo(
    () => (list && shows ? compute(look.studies, list) : []),
    // Świece z giełdy rosną w tej samej tablicy, więc o zmianie mówi ostatnia cena.
    [list, end?.t, end?.c, look.studies, shows],
  )
  const trial = useMemo(
    () => (list && look.strategy ? tryOut(look.strategy, list, asset.spread) : undefined),
    [list, end?.t, look.strategy, asset],
  )
  const tell = useRef(report)
  tell.current = report
  useEffect(() => {
    if (active)
      tell.current(
        trial && list && { ...trial, bars: list.length, span: list[list.length - 1].t - list[0].t },
      )
  }, [trial, active, list])

  const { draft, aim } = deal
  const levels = useMemo<Level[]>(() => {
    const all: Level[] = []
    const trades = !look.hide.includes('trades')
    const own = account.open.filter((p) => p.asset === id)
    const cash = (share: number, stake: number) => gain(share * stake, (share * stake) % 1 ? 2 : 0)
    if (trades)
      for (const p of own) {
        const pnl = price ? profit(p, price) : 0,
          at = price ? shareAt(p, price) : 0
        all.push({
          id: p.id,
          price: p.entry,
          tone: 'entry',
          pin: {
            text: () => (
              <>
                {side(p)} <b className={pnl < 0 ? 'minus' : 'plus'}>{gain(pnl, 2)}</b>
              </>
            ),
            acts: [
              ...(p.sl === undefined
                ? [
                    {
                      text: 'SL',
                      name: tr`Dodaj stop loss do pozycji ${side(p)}, ${asset.name}`,
                      run: () => desk.guard(p.id, { sl: Math.min(-0.5, at - 0.1) }),
                    },
                  ]
                : []),
              ...(p.tp === undefined
                ? [
                    {
                      text: 'TP',
                      name: tr`Dodaj take profit do pozycji ${side(p)}, ${asset.name}`,
                      run: () => desk.guard(p.id, { tp: Math.max(1, Math.ceil((at + 0.25) * 4) / 4) }),
                    },
                  ]
                : []),
            ],
            shut: {
              name: tr`Zamknij pozycję ${side(p)}, ${asset.name}`,
              run: () => desk.close(p.id),
              off: view.waiting.has(id) || feed !== 'on' || !trading,
            },
          },
        })
        const { level, shared } = burnOf(account, p, midIn(view))
        // Wspólny margin call to jedna linia, choć dotyczy wszystkich pozycji.
        const line = shared ? `wspólny${p.long}` : p.id + 'b'
        if (level > 0 && !all.some((other) => other.id === line))
          all.push({
            ...{ id: line, price: level, tone: 'burn' },
            label: shared ? tr('Margin call rachunku') : tr('Margin call'),
          })
        for (const [key, tone, name] of [
          ['sl', 'stop', p.trail ? tr('SL kroczący') : 'SL'],
          ['tp', 'take', 'TP'],
        ] as const) {
          const share = p[key]
          if (share === undefined) continue
          all.push({
            id: p.id + key,
            price: levelFor(p, share),
            tone,
            pin: {
              text: (level) => {
                const now = shareAt(p, level)
                return (
                  <>
                    {name} {part(Math.round(now * 100) / 100)}{' '}
                    <b className={toned(now)}>{cash(Math.round(now * 100) / 100, p.stake)}</b>
                  </>
                )
              },
              move: (level) => desk.guard(p.id, { [key]: shareAt(p, level) }),
              shut: {
                name: tr`Usuń ${key === 'sl' ? 'stop loss' : 'take profit'}, ${asset.name}`,
                run: () => desk.guard(p.id, { [key]: undefined }),
              },
            },
          })
        }
      }
    if (trades)
      for (const order of account.orders) {
        if (order.asset !== id) continue
        const as = { asset: id, long: order.long, lever: order.lever, entry: order.price }
        all.push({
          id: order.id,
          price: order.price,
          tone: 'order',
          pin: {
            text: (level) => (
              <>
                {price ? kindOf(asset, order.long, level, price) : orderName(order)}{' '}
                <b>
                  {whole(order.stake)} {lever(order.lever)}
                </b>
              </>
            ),
            move: (level) => desk.shift(order.id, level),
            shut: {
              name: tr`Anuluj zlecenie ${orderName(order)}, ${asset.name}`,
              run: () => desk.cancel(order.id),
            },
          },
        })
        if (order.sl !== undefined)
          all.push({ id: order.id + 's', price: levelFor(as, order.sl), tone: 'stop', soft: true })
        if (order.tp !== undefined)
          all.push({ id: order.id + 't', price: levelFor(as, order.tp), tone: 'take', soft: true })
      }
    if (!look.hide.includes('alerts'))
      for (const alert of alerts) {
        if (alert.asset !== id) continue
        all.push({
          id: alert.id,
          price: alert.price,
          tone: 'alert',
          side: 'right',
          pin: {
            text: () => <Bell />,
            move: (level) => desk.ring?.(id, level, alert.id),
            shut: {
              name: tr`Usuń alarm przy ${quote(alert.price, asset)}`,
              run: () => desk.unring?.(alert.id),
            },
          },
        })
      }
    // Zanim pozycja powstanie, wykres pokazuje, gdzie przy tej dźwigni przepadnie wkład. Gdy gracz ma już
    // pozycję, podgląd pojawia się dopiero nad przyciskiem albo przy zleceniu stawianym na wykresie.
    const planned = aim !== null && active
    if (!deal.out && price && active && (planned || peek !== null || !own.length)) {
      const long = planned ? draft.long : (peek ?? draft.long),
        entry = entryOf({ ...deal, aim: planned ? aim : null }, long)!
      if (planned)
        all.push({
          id: 'aim',
          price: aim,
          tone: 'aim',
          pin: {
            text: (level) => (
              <>
                {kindOf(asset, long, level, price)} <b>{amount(level, asset.digits)}</b>
              </>
            ),
            move: (level) => deal.target(level),
            shut: { name: tr('Anuluj zlecenie z wykresu'), run: () => deal.target(null) },
          },
        })
      const { level: burn, shared } = deal.burnAt(entry, long)
      if (burn > 0)
        all.push({
          id: 'burn',
          price: burn,
          tone: 'burn',
          soft: true,
          label: shared ? tr('Tu byłby margin call rachunku') : tr('Tu byłby margin call'),
          far: shared ? tr('Margin call rachunku byłby') : tr('Margin call byłby'),
        })
      const as = { asset: id, long, lever: draft.lever, entry }
      for (const [key, tone, name] of [
        ['sl', 'stop', tr('Stop loss')],
        ['tp', 'take', tr('Take profit')],
      ] as const) {
        const share = draft[key]
        if (share === undefined) continue
        const level = atPart(deal, entry, share, long)
        if (level <= 0) continue
        const fit = (price: number) => {
          const now = Math.round(shareAt(as, price) * 100) / 100
          return key === 'sl' ? Math.max(-0.95, Math.min(-0.02, now)) : Math.max(0.02, now)
        }
        all.push({
          id: 'soft-' + key,
          price: level,
          tone,
          soft: true,
          pin: {
            text: (level) => (
              <>
                {name} {part(fit(level))}{' '}
                <b className={toned(fit(level))}>{cash(fit(level), Math.min(draft.stake, deal.cash))}</b>
              </>
            ),
            move: (level) => deal.change({ [key]: fit(level) }),
            shut: {
              name: tr`Bez ${key === 'sl' ? 'stop loss' : 'take profit'}`,
              run: () => deal.change({ [key]: undefined }),
            },
          },
        })
      }
    }
    return all
  }, [
    account,
    alerts,
    price,
    look.hide,
    draft,
    aim,
    peek,
    active,
    trading,
    feed,
    deal,
    view,
    asset,
    id,
    desk,
    language.view(),
  ])

  const offer = (at: number, close: () => void) => {
    const order = (long: boolean) => (
      <Item
        key={String(long)}
        icon={<ShoppingCart />}
        text={price ? kindOf(asset, long, at, price) : ''}
        note={quote(at, asset)}
        disabled={!price || deal.out}
        run={() => {
          deal.change({ long })
          deal.target(at)
          close()
        }}
      />
    )
    return (
      <>
        {desk.ring && (
          <Item
            icon={<Bell />}
            text={tr('Ustaw alarm')}
            note={quote(at, asset)}
            run={() => {
              desk.ring!(id, at)
              if (look.hide.includes('alerts'))
                change({ hide: look.hide.filter((layer) => layer !== 'alerts') })
              close()
            }}
          />
        )}
        {order(true)}
        {order(false)}
        <Item
          icon={<Minus />}
          text={tr('Narysuj linię')}
          note={quote(at, asset)}
          run={() => {
            const board = boardOf(tape ? DRILL : id)
            board.set([
              ...board.view(),
              { id: shapeId(), kind: 'level', color: inksOf[0], dots: [{ t: view.now, p: at }] },
            ])
            close()
          }}
        />
      </>
    )
  }
  // Zlecenie z wykresu zaczyna się tam, gdzie cena niedawno była, więc linię od razu widać.
  const aimed = () => {
    if (!list || !price) return
    const recent = list.slice(-60),
      reach = Math.max(...recent.map((c) => c.h)) - Math.min(...recent.map((c) => c.l)) || price * 0.002,
      // Na świecach miesięcznych cena bywała bardzo daleko, a zlecenie ma mieć szansę wejść.
      away = clamp(reach * 0.3, price * asset.spread * 1.5, price * 0.1)
    return nudge(asset, price + (draft.long ? -away : away), 0)
  }
  const missing = !list && (
    <p className="desk-empty">
      {offline
        ? tr(
            'Wszystkie kursy w grze są prawdziwe, więc bez internetu ich nie ma. Zagrasz na stronie Bazarka.',
          )
        : failed
          ? tr`${asset.pair ? tr('Giełda Kraken nie podała') : asset.market === 'xyz' ? tr('Hyperliquid nie podało') : tr('Yahoo Finance nie podało')} wykresu. Próbuję ponownie.`
          : tr('Wczytuję wykres z giełdy.')}
    </p>
  )
  const quick = !look.off.includes('quick') && !deal.out
  return (
    <div
      className={'desk-cell' + (many ? ' many' : '') + (active ? ' active' : '')}
      onPointerDownCapture={() => !active && activate()}
    >
      {many && (
        <header>
          <button
            type="button"
            aria-pressed={active}
            aria-label={tr`Wybierz wykres: ${asset.name}`}
            onClick={activate}
          >
            <Icon asset={asset} />
            <b>{asset.name}</b>
          </button>
          <span>{price ? amount(price, asset.digits) : tr('brak kursu')}</span>
          {day !== undefined && <em className={toned(day)}>{percent(day)}</em>}
          {!trading && (
            <i title={deal.closed} aria-label={deal.closed} role="img">
              <MoonStar />
            </i>
          )}
          <Steps value={place.step} pick={(step) => set({ step })} />
        </header>
      )}
      {list ? (
        <Chart
          {...{ asset, list, look, change, levels, studies, hand, take, active, fresh, offer }}
          step={+place.step}
          open={trading && feed === 'on' && !over}
          signals={shows ? (trial?.signals ?? []) : []}
          small={many}
          drill={!!tape}
        >
          {quick && <Trade {...{ deal, aimed, replay }} small={many} peek={setPeek} />}
          {active && <Aim deal={deal} />}
        </Chart>
      ) : (
        missing
      )}
    </div>
  )
}
