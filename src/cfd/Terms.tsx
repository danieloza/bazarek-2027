import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { fireworks } from '../components/ui/fireworks'
import { dollars } from './format'
import { START } from './ledger'
import { TERMS } from '../terms'
import { tr } from '../lang'

const clausesOf = (shared: boolean) => [
  tr('Gram za fake money. Nic nie wpłacam i nic nie wypłacam.'),
  tr('Wszystkie kursy są prawdziwe, a te z giełd w Europie i Hongkongu są opóźnione o 15–20 minut.'),
  tr('Dźwignia mnoży też stratę. Przy ×100 ruch ceny o 1% zabiera cały wkład.'),
  tr('Margin call zamyka pozycję za mnie i nie pyta o zgodę.'),
  tr(
    'Zysk z otwartych pozycji mogę od razu włożyć w następne. Gdy zniknie, margin call zamknie cały rachunek.',
  ),
  tr('Za każdą noc z otwartą pozycją płacę: na krypto 0,05% kwoty, którą obracam, a na reszcie 0,02%.'),
  tr('Po wyzerowaniu mogę zacząć od nowa, ale wynik liczy się od pieniędzy ze wszystkich podejść.'),
  shared
    ? tr(
        'Mam jedno konto, a rachunek prowadzi serwer gry. Mój nick, platformę, wynik, pozycje, ruchy i wpisy na czacie widzą wszyscy, a stop lossy i take profity tylko ja. Za złamanie zasad czatu agent AI może odebrać mi głos, a ja mogę poprosić, żeby sprawdził to człowiek.',
      )
    : tr('Rachunek, ruchy i wynik zapisują się tylko w tej przeglądarce. Skasuję jej dane, skasuję grę.'),
  tr('Mam skończone 18 lat i wiem, że na prawdziwym CFD większość traci pieniądze.'),
  tr('Po przegranej nie dzwonię do brokera o trzeciej w nocy.'),
]
const left = (n: number) =>
  n === 1
    ? tr('Zostało jedno zdanie')
    : `${n < 5 ? tr('Zostały') : tr('Zostało')} ${n} ${n < 5 ? tr('zdania') : tr('zdań')}`

// Bez kompletu zgód gra się nie zacznie. Przyjęcie dostaje przycisk, bo z niego rusza przejście do gry.
export function Terms({
  accept,
  shared = false,
}: {
  // Zwraca false, gdy serwer gry nie odpowiada.
  accept: (from: Element) => Promise<boolean>
  // Rachunek prowadzi serwer i widzą go inni.
  shared?: boolean
}) {
  const clauses = clausesOf(shared)
  const [ticked, setTicked] = useState(() => clauses.map(() => false))
  const [state, setState] = useState<'' | 'wait' | 'failed'>('')
  const button = useRef<HTMLButtonElement>(null)
  const missing = ticked.filter((on) => !on).length
  // Zaraz po przyjęciu warunków lecą fajerwerki, a wykres właśnie wtedy wjeżdża na swoje miejsce.
  useEffect(() => fireworks({ trial: true }), [])
  return (
    <main id="cfd-gra" className="desk-terms">
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (missing || state === 'wait') return
          setState('wait')
          setState((await accept(button.current!)) ? '' : 'failed')
        }}
      >
        <div className="desk-terms-top">
          <h1>{tr('Warunki gry')}</h1>
          <p>
            {tr`Zaznacz dziesięć zdań, a na Twój rachunek trafi ${dollars(START)} na niby. Każdy zaczyna z tą samą kwotą. Resztę opisuje`}{' '}
            <a href={TERMS} target="_blank">
              {tr('regulamin')}
            </a>
            .
          </p>
          <div>
            <button className="pill lime" ref={button} disabled={!!missing}>
              {missing ? left(missing) : tr('Akceptuję i gram')}
            </button>
            {state === 'failed' && (
              <p role="alert">{tr('Serwer gry nie odpowiada. Spróbuj jeszcze raz za chwilę.')}</p>
            )}
            {!!missing && (
              <button type="button" className="desk-link" onClick={() => setTicked(clauses.map(() => true))}>
                {tr('Zaznacz wszystkie')}
              </button>
            )}
          </div>
        </div>
        <ul>
          {clauses.map((text, i) => (
            <li key={text}>
              <label>
                <input
                  type="checkbox"
                  checked={ticked[i]}
                  onChange={(e) => setTicked(ticked.map((on, k) => (k === i ? e.target.checked : on)))}
                />
                <i aria-hidden="true">
                  <Check />
                </i>
                <span>{text}</span>
              </label>
            </li>
          ))}
        </ul>
      </form>
    </main>
  )
}
