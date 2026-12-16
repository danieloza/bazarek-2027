# Katalog spółek, kryptowalut i ikonek

Wynik to `public/stocks.json` oraz arkusze `public/ikony/N.webp`. Każdy arkusz ma 16 ikonek 64 × 64 px w układzie 4 × 4. Numer ikonki w katalogu wskazuje arkusz (`numer / 16`) i miejsce w nim. Strona pobiera tylko arkusze widocznych pozycji.

Skrypty uruchamia się w osobnym, pustym folderze roboczym, bo pobierają ok. 250 MB. Każdy dostaje ścieżkę projektu jako parametr. Potrzebne są Node 22+, git, curl i Chrome.

1. `git clone --depth 1 --no-checkout https://github.com/wenjinliuu/global-stock-logos gsl`, potem z repozytorium wyjmij `data` (lista `catalog.tsv`, `featured.json`, `top-logoids.json` jako `top.json`). Na Windowsie nie rozpakowuj `logos`, bo są tam nazwy typu `CON.svg`. Skrypty czytają je prosto z gita.
2. Do folderu `fd` pobierz pliki CSV giełd z [FinanceDatabase](https://github.com/JerBouma/FinanceDatabase/tree/main/database/equities).
3. Zapisz stronę [spółek NewConnect](https://newconnect.pl/spolki) jako `nc.html` i uruchom `newconnect-lista.mjs`.
4. Kolejno: `kandydaci.mjs`, `krypto.mjs`, `strony.mjs`, `newconnect-ikonki.mjs`, `rysuj.mjs`, `buduj.mjs`.

5. Na końcu `branze.mjs` dopisuje do katalogu branże. Sektory GPW i NewConnect są w `gpw-sektory.json`, reszta pochodzi z tych samych plików CSV co w punkcie 2.

`buduj.mjs` odrzuca pozycje bez ikonki, porządkuje nazwy i ustala kolejność: ręczna czołówka, potem wielkość spółki. `krypto.json` i `nc.json` to wyniki z 13 grudnia 2026 r. Po odświeżeniu uruchom `npm test`, testy sprawdzają kompletność ikonek.

## Ceny i obrazki dzikich kart

`node research/katalog/dzikie.mjs <folder na pobrane pliki>` uruchamia się z katalogu projektu. Zapisuje `public/dzikie.json` i arkusze `public/dzikie/N.webp` (4 × 4, po 96 px). Pobrane pliki zostają w podanym folderze, więc pusty folder odświeża ceny, a ten sam folder powtarza wynik bez pobierania. Nie potrzebuje kluczy ani kont.

| Kategoria | Źródło ceny | Uwagi |
| --- | --- | --- |
| Mieszkania | NBP, `ceny_mieszkan.xlsx`, ceny transakcyjne, rynek wtórny | Toruń, Sopot i Gorzów Wielkopolski: mediana z GUS BDL, bo NBP ich nie podaje |
| Pokémon | TCGdex (cena rynkowa TCGplayer z danego dnia) | Lista i obrazki z pokemontcg.io, którego ceny są sprzed miesięcy |
| Magic | Scryfall | Alpha i część Moxów nie ma ceny, zostają z „brak ceny” |
| Yu-Gi-Oh! | YGOPRODeck | |
| One Piece | optcgapi | |
| Skórki CS2 | Skinport, najniższa oferta w złotych | W stanie, w którym jest najwięcej ofert. Obrazki z ByMykel/CSGO-API |

Ceny kart w dolarach skrypt przelicza po średnim kursie NBP. „Pikachu · Illustrator” nie ma ceny ani obrazka, bo praktycznie nie trafia do sprzedaży.
