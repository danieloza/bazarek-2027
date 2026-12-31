import { Globe2 } from 'lucide-react'
import flags from './flagi.json' with { type: 'json' }
import { fold } from './model'
import { local, locale, tr, words } from './lang'

const names = local((locale) => new Intl.DisplayNames([locale], { type: 'region' }))
// EU i WORLD to nie kraje, tylko obszary, które obejmuje jeden indeks.
export const countryName = (code: string) =>
  code === 'EU' ? tr('Strefa euro') : code === 'WORLD' ? tr('Cały świat') : names().of(code)!

// Windows nie ma flag w emoji, dlatego rysujemy własne.
export function Flag({ code }: { code: string }) {
  const art = flags[code as keyof typeof flags]
  return (
    <span className="flag" aria-hidden="true">
      {art ? <svg viewBox="0 0 512 512" dangerouslySetInnerHTML={{ __html: art }} /> : <Globe2 />}
    </span>
  )
}

// Rdzenie słów, żeby szukanie rozumiało i „Niemcy”, i „niemieckie”.
const stems: Record<string, string> = words({
  PL: 'polsk',
  US: 'stany usa amerykansk',
  NL: 'holandi holendersk niderland',
  DE: 'niemcy niemiec',
  FR: 'francj francusk',
  IT: 'wloch wlosk',
  CH: 'szwajcar',
  DK: 'dania dunsk',
  SE: 'szwecj szwedzk',
  NO: 'norweg norwesk',
  GB: 'brytan brytyjsk angli angielsk',
  ES: 'hiszpa',
  JP: 'japon',
  KR: 'korea koreansk',
  HK: 'hongkon',
  TW: 'tajwan',
  CN: 'chiny chinsk',
  CA: 'kanad',
  AU: 'australi',
  IN: 'indie indyjsk',
  BR: 'brazyl',
  SA: 'arabi saudyjsk',
  CZ: 'czechy czesk',
  HU: 'wegry wegiersk',
  AT: 'austria austriac',
  SG: 'singapur',
  FI: 'finland finsk',
  ZA: 'rpa afryk',
  TH: 'tajland tajsk',
  BE: 'belgi',
  GR: 'grecj greck',
  ID: 'indonezj',
  MX: 'meksyk',
  TR: 'turcj tureck',
  PT: 'portugal',
  IL: 'izrael',
  IE: 'irland',
  LU: 'luksembur',
  UY: 'urugwaj',
  MY: 'malezj',
  NZ: 'zeland nowozeland',
  LT: 'litw litewsk',
  IS: 'island',
  EE: 'eston',
  LV: 'lotw lotewsk',
  EU: 'euro europ',
})
// Końcówki odmiany bywają różne, ale rdzeń musi się zgadzać w całości.
export const matches = (word: string, list: string) =>
  list
    .split(' ')
    .some((stem) =>
      stem.length < 4 || word.length < 4
        ? word === stem || (word.length === 3 && stem.startsWith(word))
        : stem.startsWith(word) || (word.startsWith(stem) && word.length - stem.length < 7),
    )
// Pełna nazwa bywa z kilku słów („Korea Południowa”), więc liczy się też każde słowo z niej.
const official = local(() =>
  Object.fromEntries(Object.keys(stems).map((code) => [code, fold(countryName(code)).split(' ')])),
)
export const countriesFor = (text: string) => {
  const word = fold(text)
  return new Set(
    Object.keys(stems).filter(
      (code) =>
        matches(word, stems[code]) ||
        official()[code].some((part) => part === word || (word.length > 4 && part.startsWith(word))),
    ),
  )
}
