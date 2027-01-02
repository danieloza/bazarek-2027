import type { Asset } from './market'
import { tr, words } from '../lang'

// Branża każdej akcji w grze. Numery są te same co w katalogu spółek (kinds.ts i stocks.json), którego gra nie
// wczytuje, bo ma ponad megabajt. Test pilnuje, żeby się nie rozjechały.
export const kinds: Record<number, string> = {
  1: 'AAPL MSFT GOOGL META PLTR ORCL CRM ADBE IBM CSCO DELL MSTR UBER ACP SONY SAP LOGI SPOT ERIC NOK BIDU INFY SHOP ANT SMCI SNDK WDC STXUS PANW CRWD FTNT ZS NET SNOW DDOG MDB NOW INTU APP ANET CRWV FIG HPQ RDDT PINS SNAP ZM DASHUS RIOT IONQ NBIS ACN TME IREN CHKP WIX MNDY CAPFR DSY PRX AMS HK1810 HK0992 HK1024 CRI VRC CBF TXT HLSMSN HLMINIMAX',
  2: 'CDR 11B SE RBLX TTWO U NTES BILI UBI HK0700 TEN',
  3: 'NVDA AMD INTC AVGO MU QCOM ARM TSM ASML IFX CBRS MRVL AMAT LRCX KLAC TXN ADIUS NXPI STM SKHY AIXA ASM BESI HK0981 HLCXMT HLKIOXIA',
  4: 'KGH KTY JSW LWB RIO MT BHP VALE FCX NEM AA B AEM GFI AU HMY SBSW COG',
  5: 'XOM PKN TPE PGE ENAPL TTE SHEL BP ENB CVXUS COP OXY SLB HAL NEE VST CEG OKLO NGG E EQNR CNQ SU CCJ PBR RWE EOAN ENGI VIE ENEL IBE REP HK0883',
  6: 'COIN HOOD JPM BAC GS V MA AXP PKO PEO PZU KRU MBK BHW ING MIL XTB ALR GPW MUFG ALV CBK C WFC MS BLK SCHW BX SPGI PYPL SOFI AFRM XYZ CRCL MARA SMFG MFG NMRJP DB INGNL HSBC BCS NWG UBS SAN BBVA KLAR FUTU HDB IBN ETOR RY TD NU XP MUV2 DB1 HNR1 BNP GLE ACA CS ADYEN ABN UCG G CABK HK1299 HK2318 HK0388 HK0939 HK1398',
  7: 'LLY JNJ PFE MRK UNH NEU MAB BNTX PHG AZN GSK NVO TEVA BAYN ABBV AMGN GILD BMY MRNA TMO ABT ISRG HIMS CVS ARGX SNY NVS ALC GMAB MDT FRE SHL MRKDE ELFR SNT DIA',
  8: 'TSLA CAR TM STLA RACE NIO LI XPEV MBG BMW VOW3 P911 F GM RIVN LCID HOG HMC CON RNO ML PIRC HK1211 HK0175 HK2015 APR',
  9: 'BA RHM SPCX LMT RTX NOC GD RKLB GE MTX HAG AIR SAF HO LDOIT',
  10: 'KO PEP PM MO MDLZ KHC MNST DEO BTI BUD FMX BN RI HEIA CPR',
  11: 'AMZN WMT COST HD NKE PG ALE LPP DNP ZAB ASB PCO UL ONON BABA PDD JD CPNG LULU MELI ADS ZAL EBAY TGT LOW TJX CROX EL CL GME HEN3 BEI PUM HFG MC OR RMS KER CA AD MONC BC ITX HK3690 HK2020 AMCPL',
  12: 'NFLX DIS CPS WPL DTE ASTS T VZ TMUS CMCSA VOD ORA UMG KPN TIT TEF CLNX HK0941 DIG',
  13: 'BDX DVL DOM AMT PLD CRH BEKE CX VNA HEI TKA DG SGO ACS PXM',
  14: 'RYAAY DHL LHA DAL UAL AAL LYFT UPS FDX FER ZTO GRAB CNI CP AF PST IAG PKP',
  15: 'MCD SBUX ABNB BFT BKNG MAR HLT CCL RCL DKNG CMG YUM AMC TCOM YUMC QSR TUI1 AC JUVE HK9992 HK1928 RBW EAT',
  16: 'CAT ATT MBR SIE BAS ENR HON MMM DE RELX LIN DTG SY1 SUFR AI AKZA PRY HK3750 HK0669 PCR',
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
