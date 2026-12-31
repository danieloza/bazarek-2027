import type { Asset } from './market'
import { tr, words } from '../lang'

// Branża każdej akcji w grze. Numery są te same co w katalogu spółek (kinds.ts i stocks.json), którego gra nie
// wczytuje, bo ma ponad megabajt. Test pilnuje, żeby się nie rozjechały.
export const kinds: Record<number, string> = {
  1: 'AAPL MSFT GOOGL META PLTR ORCL CRM ADBE IBM CSCO DELL MSTR UBER ACP',
  2: 'CDR 11B',
  3: 'NVDA AMD INTC AVGO MU QCOM ARM TSM ASML',
  4: 'KGH KTY JSW LWB',
  5: 'XOM PKN TPE PGE ENAPL',
  6: 'COIN HOOD JPM BAC GS V MA AXP PKO PEO PZU KRU MBK BHW ING MIL XTB ALR GPW',
  7: 'LLY JNJ PFE MRK UNH NEU MAB',
  8: 'TSLA CAR',
  9: 'BA',
  10: 'KO PEP',
  11: 'AMZN WMT COST HD NKE PG ALE LPP DNP ZAB ASB PCO',
  12: 'NFLX DIS CPS WPL',
  13: 'BDX DVL DOM',
  15: 'MCD SBUX ABNB BFT',
  16: 'CAT ATT MBR',
}
const names: Record<number, string> = words({
  1: 'Technologie',
  2: 'Gry',
  3: 'Czipy',
  4: 'Wydobycie',
  5: 'Energia',
  6: 'Finanse',
  7: 'Zdrowie',
  8: 'Motoryzacja',
  9: 'Zbrojenia',
  10: 'Żywność',
  11: 'Handel',
  12: 'Media',
  13: 'Budowa i nieruchomości',
  15: 'Podróże i sport',
  16: 'Przemysł',
})
const found = new Map(
  Object.entries(kinds).flatMap(([kind, ids]) => ids.split(' ').map((id) => [id, Number(kind)] as const)),
)
// Klucz branży do grupowania i jej nazwa. Krypto, indeksy, surowce i waluty są osobnymi grupami: indeks to wiele branż
// naraz, a reszta to nie spółki.
export const sectorOf = ({ id, group }: Pick<Asset, 'id' | 'group'>) =>
  group === 'Akcje' ? String(found.get(id) ?? '') : group
export const sectorName = (key: string) => names[Number(key)] ?? (key ? tr(key) : tr('Inne'))
