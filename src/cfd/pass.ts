import { demo } from '../demo'
import { load } from '../model'
import { tr } from '../lang'

// Przepustka do gry: warunki przyjmuje każde konto osobno. Ten plik jest mały,
// bo korzysta z niego strona główna, która nie wczytuje całej gry.
export const passKey = (nick: string) => `cfd.${nick}`
// Gość z linku ma grać od razu, więc wchodzi bez ekranu z warunkami.
export const joined = (nick: string) =>
  demo || !!load<{ accepted?: string } | null>(passKey(nick), null)?.accepted
// Nagłówek, w którym siada nazwa z zasłony.
export const deskTitle = (nick: string) => (joined(nick) ? tr('Gra CFD') : tr('Warunki gry'))
