import { useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { dollars } from './format'
import { START } from './ledger'

const clauses = [
  'Gram za fake money. Nic nie wpłacam i nic nie wypłacam.',
  'Kursy krypto są prawdziwe. Akcje, indeksy, surowce i waluty mają kursy wymyślone.',
  'Dźwignia mnoży też stratę. Przy ×100 ruch ceny o 1% zabiera cały wkład.',
  'Margin call zamyka pozycję za mnie i nie pyta o zgodę.',
  'Wyzerowany rachunek to koniec. Wracam dopiero w następnej rundzie.',
  'Mój nick, moje ruchy i mój wynik widzą wszyscy gracze.',
  'Mam skończone 18 lat i wiem, że na prawdziwym CFD większość traci pieniądze.',
  'Po przegranej nie dzwonię do brokera o trzeciej w nocy.',
]
const left = (n: number) =>
  n === 1 ? 'Zostało jedno zdanie' : `${n < 5 ? 'Zostały' : 'Zostało'} ${n} ${n < 5 ? 'zdania' : 'zdań'}`

// Bez kompletu zgód gra się nie zacznie. Przyjęcie dostaje miejsce przycisku, żeby odpalić z niego fajerwerki.
export function Terms({ accept }: { accept: (from: DOMRect) => void }) {
  const [ticked, setTicked] = useState(() => clauses.map(() => false))
  const button = useRef<HTMLButtonElement>(null)
  const missing = ticked.filter((on) => !on).length
  return (
    <main id="cfd-gra" className="desk-terms">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!missing) accept(button.current!.getBoundingClientRect())
        }}
      >
        <div className="desk-terms-top">
          <h1>Warunki gry</h1>
          <p>
            Zaznacz osiem zdań, a na Twój rachunek trafi {dollars(START)} na niby. Każdy zaczyna z tą samą
            kwotą.
          </p>
          <div>
            <button className="pill lime" ref={button} disabled={!!missing}>
              {missing ? left(missing) : 'Akceptuję i gram'}
            </button>
            {!!missing && (
              <button type="button" className="desk-link" onClick={() => setTicked(clauses.map(() => true))}>
                Zaznacz wszystkie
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
