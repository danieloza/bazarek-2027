import { load } from '../model'
import { tr } from '../lang'

// Przepustka do gry: warunki przyjmuje każde konto osobno. Ten plik jest mały,
// bo korzysta z niego strona główna, która nie wczytuje całej gry.
export const passKey = (nick: string) => `cfd.${nick}`
export const joined = (nick: string) => !!load<{ accepted?: string } | null>(passKey(nick), null)?.accepted
// Nagłówek, w którym siada nazwa z zasłony.
export const deskTitle = (nick: string) => (joined(nick) ? tr('Gra CFD') : tr('Warunki gry'))
