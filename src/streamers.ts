import { channel, crews, fold } from './model'
import { sample } from './stage'

// Streamer wchodzi przez link wysłany na swój adres, a nie przez platformę.
export const EMAIL = 'E-mail'
// Tylko w trybie pokazowym: zmyślone adresy w domenie .test, która nigdy nie istnieje w sieci.
// W prawdziwym konkursie lista adresów leży na serwerze organizatora i nie trafia do przeglądarki.
export const demoAddress = (team: string) => fold(team).replaceAll(' ', '') + '@streamer.test'
const demoBox = new Map(sample ? crews.map((team) => [demoAddress(team), team]) : [])
export const streamerFor = (address: string) => demoBox.get(address.trim().toLowerCase()) ?? ''

// Znaki, którymi da się podrobić litery. „l” i „i” traktujemy jak jedną literę.
const twins: Record<string, string> = {
  ...{ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b' },
  ...{ '@': 'a', $: 's', '!': 'i', '|': 'i', l: 'i' },
  // Cyrylica wyglądająca jak alfabet łaciński.
  ...{ а: 'a', е: 'e', і: 'i', к: 'k', м: 'm', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x' },
}
const plain = (text: string) =>
  [...fold(text)]
    .map((c) => twins[c] ?? c)
    .join('')
    .replace(/[^a-z]/g, '')
const affix = (list: string) => list.split(' ').map(plain).join('|')
const before = new RegExp(`^(${affix('the real its official')})+`)
const after = new RegExp(`(${affix('tv ttv yt live pl real official oficjalny oficjalnie streamer')})+$`)
const names = new Map(crews.map((team) => [plain(team), team]))
names.set(plain(channel), 'Karol Kowalczyk')

// Nick streamera należy tylko do niego. Zwraca nazwę, pod którą ktoś próbuje się podszyć.
export function reserved(nick: string) {
  const text = plain(nick)
  return [
    text,
    text.replace(after, ''),
    text.replace(before, ''),
    text.replace(before, '').replace(after, ''),
  ]
    .map((t) => names.get(t))
    .find(Boolean)
}
