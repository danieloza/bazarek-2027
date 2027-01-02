import { useEffect, useRef, useState } from 'react'
import type { Deal } from './deal'
import { lever as times } from './format'
import { fits, leversOf, mostOf } from './ledger'
import { tr } from '../lang'

// Dźwignia wpisywana z klawiatury. Może być dowolną liczbą całkowitą do najwyższej na tym instrumencie. Inna zostaje
// w polu razem z wyjaśnieniem, a przyciski kupna czekają, tak samo jak przy wkładzie.
export function useLever({ asset, draft, change }: Pick<Deal, 'asset' | 'draft' | 'change'>) {
  const { lever } = draft,
    most = mostOf(asset),
    steps = leversOf(asset)
  // Tekst prosto z pola i dźwignia, która stała wtedy w zleceniu.
  const [typed, setTyped] = useState<{ text: string; lever: number }>()
  // Dźwignię zmieniło coś innego: przycisk z listy, plus albo nowy instrument.
  if (typed && typed.lever !== lever) setTyped(undefined)
  const enter = (raw: string) => {
    const text = raw.replace(/\D/g, '').slice(0, 3),
      next = fits(asset, +text) ? +text : lever
    if (next !== lever) change({ lever: next })
    setTyped({ text, lever: next })
  }
  // Na innym instrumencie ta sama liczba może już pasować.
  useEffect(() => {
    if (typed) enter(typed.text)
  }, [most])
  const pick = (next?: number) => {
    if (next === undefined) return
    change({ lever: next })
    setTyped(undefined)
  }
  // Minus i plus skaczą po stopniach z listy, także od liczby spoza niej.
  const down = steps.filter((n) => n < lever).at(-1),
    up = steps.find((n) => n > lever)
  return {
    ...{ most, enter, pick, up, down },
    text: typed ? typed.text : String(lever),
    wrong: typed && !fits(asset, +typed.text) ? tr`Wpisz dźwignię od ×1 do ${times(most)}.` : '',
    // Pole wraca do dźwigni ze zlecenia.
    settle: () => setTyped(undefined),
  }
}

export function LeverField({
  value: { text, wrong, enter, pick, up, down, settle },
  note,
}: {
  value: ReturnType<typeof useLever>
  // Miejsce na stronie, w którym stoi wyjaśnienie.
  note: string
}) {
  // Gracz dopiero wszedł do pola i nic w nim jeszcze nie zrobił.
  const fresh = useRef(false)
  return (
    <span className="desk-stake front desk-lever">
      <input
        type="text"
        inputMode="numeric"
        enterKeyHint="done"
        autoComplete="off"
        aria-label={tr('Dźwignia, wpisz liczbę')}
        aria-invalid={!!wrong}
        aria-describedby={wrong ? note : undefined}
        value={text}
        onFocus={({ target: node }) => {
          node.setSelectionRange(0, node.value.length)
          fresh.current = true
        }}
        onMouseUp={(e) => {
          // Safari po puszczeniu przycisku stawia kursor i gubi zaznaczenie całej liczby.
          if (fresh.current) e.preventDefault()
          fresh.current = false
        }}
        onBlur={() => {
          if (!wrong) settle()
        }}
        onChange={(e) => {
          fresh.current = false
          enter(e.target.value)
        }}
        onKeyDown={(e) => {
          fresh.current = false
          // Enter zatwierdza samą dźwignię. Pozycję otwiera dopiero przycisk.
          if (e.key === 'Enter') e.currentTarget.blur()
          else if (e.key === 'ArrowUp') pick(up)
          else if (e.key === 'ArrowDown') pick(down)
          else return
          e.preventDefault()
        }}
      />
      <i aria-hidden="true">×</i>
    </span>
  )
}
