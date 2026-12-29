import { useSyncExternalStore, type ReactNode } from 'react'
import { percent } from '../model'
import { plural } from '../season'
import { deskOf } from './engine'
import { toned } from './Icon'
import { tr } from '../lang'

// Rachunek gracza poza grą: w panelu konta i w nagłówku strony. Zegar i kursy prowadzi wtedy Watcher.
export function useAccount(nick: string) {
  const desk = deskOf(nick),
    view = useSyncExternalStore(desk.subscribe, desk.view)
  // Zanim przyjdą kursy wszystkich otwartych pozycji, wynik byłby nieprawdziwy.
  const known = view.account.open.every((p) => view.quotes.get(p.asset)!.price)
  return { view, result: known ? view.result : undefined }
}

export default function Line({ nick }: { nick: string }): ReactNode {
  const { view, result } = useAccount(nick),
    count = view.account.open.length
  return (
    <>
      {result !== undefined && <b className={toned(result)}>{percent(result)}</b>}{' '}
      {count
        ? `${count} ${plural(count, tr('otwarta pozycja'), tr('otwarte pozycje'), tr('otwartych pozycji'))}`
        : tr('bez otwartych pozycji')}
    </>
  )
}
