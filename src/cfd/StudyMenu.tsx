import { useState } from 'react'
import { ChartSpline, Check, Plus, Trash2, X } from 'lucide-react'
import { percent } from '../model'
import { Tabs } from './Board'
import { amount } from './format'
import type { Look } from './look'
import { Menu } from './Pop'
import { Step } from './Step'
import {
  label,
  strategies,
  studies,
  studyOf,
  templates,
  usualStudy,
  type Chosen,
  type StrategyKind,
  type StudyKind,
  type Template,
  type Trial,
} from './studies'
import { tr } from '../lang'

export type Report = Trial & { bars: number; span: number }
const same = (a: Chosen[], b: Chosen[]) => JSON.stringify(a) === JSON.stringify(b)
const times = (n: number, one: string, few: string, many: string) =>
  `${n} ${n === 1 ? one : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? few : many}`

// Wynik strategii zwykłymi zdaniami.
function Result({ trial }: { trial: Report }) {
  const hours = trial.span / 36e5,
    days = Math.round(hours / 24),
    span =
      hours < 48
        ? times(Math.max(1, Math.round(hours)), tr('godziny'), tr('godzin'), tr('godzin'))
        : days < 730
          ? tr`${days} dni`
          : tr`${Math.round(days / 365.25)} lat`
  return (
    <div className="desk-trial">
      {trial.deals ? (
        <>
          <p>{tr`Na świecach z wykresu, czyli z ostatnich ${span}, ta strategia zrobiłaby ${times(trial.deals, tr('transakcję'), tr('transakcje'), tr('transakcji'))}, z zyskiem ${trial.wins}.`}</p>
          <p>
            <b className={trial.result < 0 ? 'minus' : 'plus'}>{percent(trial.result)}</b>{' '}
            {tr('bez dźwigni i po odjęciu spreadu. Kupno na początku i trzymanie dałoby')}{' '}
            <b>{percent(trial.hold)}</b>.
          </p>
        </>
      ) : (
        <p>{tr('Na świecach z wykresu ta strategia nie dała ani jednego sygnału. Wybierz inną świecę.')}</p>
      )}
      <small>
        {tr('Wynik z przeszłości nie mówi, co będzie dalej. Strzałki na wykresie pokazują sygnały.')}
      </small>
    </div>
  )
}

