import { useEffect, useState } from 'react'
import { delta, percent } from '../../model'
import { checkpoints, last, months } from '../../simulation'
import { indices, type IndexName } from '../../indices'
import { Plot, tone } from './plot'
import { useCountUp, useReducedMotion } from './motion'
import { tr } from '../../lang'

// Zmiana w każdym miesiącu, liczona od stanu z końca poprzedniego.
const monthly = (series: number[]) => series.slice(1).map((v, i) => 100 * ((100 + v) / (100 + series[i]) - 1))
function drawdown(series: number[]) {
  let peak = 100,
    worst = 0
  for (const v of series) {
    peak = Math.max(peak, 100 + v)
    worst = Math.min(worst, 100 * ((100 + v) / peak - 1))
  }
  return worst
}

export function CompanyChart({
  series,
  code,
  reference,
  at = series.length - 1,
}: {
  series: number[]
  code: string
  reference?: IndexName
  // Miesiąc wybrany poza wykresem, np. na suwaku w panelu gracza.
  at?: number
}) {
  const [cursor, seek] = useState(at)
  useEffect(() => seek(at), [at])
  const value = useCountUp(last(series), !useReducedMotion(), 800)
  const moves = monthly(series)
  const peak = Math.max(...moves.map(Math.abs))
  const best = moves.indexOf(Math.max(...moves)),
    worst = moves.indexOf(Math.min(...moves))
  const ref = reference && indices[reference]
  return (
    <div className="stock-history">
      <div className="stock-side">
        <div className="stock-result">
          <small>{tr`${checkpoints[cursor]} 2027 · symulacja`}</small>
          <strong style={{ color: tone(series[cursor]) }}>
            {percent(cursor === series.length - 1 ? value : series[cursor])}
          </strong>
          {ref && <span>{tr`${delta(series[cursor] - ref[cursor])} względem ${reference}`}</span>}
        </div>
        <dl>
          {[
            [tr('Najlepszy miesiąc'), months[best], moves[best]],
            [tr('Najsłabszy miesiąc'), months[worst], moves[worst]],
            [tr('Spadek od szczytu'), tr('najgłębszy'), drawdown(series)],
          ].map(([title, when, change]) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd style={{ color: tone(+change) }}>
                {percent(+change)} <small>{when}</small>
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <Plot
        label={tr('Miesiąc notowań spółki')}
        cursor={cursor}
        seek={seek}
        lines={[
          { series, name: code },
          ...(ref ? [{ series: ref, name: reference!, color: 'var(--lilac)', dashed: true }] : []),
        ]}
      >
        <div className="plot-bars" aria-hidden="true">
          {moves.map((move, i) => (
            <i
              key={i}
              className={i + 1 === cursor ? 'on' : ''}
              style={{
                left: ((i + 0.5) / 12) * 100 + '%',
                height: (Math.abs(move) / peak) * 50 + '%',
                [move < 0 ? 'top' : 'bottom']: '50%',
                background: tone(move),
              }}
            />
          ))}
        </div>
      </Plot>
    </div>
  )
}
