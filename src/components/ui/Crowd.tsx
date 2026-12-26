import { type CSSProperties } from 'react'
import { Flag } from '../../countries'
import { benchmark, type IndexName } from '../../indices'
import { percent } from '../../model'
import { players as count } from './StockSearch'

const places = Array.from({ length: 100 }, (_, i) => i)

// Progi opisane słowami. Dzikie karty mają dużo większe wahania, więc dostają szersze.
function steps(wide: boolean): [name: string, from: number, to: number][] {
  return wide
    ? [
        ['Zysk 50% i więcej', 50, Infinity],
        ['Zysk 20–50%', 20, 50],
        ['Zysk 0–20%', 0, 20],
        ['Strata do 20%', -20, 0],
        ['Strata ponad 20%', -Infinity, -20],
      ]
    : [
        ['Zysk 20% i więcej', 20, Infinity],
        ['Zysk 10–20%', 10, 20],
        ['Zysk 5–10%', 5, 10],
        ['Zysk 0–5%', 0, 5],
        ['Strata do 5%', -5, 0],
        ['Strata ponad 5%', -Infinity, -5],
      ]
}

// Dwa proste pytania zamiast histogramu: ilu graczy pobiło indeks i kto ile zarobił.
export function Crowd({
  values,
  index,
  reference,
  mine,
}: {
  values: number[]
  index: IndexName
  reference: number
  // Wynik gracza, który ogląda stronę.
  mine?: number
}) {
  // Przed startem nikt jeszcze nie ma wyniku. Zera stoją na swoich miejscach i czekają na pierwszych graczy.
  const n = values.length
  const above = values.filter((v) => v > reference).length
  // Sto postaci pokazuje udział. Pojedynczy zwycięzca nie znika, a pojedynczy przegrany nie daje pełnej setki.
  const lit = above === 0 ? 0 : above === n ? 100 : Math.min(99, Math.max(1, Math.round((100 * above) / n)))
  const rows = steps(n > 0 && Math.max(...values) - Math.min(...values) > 60).map(([name, from, to]) => {
    const inside = (v: number) => {
      const shown = Math.round(v * 100) / 100
      return shown >= from && shown < to
    }
    return { name, size: values.filter(inside).length, inside, loss: to <= 0 }
  })
  const most = Math.max(1, ...rows.map((r) => r.size))
  return (
    <div className="cmp-crowd">
      <h4>
        <strong>{lit}</strong>
        <span>na 100 graczy {lit === 1 ? 'pokonał' : 'pokonało'}</span>
        <span className="cmp-crowd-index">
          <Flag code={benchmark(index).country} /> {index}
        </span>
      </h4>
      <div className="cmp-people" aria-hidden="true">
        {places.map((i) => (
          <i key={i} className={i < lit ? 'win' : undefined} style={{ '--i': i } as CSSProperties} />
        ))}
      </div>
      <p>
        {n ? `Dokładnie ${above} z ${n}.` : 'Porównanie ruszy z pierwszymi wynikami.'} Indeks:{' '}
        {percent(reference)}.
      </p>
      <h5>Kto ile zarobił</h5>
      <ul>
        {rows.map(({ name, size, inside, loss }) => (
          <li key={name} className={loss ? 'loss' : undefined}>
            <span>{name}</span>
            <div>
              <i style={{ '--part': size / most } as CSSProperties} />
              <b>{count(size)}</b>
              {mine !== undefined && inside(mine) && <em className="you">Ty {percent(mine)}</em>}
              {inside(reference) && (
                <em>
                  <Flag code={benchmark(index).country} /> {index}
                </em>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