// Wskaźniki, strategie i szablony w jednym okienku.
export function StudyMenu({
  look,
  change,
  trial,
}: {
  look: Look
  change: (part: Partial<Look>) => void
  trial?: Report
}) {
  const [tab, setTab] = useState<'studies' | 'strategies' | 'sets'>('studies')
  const [name, setName] = useState('')
  const { studies: chosen, strategy, sets } = look
  const add = (kind: StudyKind) => {
    const next = usualStudy(kind)
    // Druga średnia tego samego rodzaju dostaje inny okres, żeby nie leżała na pierwszej.
    while (chosen.some((c) => same([c], [next])) && next.params[0] < 200)
      next.params[0] = kind === 'sar' ? next.params[0] + 0.01 : next.params[0] * 2
    change({ studies: [...chosen, next].slice(0, 8), hide: look.hide.filter((layer) => layer !== 'studies') })
  }
  const tune = (i: number, k: number, way: number) => {
    const { params } = studyOf(chosen[i].kind),
      { step, least, most } = params[k]
    const value = Math.round((chosen[i].params[k] + way * step) / step) * step
    const next = Math.min(most, Math.max(least, Number(value.toFixed(3))))
    change({
      studies: chosen.map((c, j) =>
        j === i ? { ...c, params: c.params.map((p, m) => (m === k ? next : p)) } : c,
      ),
    })
  }
  const use = (set: Template) =>
    change({ studies: set.studies, hide: look.hide.filter((layer) => layer !== 'studies') })
  const save = () => {
    const title = (name.trim() || tr`Mój szablon ${sets.length + 1}`).slice(0, 24)
    change({
      sets: [...sets.filter((set) => set.name !== title), { name: title, studies: chosen }].slice(-12),
    })
    setName('')
  }
  const count = chosen.length + (strategy ? 1 : 0)
  return (
    <Menu
      name={tr('Wskaźniki, strategie i szablony')}
      className="desk-study"
      icon={<ChartSpline />}
      text={
        <>
          <span>{tr('Wskaźniki')}</span>
          {count > 0 && <i>{count}</i>}
        </>
      }
      pop="study"
    >
      {() => (
        <>
          <Tabs
            label={tr('Co pokazać na wykresie')}
            list={[
              ['studies', tr('Wskaźniki')],
              ['strategies', tr('Strategie')],
              ['sets', tr('Szablony')],
            ]}
            value={tab}
            pick={setTab}
          />
          <div className="desk-list-box">
            {tab === 'studies' && (
              <>
                {chosen.length > 0 && (
                  <ul className="desk-own">
                    {chosen.map((c, i) => (
                      <li key={c.kind + i}>
                        <b>{studyOf(c.kind).name}</b>
                        <button
                          type="button"
                          aria-label={tr`Usuń wskaźnik ${label(c)}`}
                          onClick={() => change({ studies: chosen.filter((_, j) => j !== i) })}
                        >
                          <X />
                        </button>
                        <div>
                          {studyOf(c.kind).params.map((p, k) => (
                            <label key={p.name}>
                              <span>{p.name}</span>
                              <Step
                                name={`${studyOf(c.kind).name}: ${p.name.toLowerCase()}`}
                                text={amount(c.params[k], p.step < 0.1 ? 2 : p.step < 1 ? 1 : 0)}
                                less={c.params[k] > p.least ? () => tune(i, k, -1) : undefined}
                                more={c.params[k] < p.most ? () => tune(i, k, 1) : undefined}
                              />
                            </label>
                          ))}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <ul>
                  {(Object.keys(studies) as StudyKind[]).map((kind) => (
                    <li key={kind}>
                      <button type="button" disabled={chosen.length > 7} onClick={() => add(kind)}>
                        <b>{studyOf(kind).name}</b>
                        <small>{studyOf(kind).hint}</small>
                        <Plus />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {tab === 'strategies' && (
              <>
                {strategy && trial && <Result trial={trial} />}
                <ul>
                  {(Object.keys(strategies) as StrategyKind[]).map((kind) => (
                    <li key={kind}>
                      <button
                        type="button"
                        aria-pressed={strategy === kind}
                        onClick={() => change({ strategy: strategy === kind ? '' : kind })}
                      >
                        <b>{strategies[kind].name}</b>
                        <small>{strategies[kind].hint}</small>
                        {strategy === kind ? <Check /> : <Plus />}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {tab === 'sets' && (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    save()
                  }}
                >
                  <input
                    value={name}
                    maxLength={24}
                    placeholder={tr`Mój szablon ${sets.length + 1}`}
                    aria-label={tr('Nazwa szablonu')}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <button disabled={!chosen.length}>{tr('Zapisz obecne')}</button>
                </form>
                {!chosen.length && (
                  <p className="desk-note">{tr('Dodaj najpierw wskaźniki, a potem zapisz je razem.')}</p>
                )}
                <ul>
                  {[...sets, ...templates].map((set, i) => (
                    <li key={set.name + i} className={i < sets.length ? 'mine' : undefined}>
                      <button type="button" aria-pressed={same(set.studies, chosen)} onClick={() => use(set)}>
                        <b>{set.name}</b>
                        <small>{set.studies.map(label).join(', ')}</small>
                        {same(set.studies, chosen) ? <Check /> : <Plus />}
                      </button>
                      {i < sets.length && (
                        <button
                          type="button"
                          aria-label={tr`Usuń szablon ${set.name}`}
                          onClick={() => change({ sets: sets.filter((other) => other !== set) })}
                        >
                          <Trash2 />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </>
      )}
    </Menu>
  )
}
