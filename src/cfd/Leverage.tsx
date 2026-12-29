import { useState } from 'react'
import { TrendingDown, TrendingUp } from 'lucide-react'
import { percent } from '../model'
import { dollars, gain, lever as times } from './format'
import { tr } from '../lang'

const LEVERS = [1, 2, 5, 10, 20, 50, 100]
const STAKE = 1000
// Kształt przykładowego notowania. Zaczyna i kończy się na zerze, więc koniec linii wyznacza suwak.
const NOISE = [0, 0.5, 0.1, 0.9, 0.35, -0.45, 0.2, -0.7, -0.2, 0.6, 0.15, -0.35, 0.2, -0.1, 0]
const W = 640,
  H = 340,
  RANGE = 5.6
const y = (change: number) => H / 2 - (change / RANGE) * (H / 2)

// Kalkulator: jeden ruch ceny i to, co dźwignia robi z wkładem.
export function Leverage() {
  const [lever, setLever] = useState(20)
  const [long, setLong] = useState(true)
  const [move, setMove] = useState(1.5)
  const raw = (STAKE * lever * (long ? move : -move)) / 100
  const dead = raw <= -STAKE
  const result = Math.max(-STAKE, raw)
  const limit = (long ? -100 : 100) / lever
  // Pas straty przy ×20 jest niższy od tekstu, więc podpis staje po drugiej stronie linii. W szerszym pasie
  // trzyma się krawędzi wykresu, bo tam nie dochodzi linia ceny.
  const edge = Math.abs(limit) > 4 ? y(limit) : long ? H : 0
  const points = NOISE.map((v, i) => {
    const k = i / (NOISE.length - 1)
    return [k * (W - 60), y(Math.max(-RANGE + 0.2, Math.min(RANGE - 0.2, move * k + v * 0.9)))]
  })
  const path = 'M' + points.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')
  const [endX, endY] = points[points.length - 1]
  return (
    <div className={'cfd-calc' + (result < 0 ? ' down' : '')}>
      <div className="cfd-calc-set">
        <fieldset>
          <legend>{tr('Kierunek')}</legend>
          <div className="cfd-sides">
            <button type="button" aria-pressed={long} onClick={() => setLong(true)}>
              <TrendingUp size={19} /> {tr('Long')}
            </button>
            <button type="button" aria-pressed={!long} onClick={() => setLong(false)}>
              <TrendingDown size={19} /> {tr('Short')}
            </button>
          </div>
        </fieldset>
        <fieldset>
          <legend>{tr('Dźwignia')}</legend>
          <div className="cfd-levers">
            {LEVERS.map((n) => (
              <button type="button" key={n} aria-pressed={n === lever} onClick={() => setLever(n)}>
                {times(n)}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          <span>
            {tr('Zmiana ceny')} <b>{percent(move)}</b>
          </span>
          <input
            type="range"
            min="-5"
            max="5"
            step="0.1"
            value={move}
            aria-valuetext={percent(move)}
            onChange={(e) => setMove(+e.target.value)}
          />
        </label>
      </div>
      <div className="cfd-calc-chart">
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          <line className="open" x2={W} y1={y(0)} y2={y(0)} />
          {/* Podpis mieści się na styk między kropką na końcu ceny a linią straty przy ×100. */}
          <text x={W} y={move > 0 ? y(0) + 25 : y(0) - 10.5} textAnchor="end">
            {tr('Cena otwarcia')}
          </text>
          {Math.abs(limit) < RANGE && (
            <>
              <rect
                className="burn"
                width={W}
                y={limit < 0 ? y(limit) : 0}
                height={limit < 0 ? H - y(limit) : y(limit)}
              />
              <line className="limit" x2={W} y1={y(limit)} y2={y(limit)} />
              <text className="limit" x="4" y={edge} dy={long ? '-0.5em' : '1.2em'}>
                {tr('Tu przepada wkład')}
              </text>
            </>
          )}
          <path d={path} />
          <circle cx={endX} cy={endY} r="7" />
        </svg>
      </div>
      <div className="cfd-calc-out" aria-live="polite">
        <strong>{gain(result)}</strong>
        <p>{tr`${
          dead
            ? tr('Cały wkład przepadł, a gra zamknęła pozycję.')
            : result === 0
              ? tr('Cena stoi, więc wynik też.')
              : tr`${result > 0 ? tr('Zysk') : tr('Strata')} to ${Math.abs(Math.round(result / 10))}% wkładu.`
        } Stawiasz ${dollars(STAKE)}, a obracasz kwotą ${dollars(STAKE * lever)}.`}</p>
      </div>
    </div>
  )
}
