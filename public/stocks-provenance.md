# Katalog spółek do prototypu Bazarku 2027

Stan na 13 grudnia 2026 r. Plik `public/stocks.json` zawiera 31 602 spółki z 51 rynków w 43 krajach i terytoriach oraz 590 kryptowalut. Każda pozycja ma ikonkę. Spółki bez znalezionej ikonki nie trafiły do katalogu. Kluczem jest para kraju rynku i symbolu. Ta sama firma może być notowana na kilku giełdach.

## Źródła

- **GPW**: 402 spółki głównego rynku z [wykazu giełdy](https://www.gpw.pl/spolki), bez pominięć.
- **NewConnect**: 278 z 348 spółek z [oficjalnej listy](https://newconnect.pl/spolki). Dostępne tylko jako dzika karta „Penny stocks”. Pominięto spółki bez ikonki oraz w likwidacji i upadłości.
- **USA**: wykazy [Nasdaq Listed](https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt) i [Other Listed](https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt) z 11 grudnia 2026 r., bez ETF-ów, warrantów i instrumentów dłużnych. Filtr działa po nazwie, więc pojedyncze wpisy mogą być błędne.
- **Pozostałe rynki**: [FinanceDatabase](https://github.com/JerBouma/FinanceDatabase) na [licencji MIT](stock-world-license.txt) oraz wykaz kolekcji ikonek poniżej.
- **Kryptowaluty**: kolejność według kapitalizacji z [CoinGecko](https://www.coingecko.com/), z tokenami, które mają ikonkę na TradingView. Bez stablecoinów i tokenów opakowanych.

## Branże i flagi

Pole `kinds` w `public/stocks.json` to jedna z 16 branż na spółkę. Dla GPW i NewConnect pochodzi z sektorów podanych przez giełdę, dla pozostałych rynków z [FinanceDatabase](https://github.com/JerBouma/FinanceDatabase). Część spółek nie ma branży, bo źródła jej nie podają. Sposób przypisania opisuje `research/katalog/README.md`.

Flagi to wycinek zestawu [circle-flags](https://github.com/HatScripts/circle-flags) 2.8.3 na licencji MIT, tekst w `public/licenses.txt`. Flaga oznacza kraj rynku notowania, a nie siedzibę firmy.

## Ikonki

Większość pochodzi z kolekcji [global-stock-logos](https://github.com/wenjinliuu/global-stock-logos) (wersja `2de656f`). GPW opisuje `research/gpw-logos.md`. Dla NewConnect i części mniejszych giełd użyto ikonek ze stron spółek. Licencja MIT kolekcji dotyczy jej kodu. Znaki należą do właścicieli i służą tu tylko rozpoznaniu spółki. Przed startem konkursu trzeba potwierdzić prawo do ich użycia.

## Ceny dzikich kart

Plik `public/dzikie.json`, stan na 15 grudnia 2026 r. Ceny są orientacyjne, zapisane raz i nie odświeżają się same.

- **Mieszkania (20 miast)**: średnie ceny transakcyjne z rynku wtórnego, [NBP](https://nbp.pl/publikacje/cykliczne-materialy-analityczne-nbp/rynek-nieruchomosci/), III kw. 2026. Toruń, Sopot i Gorzów Wielkopolski to mediana z [GUS BDL](https://bdl.stat.gov.pl/), IV kw. 2025.
- **Karty (274)**: ceny rynkowe TCGplayer podane przez [TCGdex](https://tcgdex.dev/), [Scryfall](https://scryfall.com/docs/api), [YGOPRODeck](https://ygoprodeck.com/api-guide/) i [OPTCG API](https://optcgapi.com/), przeliczone po średnim kursie NBP. 7 kart nie ma ceny i strona pisze to wprost.
- **Skórki CS2 (470)**: najniższa oferta ze [Skinport](https://docs.skinport.com/) w stanie, w którym ofert jest najwięcej.
- **Krypto, kruszce i penny stocks**: kurs z widżetu TradingView po wybraniu pozycji, bez zapisywania. Rod i część kryptowalut nie mają tam potwierdzonego notowania.

Obrazki kart pochodzą z pokemontcg.io, Scryfall, YGOPRODeck i optcgapi, a skórek z [CSGO-API](https://github.com/ByMykel/CSGO-API). Należą do wydawców gier i autorów. Przed startem konkursu trzeba potwierdzić prawo do obrazków i do publikowania tych cen. Comiesięczne rozliczanie kart, skórek i mieszkań wymaga osobnego źródła historii cen.

`stocks.json` nie zawiera notowań. Obecność na liście nie oznacza płynności ani dopuszczenia do konkursu. Organizator musi ustalić dopuszczalne instrumenty i zasady dla firm notowanych na kilku giełdach. Sposób odświeżania opisuje `research/katalog/README.md`.
