import type { CardData } from './cardImage'
import { percent } from './model'
import { sample, season } from './stage'
import { tr, words } from './lang'

// Żadna z tych stron nie przyjmuje obrazka z linku. Karta trafia więc do schowka albo do pobranych,
// a gracz dodaje ją w nowym poście. X potrafi dostać z linku gotowy tekst.
export type Network = {
  name: string
  // Co zrobić po otwarciu strony.
  step: string
  // YouTube przyjmuje zdjęcie tylko jako plik wybrany przyciskiem „Obraz”.
  file?: boolean
  link: (text: string, page: string) => string
}
export const networks: Network[] = words([
  {
    name: 'X',
    step: 'Tekst posta już tam czeka.',
    link: (text, page) =>
      'https://x.com/intent/tweet?text=' +
      encodeURIComponent(text) +
      (page && `&url=${encodeURIComponent(page)}`),
  },
  {
    name: 'YouTube',
    step: 'Kliknij „Utwórz”, potem „Utwórz posta” i „Obraz”, żeby ją dodać.',
    file: true,
    link: () => 'https://www.youtube.com/',
  },
  { name: 'Facebook', step: 'Zacznij nowy post.', link: () => 'https://www.facebook.com/' },
  { name: 'Discord', step: 'Otwórz dowolny czat.', link: () => 'https://discord.com/channels/@me' },
])

// Adres strony trafia do posta tylko z opublikowanej wersji, a nie z pliku na dysku.
export const pageLink = () => (location.protocol === 'https:' ? location.origin + location.pathname : '')

export function postText({ entry, result }: CardData) {
  const picks = entry.picks.map((p) => p.symbol).filter(Boolean)
  const team = entry.team && !entry.streamer ? tr` Gram dla: ${entry.team}.` : ''
  if (result)
    return tr`Mój wynik w Bazarku 2027${sample ? tr(' (symulacja)') : ''}: ${percent(result.value)}, miejsce #${result.rank}.${team}`
  return tr`Mój skład ${season ? tr('na Bazarek 2027') : tr('z Bazarka 2.0')}${picks.length ? ': ' + picks.join(', ') : ''}.${team}`
}
