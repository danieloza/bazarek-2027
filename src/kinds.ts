import {
  Building2,
  Car,
  ChartLine,
  Clapperboard,
  Cpu,
  Factory,
  Gamepad2,
  HeartPulse,
  Landmark,
  Laptop,
  Pickaxe,
  Plane,
  Shield,
  Ship,
  ShoppingBag,
  Wheat,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { matches } from './countries'
import { fold } from './model'
import { words } from './lang'

// Numer branży to jeden znak w stocks.json (pole „kinds”). Zero oznacza, że źródła jej nie podają.
export const INDEX = 17
const table: [name: string, icon: LucideIcon, stems: string][] = words([
  ['Technologie', Laptop, 'technolog oprogramowan software informaty it'],
  ['Gry', Gamepad2, 'gry gier growa gaming gamedev'],
  ['Czipy', Cpu, 'czip chip polprzewodnik procesor'],
  ['Wydobycie', Pickaxe, 'wydob gornic kopaln surowc'],
  ['Energia', Zap, 'energi energet paliw rafiner naftow gaz'],
  ['Finanse', Landmark, 'bank finans ubezpiecz'],
  ['Zdrowie', HeartPulse, 'zdrow medyc medycz biotech farmac leki'],
  ['Motoryzacja', Car, 'motoryzac samochod auta auto'],
  ['Zbrojenia', Shield, 'zbroj obronn wojsk militar'],
  ['Żywność', Wheat, 'zywno spozyw jedzen napoj rolnic'],
  ['Handel', ShoppingBag, 'handel handlow sklep odziez'],
  ['Media', Clapperboard, 'media film telewiz reklam muzyk'],
  ['Budowa i nieruchomości', Building2, 'budow nieruchomosc dewelop mieszkan'],
  ['Transport', Ship, 'transport logist kolej zeglug'],
  ['Podróże i sport', Plane, 'podroz turyst hotel sport gastro restaurac'],
  ['Przemysł', Factory, 'przemys fabry chemi maszyn'],
  ['Indeksy', ChartLine, 'indeks index'],
])
export const kinds = table.map((row, i) => ({
  id: i + 1,
  icon: row[1],
  get name() {
    return row[0]
  },
}))
export const kindOf = (id: number) => kinds[id - 1]
export const kindsFor = (word: string) =>
  new Set(kinds.filter(({ id }) => matches(fold(word), table[id - 1][2])).map(({ id }) => id))
