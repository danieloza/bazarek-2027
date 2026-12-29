import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { whole, type Deal } from './deal'
import { amount, dollars, readAmount } from './format'
import { LEAST, stakeDown, stakeUp } from './ledger'
import { tr } from '../lang'

// Wkład wpisywany z klawiatury. Do zlecenia trafia tylko kwota, za którą da się zagrać. Każda inna zostaje w polu
// razem z wyjaśnieniem, a przyciski kupna czekają, więc nikt nie zagra za kwotę, której nie wpisał.
export function useStake({ cash, draft, change }: Pick<Deal, 'cash' | 'draft' | 'change'>) {
  const stake = Math.min(draft.stake, cash)
  // Tekst prosto z pola i wkład, który stał wtedy w zleceniu.
  const [typed, setTyped] = useState<{ text: string; stake: number }>()
  // Wkład zmieniło coś innego: kwota pod ręką albo plus na wykresie.
  if (typed && typed.stake !== draft.stake) setTyped(undefined)
  const problem = (value?: number) => {
    if (value === undefined) return tr('Wpisz, ile chcesz włożyć.')
    if (value < LEAST) return tr`Najmniejszy wkład to ${dollars(LEAST)}.`
    return value > cash ? tr`Masz ${whole(cash)} wolnych środków, więc tyle możesz włożyć najwięcej.` : ''
  }
  const enter = (text: string) => {
    const { value } = readAmount(text),
      next = problem(value) ? draft.stake : value!
    if (next !== draft.stake) change({ stake: next })
    setTyped({ text, stake: next })
  }
  // Wolnych środków ubyło albo przybyło, na przykład po stop lossie, więc wpisana kwota może już pasować.
  useEffect(() => {
    if (typed) enter(typed.text)
  }, [cash])
  const wrong = typed && cash >= LEAST ? problem(readAmount(typed.text).value) : ''
  return {
    ...{ stake, cash, wrong, enter },
    text: typed ? typed.text : amount(stake, stake % 1 ? 2 : 0),
    pick(stake: number) {
      change({ stake })
      setTyped(undefined)
    },
    // Pole wraca do kwoty ze zlecenia.
    settle: () => setTyped(undefined),
  }
}

export function StakeField({
  money: { stake, cash, wrong, text, enter, pick, settle },
  note,
}: {
  money: ReturnType<typeof useStake>
  // Miejsce na stronie, w którym stoi wyjaśnienie.
  note: string
}) {
  // Gracz dopiero wszedł do pola i nic w nim jeszcze nie zrobił.
  const fresh = useRef(false)
  return (
    <span
      className={'desk-stake' + (dollars(1).startsWith('$') ? ' front' : '')}
      style={{ '--signs': Math.max(2, text.length) } as CSSProperties}
    >
      <input
        type="text"
        inputMode="decimal"
        enterKeyHint="done"
        autoComplete="off"
        aria-label={tr('Wkład w dolarach')}
        aria-invalid={!!wrong}
        aria-describedby={wrong ? note : undefined}
        value={text}
        onFocus={({ target: node }) => {
          node.setSelectionRange(0, node.value.length)
          fresh.current = true
        }}
        onMouseUp={(e) => {
          // Safari po puszczeniu przycisku stawia kursor i gubi zaznaczenie całej kwoty.
          if (fresh.current) e.preventDefault()
          fresh.current = false
        }}
        onBlur={() => {
          if (!wrong) settle()
        }}
        onChange={(e) => {
          const node = e.target,
            { text } = readAmount(node.value)
          // Kursor zostaje przy tych samych cyfrach, choć odstępy między nimi się przesuwają. Odstęp przeskakuje
          // tylko klawisz Delete, bo inaczej stałby przed nim w miejscu.
          let after = node.value.slice(node.selectionEnd!).replace(/[^\d.,]/g, '').length,
            at = text.length
          while (after > 0 && at > 0) if (text[--at] !== '\u00a0') after--
          const ahead = (e.nativeEvent as InputEvent).inputType === 'deleteContentForward'
          if (!ahead && text[at - 1] === '\u00a0') at--
          fresh.current = false
          node.value = text
          node.setSelectionRange(at, at)
          enter(text)
        }}
        onKeyDown={(e) => {
          fresh.current = false
          // Enter zatwierdza samą kwotę. Pozycję otwiera dopiero przycisk.
          if (e.key === 'Enter') e.currentTarget.blur()
          else if (e.key === 'ArrowUp') pick(stakeUp(stake, cash))
          else if (e.key === 'ArrowDown') pick(stakeDown(stake))
          else return
          e.preventDefault()
        }}
      />
      <i aria-hidden="true">$</i>
    </span>
  )
}
