import type { Asset } from './market'
import { tr, words } from '../lang'

// Branża każdej akcji w grze. Numery są te same co w katalogu spółek (kinds.ts i stocks.json), którego gra nie
// wczytuje, bo ma ponad megabajt. Test pilnuje, żeby się nie rozjechały.
export const kinds: Record<number, string> = {
  1: 'AAPL MSFT GOOGL META PLTR ORCL CRM ADBE IBM CSCO DELL MSTR UBER ACP SONY SAP LOGI SPOT ERIC NOK BIDU INFY SHOP',
  2: 'CDR 11B SE',
  3: 'NVDA AMD INTC AVGO MU QCOM ARM TSM ASML IFX',
  4: 'KGH KTY JSW LWB RIO MT BHP VALE',
  5: 'XOM PKN TPE PGE ENAPL TTE SHEL BP ENB',
  6: 'COIN HOOD JPM BAC GS V MA AXP PKO PEO PZU KRU MBK BHW ING MIL XTB ALR GPW MUFG ALV CBK',
  7: 'LLY JNJ PFE MRK UNH NEU MAB BNTX PHG AZN GSK NVO TEVA BAYN',
  8: 'TSLA CAR TM STLA RACE NIO LI XPEV MBG BMW VOW3 P911',
  9: 'BA RHM',
  10: 'KO PEP',
  11: 'AMZN WMT COST HD NKE PG ALE LPP DNP ZAB ASB PCO UL ONON BABA PDD JD CPNG LULU MELI ADS ZAL',
  12: 'NFLX DIS CPS WPL DTE',
  13: 'BDX DVL DOM',
  14: 'RYAAY DHL LHA',
  15: 'MCD SBUX ABNB BFT',
  16: 'CAT ATT MBR SIE BAS ENR',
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
  14: 'Transport',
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
