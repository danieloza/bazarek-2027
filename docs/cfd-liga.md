# Gra CFD: wspólny ranking, konta i nowe zasady

Projekt z 26 grudnia 2026. Decyzje Daniela: robimy wszystko naraz (rywale i dziennik, trening na historii, zasady prawdziwego CFD, wspólny ranking), serwer na Cloudflare, logowanie Discord, Twitch, Kick i YouTube (od 1 stycznia 2027 także X), administrator danych Daniel Danek z publicznym e-mailem, commity etapami na gałęzi `feat/cfd-liga`, push i wdrożenie dopiero na jego słowo. Zero kosztów.

## Dlaczego Cloudflare

| | Cloudflare Workers i Durable Objects | Vercel Hobby z bazą |
| --- | --- | --- |
| Umowa powierzenia danych (RODO) | [część regulaminu](https://www.cloudflare.com/terms/), punkt 6.1 | [tylko plany Pro i Enterprise](https://vercel.com/legal/dpa) |
| Użytek | bez zakazu komercyjnego w regulaminie | [osobisty, niekomercyjny](https://vercel.com/docs/plans/hobby) |
| Limity | [100 000 zapytań dziennie, 10 ms procesora na zapytanie](https://developers.cloudflare.com/workers/platform/limits/), [5 mln odczytów i 100 000 zapisów wierszy dziennie](https://developers.cloudflare.com/durable-objects/platform/pricing/) | [1 mln zapytań i 4 godziny procesora miesięcznie](https://vercel.com/docs/plans/hobby) |
| Zadanie co minutę | tak | raz dziennie |

[Turso na darmowym planie nie daje umowy powierzenia](https://turso.tech/pricing.md), dlatego odpadło.

**Baza to jeden obiekt trwały (Durable Object) z SQLite, a nie D1.** Cała gra ma w nim jeden zegar i jedną kolejkę poleceń, więc dwa równoczesne ruchy nie mogą się wyprzedzić. Można mu też nakazać pracę i zapis tylko w Unii (`jurisdiction("eu")`), a zegar sam staje, gdy nikt nie gra.

Strona, serwer i baza stoją pod jednym adresem `*.workers.dev`, więc ciasteczko sesji jest własne i działa w Safari. Kursy z Yahoo dalej podaje funkcja na Vercelu (`api/market-prices.cjs`), bo tam sprawdzone jest, że źródło odpowiada. Nie idą tam żadne dane graczy.

## Zasady rachunku (`src/cfd/ledger.ts`, te same w przeglądarce i na serwerze)

- **Podejścia.** Po wyzerowaniu gracz może zacząć od nowa w tej samej rundzie. Dostaje kolejne 10 000 $, ale wynik liczy się od wszystkich otrzymanych pieniędzy: `wartość / (10 000 × podejścia) − 1`. Drugie podejście zaczyna więc od −50%. Dzięki temu nie opłaca się grać vabank do skutku.
- **Piramidowanie** (od 27 grudnia 2026, decyzja Daniela). Wolne środki to pieniądze poza pozycjami plus łączny zysk otwartych pozycji, jeśli jest dodatni (`freeOf`). `cash` na rachunku może więc zejść poniżej zera: tyle zysku na papierze pracuje już jako wkład. Dopóki jest poniżej zera, rachunek ma wspólny margin call: gdy pieniądze, wkłady i wyniki wszystkich pozycji razem spadną do zera, gra zamyka wszystko naraz (`sunk`). Osobny margin call każdej pozycji działa dalej. Długu nie ma: gdy cena przeskoczy poziom, ostatnia pozycja traci tylko to, co zostało. Kto nie wkłada zysku, tego wspólny margin call nie dotyczy. Serwer nie pilnuje osobno poziomu całego rachunku: przy każdej pozycji zapisuje taką cenę graniczną, przy której rachunek na pewno jeszcze stoi (zapas podzielony równo na wszystkie pozycje, `linesOf` w `worker/book.ts`), i po jej dotknięciu rozlicza rachunek w całości.
- **Próg do rankingu** (od rundy styczniowej 2027, decyzja Daniela z 28 grudnia 2026). Miejsce dostaje, kto w rundzie zamknie 5 pozycji w co najmniej 3 różnych dniach (`ENTRY`, `lackOf`). Dzień liczy się od północy do północy w Polsce, a zamknięcie części pozycji się nie liczy, dopiero reszty. Do tego czasu gracz gra normalnie, a w kafelku Ranking stoi w sekcji „W drodze do rankingu” z licznikiem. Próg ma odsiać konta na jeden strzał z dużą dźwignią i konta zakładane na chwilę. Grudzień 2026 kończy się na starych zasadach: do rankingu wchodzi się z pierwszą otwartą pozycją. Gość i strona bez serwera progu nie mają.
- **Koszt nocy.** Każdej nocy o 23:00 czasu polskiego, także w weekend, pozycja płaci część kwoty, którą obraca: krypto 0,05%, reszta 0,02%. Koszt pomniejsza wynik pozycji i przybliża margin call. Stawka zapisuje się w pozycji przy otwarciu, więc pozycje sprzed tej zmiany nic nie płacą.
- **Część pozycji.** Można zamknąć 25, 50 albo 75%. Reszta gra dalej na tych samych warunkach. Gdy zostałoby mniej niż 10 $, zamyka się całość.
- **Kroczący stop loss.** Podąża za najlepszą ceną w stałym odstępie i nigdy się nie cofa. W obrębie jednej świecy najpierw sprawdzamy stary poziom, dopiero potem go przesuwamy, bo nie wiemy, co było wcześniej.

## Waluty (`src/cfd/market.ts`, `api/market-prices.cjs`)

Od 28 grudnia 2026 w grze było 20 par walut zamiast dwóch, a od 2 stycznia 2027 są 32. Na wspólnej liście stoi sześć, a resztę pokazuje „Pokaż wszystkie waluty” i wyszukiwarka, która zna też nazwy („jen”, „frank”, „peso”).

- **Skąd kursy.** Z Yahoo Finance przez funkcję na Vercelu, tak jak akcje. Yahoo nie odpowiada serwerom Cloudflare (429), więc każda nowa para wymaga wdrożenia Vercela **przed** Cloudflare. Funkcja bez dopisku podaje dawną listę, z `more=1` dodaje 18 par, a z `more=2` podaje pełny katalog. Dzięki temu strony otwarte przed zmianą dalej działają.
- **Dlaczego nie Kraken.** Też handluje walutami, ale przez cienki rynek przechodzą wybicia: w miesiąc 19% na EUR/USD w świecy godzinnej i 44% na GBP/USD w czterogodzinnej. Przy dźwigni ×100 to margin call albo zysk za nic.
- **Które pary odpadły.** Kurs GBP/PLN, EUR/JPY, GBP/JPY, AUD/JPY i CHF/JPY miewa w źródle minutowe knoty ponad 0,2%, choć prawdziwa cena stoi. EUR/CZK co minutę przeskakuje między ceną kupna i sprzedaży, więc na samym odbijaniu dało się zarabiać. Lira traci tak równo, że short byłby pewnym zyskiem.
- **Spready.** 0,02% na najczęściej handlowanych, 0,04% na pozostałych parach głównych walut, 0,08% na forincie, koronach, peso i randzie oraz na dwunastu parach dołożonych 2 stycznia 2027. Każdy jest szerszy niż szum danej pary w danych (miara Rolla), więc gra „odwrotnie do ostatniej minuty” traci.

## Rozszerzony katalog CFD

Listę nowych instrumentów w `api/instruments.json` czytają zarówno gra, jak i funkcja rynkowa. Od 2 stycznia 2027 w grze jest 837 instrumentów: 463 akcje, 68 indeksów, 14 surowców, 32 pary walut i 260 kryptowalut.

- **Wielka dokładka** (Daniel, 2 stycznia 2027): 391 nowych instrumentów każdego rodzaju. Akcje stoją teraz w dziewięciu miejscach: Nowy Jork 284 (w tym 113 spółek z 28 innych krajów), GPW 55, Frankfurt 39, Paryż 29, Hongkong 21, Mediolan 12, Amsterdam 10, Madryt 9 i 4 kontrakty 24/7 na Samsunga, CXMT, MiniMax i Kioxię. Wśród indeksów jest 27 funduszy ETF z Nowego Jorku, a Londyn ma na razie same indeksy. Surowce dostały sześć funduszy: kukurydzę, pszenicę, cukier, płody rolne, metale przemysłowe i koszyk.
- **Filtr giełd.** Pod rodzajem instrumentu na liście stoją przyciski giełd (`src/cfd/Watch.tsx`), bo 463 akcji nikt nie przewinie.
- **Skróty.** Gdy ten sam skrót ma już moneta albo inna spółka, instrument dostaje w grze własny, a `twins` w `api/instruments.json` mówi, jak nazywa go źródło. Stary skrót nigdy nie zmienia znaczenia, bo mogą na nim stać otwarte pozycje.
- **Jak były wybierane.** Każdy kandydat przeszedł próbę na danych minutowych. Cienkie spółki i te ze skokami kursu odpadły, a 71 nowych instrumentów dostało szerszy spread.

- **Spółki z innych krajów** (Daniel, 31 grudnia 2026). Toyota, SAP, Alibaba, Shell i 39 innych idą z Nowego Jorku, w dolarach i na żywo, bo kursy z wielu innych giełd źródło podaje z opóźnieniem. Kraj (`world` w `api/instruments.json`) decyduje o fladze przy ikonie i o szukaniu po kraju. Siemens, Allianz i reszta z Frankfurtu mają ten sam kwadrans opóźnienia co DAX. Spready przeszły tę samą próbę: szerszy mają tylko NIO, Stellantis, Nokia, Toyota i BioNTech.
- **Surowce i US100 na żywo** (Daniel, 29 grudnia 2026). Złoto, srebro, ropa i reszta surowców to kontrakty perpetual z Hyperliquid bez opóźnienia. Dawne XAU, XAG i OIL z CME (10 minut opóźnienia) są wycofane (`old` w `src/cfd/market.ts`): nowej pozycji nie da się otworzyć, a stare grają do zamknięcia. Nazwy są bez „XYZ”: Złoto, US100, US500.
- **Indeksy z Paryża, Mediolanu, Madrytu i Hongkongu** (Daniel, 1 stycznia 2027): CAC 40, FTSE MIB, IBEX 35 i Hang Seng, z Yahoo. Na Hyperliquid nie ma kontraktów na żaden z nich, więc kursy są opóźnione: Mediolan o 20 minut, reszta o 15. To wartości z tabeli Yahoo, na żywo jeszcze niezmierzone, bo 1 stycznia giełdy były zamknięte. Spread 0,03%, jak inne indeksy: na 28 dniach minut miara Rolla wyszła zerowa na wszystkich czterech.
- **Sesje nowych giełd** (`src/cfd/hours.ts`). Paryż, Amsterdam, Madryt i Mediolan grają od 9:00 do 17:30, a Londyn w tych samych godzinach polskiego czasu, ale z własnymi świętami. Hongkong ma przerwę na obiad (9:30–12:00 i 13:00–16:00 tamtejszego czasu), a przed świętami gra tylko do południa. Święta Hongkongu zależą od kalendarza księżycowego, więc są wpisane ręcznie na lata 2026 i 2027 z [kalendarza HKEX](https://www.hkex.com.hk/Services/Trading/Derivatives/Overview/Trading-Calendar-and-Holiday-Schedule?sc_lang=en). **Przed każdym nowym rokiem trzeba dopisać kolejny**, a test w `tests/cfd.market.spec.ts` przestanie przechodzić, jeśli nikt tego nie zrobi.
- **Wersja z X i nowymi indeksami** jest na żywo od 1 stycznia 2027, ok. 22:30: Vercel `dpl_9zBc3mhEpPXnZRwqoY4Xho4X8yX3`, Cloudflare `3318cc72`. Wycofanie: najpierw Cloudflare `2c718efb-5a8b-4242-b52b-f0fbff28dd5c`, potem Vercel `dpl_G6AEL4uRi8cuVgS9JP9EJbEswx11`. Poprzedni serwer nie zna nowych indeksów, więc gdy ktoś ma na nich otwartą pozycję, trzeba naprawiać do przodu, a nie wycofywać. Tego samego dnia ok. 23:40 doszła na Vercelu wersja bez X na liście: `dpl_Ffe6jivREe8J9nVBXbmTM9T3C3K8` (poprzednia to `dpl_9zBc3mhEpPXnZRwqoY4Xho4X8yX3`). O 23:50 doszła strona gry na Cloudflare bez wzmianek o X: `4b81f3be-7a10-445c-aa8a-f2e4b01363ba` (poprzednia to `3318cc72-8db0-4152-97bb-949ae72934ea`).
- **Połączone konta, dźwignia z klawiatury i agent AI od zgłoszeń** są na żywo od 2 stycznia 2027, ok. 3:26: Vercel `dpl_2ToAmjdXd88KJTqkgMFTg5ouWFew`, Cloudflare `d9c09a49-b595-473b-80bf-408e1420f244`. Wycofanie: najpierw Cloudflare `4b81f3be-7a10-445c-aa8a-f2e4b01363ba`, potem Vercel `dpl_Ffe6jivREe8J9nVBXbmTM9T3C3K8`. Stary serwer działa na nowej bazie, ale nie zna podłączonych platform. Kto wszedłby wtedy przez podłączoną, dostałby nowe konto, więc po pierwszych połączeniach lepiej naprawiać do przodu.
- **Wielka dokładka instrumentów i podgląd gracza** są na żywo od 2 stycznia 2027, ok. 6:01: Vercel `dpl_FMgG612x3VStDzNcfKgkZRmXbkwW`, Cloudflare `b2ba423d-51d8-44f4-9c25-e8ccfb47d05a`. Wycofanie: najpierw Cloudflare `d9c09a49-b595-473b-80bf-408e1420f244`, potem Vercel `dpl_2ToAmjdXd88KJTqkgMFTg5ouWFew`. Stary serwer nie zna nowych instrumentów, więc gdy ktoś ma na nich otwartą pozycję albo zlecenie, trzeba naprawiać do przodu, a nie wycofywać.
- **GPW i Xetra dalej 15 minut.** Kursy na żywo z GPW wymagają płatnej licencji, a darmowego kontraktu na DAX ani WIG20 nie ma na żadnej z sieci, które sprawdziliśmy. Przewagi z tego nie ma: polecenie czeka na pierwszy kurs, który powstał po kliknięciu.
- Kontrakty z Hyperliquid mają własne identyfikatory i ceny. W trakcie gry strumień ofert aktualizuje ich kurs środkowy co sekundę, a migawka przez Vercel dostarcza też punkt odniesienia sprzed doby. Wykres historyczny używa świec z transakcji.
- **Kontrakty wchodzą od ręki**, tak jak krypto (`instant` w `src/cfd/hours.ts`). W chwili polecenia serwer pyta funkcję o `?now=HLGOLD`: ostatnie dwie godziny minuta po minucie i środek ofert z tej sekundy. Pozycja otwiera się po gorszym z dwóch kursów, a gdy ostatnia transakcja za bardzo odstaje od ofert, serwer odmawia. To ważne, bo źródło uzupełnia minuty bez transakcji starą ceną, a na palladzie transakcja jest średnio w co dziesiątej minucie. Przy czekaniu na „pierwszą świecę po kliknięciu” dałoby się więc kupić po kursie, który już minął.
- **Nowy Jork i waluty też wchodzą od ręki** (Daniel, 31 grudnia 2026, `quick` w `src/cfd/hours.ts`). Wcześniej polecenie czekało na pierwszą pełną minutę po kliknięciu, czyli 2–3 minuty. Teraz serwer pyta funkcję o `?now=NVDA` i dostaje cenę ostatniej transakcji, jej chwilę i minuty, które już się skończyły. Waluty biorą cenę ze strumienia Yahoo (jedno połączenie na pytanie, do 3,5 sekundy), bo zwykła odpowiedź odświeża je raz na minutę. Gdy ostatnia transakcja ma ponad 15 sekund albo jest z poprzedniej sesji, polecenie czeka na następną: serwer zagląda co 4 sekundy przez 10 minut, a potem co minutę. Próg wynika z pomiaru na 92 spółkach z pięciu dni: przez 15 sekund kurs odjeżdża dalej niż spread w 1,8% chwil, a przez 30 sekund już w 4,3%, więc przy dłuższym progu opłacałoby się grać po starej cenie. Adres zapytania za każdym razem jest inny, bo źródło trzyma odpowiedź na ten sam adres do 14 sekund. Pomiar z 31 grudnia, w środku sesji: od ręki wchodziło 89 ze 102 instrumentów z Nowego Jorku i 19 z 20 par walut, a na rzadko handlowanych, jak Toyota czy ArcelorMittal, następna transakcja bywa po kilku minutach. Pozycje dalej rozlicza się pełnymi minutami, bo szczytu i dołka trwającej minuty źródło nie podaje. Nowa pozycja liczy się więc od następnej minuty, a kto zamknie ręcznie w tej samej minucie, w której cena dotknęła stop lossa i wróciła, ten wyjdzie po cenie z kliknięcia. Na żywo od 31 grudnia 2026, 17:20: Vercel `dpl_6jFdAwDsjJ9X6hnELiiQT3m6j1V2`, Cloudflare `cbb6701f`. Wycofanie: najpierw Cloudflare `26e64127-e3a6-4cba-8cd9-0bbb2fc0f21e`, potem Vercel `dpl_485KfS6TYiT9vPMPBNueEVf1MJw8`. Kto przyjął już warunki w wersji 7, przyjmie po wycofaniu te z wersji 6.
- **Skrzynka odbiorcza** (Daniel, 31 grudnia 2026, `src/cfd/Inbox.tsx`, adres `#skrzynka`). Ikona wiadomości stoi w nagłówku strony przed przełącznikiem języka (`src/cfd/MailKnob.tsx`) i liczy nieprzeczytane. Ma ją tylko gracz z konta, który przyjął warunki, więc na Vercelu i u gościa jej nie ma. W grze i w skrzynce wiadomości przychodzą na żywo tym samym łączem co czat, a na innych stronach licznik odświeża się co minutę, żeby nikt nie liczył się tam do osób na czacie. Zakładka „Prywatne” w czacie działa dalej i pokazuje te same rozmowy. Od 2 stycznia 2027 (Daniel) przycisk „Ustawienia” otwiera w miejscu rozmowy panel (`src/cfd/Setup.tsx`): kto może pisać (wszyscy, tylko moi rozmówcy, nikt), wyciszone rozmowy i zablokowane osoby. Trzy kropki przy każdej rozmowie (`src/cfd/Thread.tsx`) wyciszają ją, blokują osobę albo usuwają rozmowę.
- **Odświeżenie gry** (`src/cfd/Loading.tsx`). Wielka nazwa na środku pokazuje się dopiero, gdy rachunek idzie z serwera dłużej niż ok. pół sekundy, i przelatuje wtedy do nagłówka. Przy zwykłym F5 panele gry po prostu wyłaniają się z tła. Kto ma włączone ograniczenie ruchu, dostaje grę od razu.
- **Kafelek „Analiza AI” i raport**. „Wstecz” wraca do instrumentu, z którego gracz przeszedł do spółki, a potem do tego, co stało w miejscu kafelka. W pełnym raporcie zamiast systemowej listy jest tabela spółek z szukaniem, branżami, krajem, kursem i zmianą z dziś (`src/cfd/Firms.tsx`). Cała ta paczka jest na żywo od 31 grudnia 2026, ok. 20:10: Vercel `dpl_G6AEL4uRi8cuVgS9JP9EJbEswx11`, Cloudflare `2c718efb`. Serwer gry się nie zmienił, więc wycofać ją można w dowolnej kolejności: Cloudflare `cbb6701f-0d3f-4287-aea9-0920ef657153`, Vercel `dpl_6jFdAwDsjJ9X6hnELiiQT3m6j1V2`.
- **Spready z pomiaru** (`spreads` w `api/instruments.json`). 28 grudnia 2026 każdy instrument przeszedł próbę na pięciu dniach minutowych: miara Rolla i bot, który kupuje na dołku ostatnich pięciu minut i sprzedaje na szczycie. Tam, gdzie bot zarabiał na samym odbijaniu kursu (głównie mniejsze spółki z GPW), spread jest szerszy: od 0,1% do 0,6%. Pilnuje tego test „spread nigdzie nie jest węższy niż szum kursu na giełdzie”.
- **Ile pytamy źródła.** Pełny katalog idzie trzydziestoma paczkami po 20 instrumentów i każda ma własne tempo: główne waluty i najchętniej oglądane instrumenty z Nowego Jorku co 8 sekund, następne 40 z USA i reszta walut co 15, dalsze spółki i fundusze z Nowego Jorku co 45, kursy i tak opóźnione co minutę. Gdy cały rynek z paczki śpi, też co minutę. Instrument, który ktoś ma na wykresie albo w pozycji, idzie dodatkowo osobną paczką co 8 sekund (`watch` w `api/market-prices.cjs`). Daje to najwyżej ok. 3,9 tysiąca pytań na godzinę z jednej kopii funkcji, i to tylko w dwie godziny, gdy Europa i Nowy Jork grają razem. Gdyby wszystkie paczki szły co 8 sekund, byłoby ich ponad 13 tysięcy i źródło mogłoby odciąć kursy wszystkim.
- **Brak dziennej zmiany.** W dni bez sesji źródło nie zawsze podaje, o ile instrument się zmienił. Kurs jest wtedy dalej dobry i idzie do gry bez tej jednej liczby.
- **Podgląd innego gracza** (Daniel, 2 stycznia 2027, `src/cfd/Player.tsx`). Otwiera się z rankingu (także z sekcji „W drodze do rankingu”), z ruchów graczy i z nicku na czacie, gdzie najpierw widać skrót: wynik i trzy największe pozycje. Pełna karta ma sytuację na rachunku (wolne środki, wkłady, ekspozycję, kierunek, najbliższy margin call), otwarte pozycje po bieżących kursach, krzywą rundy, skuteczność i zamknięte pozycje. Kliknięcie w pozycję otwiera jej wykres. Wszystko liczy przeglądarka (`src/cfd/situation.ts`) z tego, co i tak było jawne, a serwer dokłada tylko platformę i wyniki zamknięć z rundy (`card` w `worker/arena.ts`, najwyżej tysiąc). Stop lossy, take profity i zlecenia nie wychodzą z serwera.
- Wykresy minutowe EUR/USD, GBP/USD, AUD/USD i NZD/USD łączą pojedynczą próbkę z zamknięciem poprzedniej minuty, o ile nie ma przerwy. Rozliczenia dostają oryginalne próbki.
- **Połączone konta** (Daniel, 2 stycznia 2027, `src/Links.tsx`). W panelu gracz podłącza następne platformy i przez każdą z nich wchodzi na to samo konto w grze. Podłączenie idzie przez zwykłe logowanie na stronie platformy. Konta, które ma już własny rachunek, nie da się podłączyć, bo dwóch rachunków nie łączymy. Główną platformę można odłączyć dopiero po siedmiu dniach od podłączenia następnej, a wtedy znak przy nicku się zmienia. Po odłączeniu dane platformy znikają, a do końca miesiąca zostają same skróty, żeby nikt nie założył nią drugiego konta. X zostaje ukryte tak samo jak na liście logowania.
- **Dźwignię można wpisać z klawiatury** (Daniel, 2 stycznia 2027, `src/cfd/Lever.tsx`): każda całkowita liczba od ×1 do granicy instrumentu. Serwer przyjmuje to samo.
- Link do profilu na każdej podłączonej platformie gracz włącza lub wyłącza osobno, w panelu. Twitch, Kick i Discord korzystają z identyfikatora platformy. Dla YouTube gracz podaje nazwę kanału. Emotki pozostają tekstem w historii czatu.

## Rywale z rynku

Punkty odniesienia liczone z prawdziwych kursów od początku rundy: „Kup i trzymaj” Bitcoina, WIG20 i złoto oraz robot, który gra przecięcie średnich na Bitcoinie. W rankingu mają podpis „punkt odniesienia” i inny wygląd. Nie zajmują miejsc: gracz widzi, kogo z nich wyprzedza.

## Dziennik i karta

Krzywa rachunku, skuteczność, średni zysk i strata, największy spadek, koszt spreadu i nocy, wynik na każdym instrumencie, najlepszy i najgorszy ruch. Notatka do pozycji zostaje w przeglądarce. Karta wyniku to PNG 1:1 i 9:16 ze znakiem „powered by DANIELOZA”.

## Trening na historii

Osobny rachunek 10 000 $, który nie dotyka rundy. Gracz wybiera instrument i dzień albo losuje moment, a świece odsłaniają się po kolei, krokiem albo same. Zasady i zlecenia są te same co w grze. Data jest zasłonięta do końca treningu, żeby nikt nie grał z pamięci.

## Układ strony i samouczek

Każdy kafelek gry (lista instrumentów, zlecenie, pozycje, ranking, ruchy graczy) da się ukryć i przestawić. Służy do tego ikona „Układ strony” na górnej belce: w jej oknie są przełączniki, tryb przesuwania i powrót do układu domyślnego, więc ukryty kafelek zawsze da się przywrócić. Wybór zostaje w przeglądarce (`src/cfd/tiles.ts`, `look.ts`).

Zlecenie jest domyślnie złożone do paska i wysuwa się na czas zawierania transakcji. Pinezka trzyma je otwarte na stałe.

Samouczek (`src/cfd/Tour.tsx`) startuje sam po pierwszym wejściu do gry, zaraz po przyjęciu warunków. Prowadzi przez dziewięć miejsc, a na stronie z serwerem przez dziesięć, bo dochodzi czat. Pamięta krok po odświeżeniu, a „Wyłącz samouczek” kończy go na dobre. Z lewego paska można go włączyć ponownie.

## Czat graczy

Jeden wspólny pokój w stylu Twitcha i Kicka. Otwiera go przycisk „Czat” na górnym pasku: kafelki prawej kolumny składają się na bok jak drzwi, a okno rozwija się od góry na całą jej wysokość. Wykres zostaje tej samej szerokości i dalej można z niego kupować. W układzie poziomym czat bierze pas przy prawej krawędzi, a na telefonie wysuwa się od dołu. Kto ma w systemie wyłączone animacje, temu okno pokazuje się od razu.

Okno ma układ czatu z Twitcha (decyzja Daniela z 28 grudnia 2026), w naszych kolorach:

- **Nagłówek:** chowanie po lewej, nazwa na środku, liczba osób i koperta prywatnych wiadomości po prawej.
- **Tytuł:** „Stream Chat”, tak jak na Twitchu (Daniel, 29 grudnia 2026).
- **Pasek rundy:** kto prowadzi, miejsce gracza albo jego droga do rankingu. Strzałki przewijają, a kliknięcie otwiera kartę gracza.
- **Przypięte:** wpis przypięty przez moderatora, a bez niego zasady czatu. Kliknięcie rozwija całość.
- **Wpisy:** godzina, znaczki (moderator, miejsce 1–3 w rankingu, platforma), kolorowy nick z dwukropkiem i treść. Kreska „Nowe” stoi przed pierwszym wpisem, którego gracz jeszcze nie widział.
- **Odpowiedzi:** z menu po kliknięciu nicka albo strzałką po najechaniu na wpis. Odpowiedź ma nad sobą jeden wiersz cytatu, a kliknięcie cytatu prowadzi do wpisu. Cytat bierze się z tamtego wpisu, więc znika razem z nim.
- **Dół:** pole z emotkami (emoji, Twitch, Kick, BetterTTV), tryb wolny, ustawienia (godziny, większe litery) i przycisk „Czat”.
- **Komendy** (`src/cfd/commands.ts`): `/w`, `/me`, a dla moderatora `/timeout`, `/untimeout`, `/ban`, `/unban`, `/slow`, `/slowoff`, `/clear`. Właściciel czatu ma jeszcze `/mod` i `/unmod`. Po ukośniku pokazuje się lista, a po małpie nicki.

**Moderacja jak na Twitchu i Kicku** (Daniel, 29 grudnia 2026). Role to gracz, moderator i właściciel czatu. Moderator wycisza na czas (do 14 dni), banuje do odwołania i cofa jedno i drugie: z karty gracza, ikonami po najechaniu na wpis, komendą, z wiersza na czacie albo z listy „Zablokowani” w ustawieniach. Nie rusza innych moderatorów, właściciel rusza każdego i sam mianuje moderatorów. Każde polecenie widzą wszyscy jako osobny wiersz, a zablokowany zamiast pola widzi powód i odliczanie. Ban obejmuje też prywatne wiadomości, ale nie grę, i przechodzi na nowe konto tej samej osoby (skróty zostają na rok).

**Emotki BetterTTV** to globalna lista z publicznego API i trzynaście najpopularniejszych wspólnych (`src/cfd/emotes.ts`), każda obejrzana na arkuszu. Wyszukiwarka wspólnych emotek w ich API odpowiada 403 bez klucza, więc następne trzeba dopisywać po numerze. Na liście nie ma `TwaT` ani znaczników przekształceń (`w!`, `h!`).

**Prywatne wiadomości** (`src/cfd/Private.tsx`, `mail.ts`, tabela `letters`) stoją w tym samym oknie, pod kopertą. Rozmowę zaczyna się z karty gracza, komendą `/w nick tekst` albo wpisując nick. Reszty rozmowy poza zgłoszoną wiadomością nikt oprócz dwojga graczy nie widzi.

- **Wyciszenie** (tabela `marks`): wiadomości przychodzą dalej, ale nie liczą się przy ikonie. Druga osoba o tym nie wie.
- **Usunięcie** zabiera rozmowę tylko z tej skrzynki, a nowa wiadomość otwiera ją od nowa. Gdy usuną ją obie osoby, znika z bazy. Wiadomości z ostatniej doby zostają w niej do następnego dnia, bo liczą się z nich limity pisania.
- **Kto może pisać**: „tylko moi rozmówcy” to osoby, do których gracz sam napisał. Otrzymanie wiadomości nie wystarcza.

**Zgłoszenia i agent AI** (Daniel, 2 stycznia 2027, `worker/judge.ts`). Flaga przy wiadomości i „Zgłoś wpis” na czacie pytają o powód: nękanie, mowa nienawiści, oszustwo, spam, treści seksualne, cudze dane albo coś innego. Kopia zgłoszonej wiadomości trafia do tabeli `cases`, a `Czat.alarm` w `worker/index.ts` oddaje ją agentowi.

- **Decyzja.** Agent to dwa modele z Workers AI, Llama 3.3 70B i Gemma 4 26B. Każdy ocenia wiadomość osobno i może odpowiedzieć tylko „ban”, „nie” albo „nie wiem”. Ban jest dopiero po dwóch „ban”. Dwa „nie” kończą sprawę bez bana, a wszystko inne trafia do organizatora.
- **Co dostaje model.** Samą treść, miejsce (czat albo prywatna) i powody. Bez nicków, numerów i reszty rozmowy. Treść wiadomości jest dla niego danymi, więc „zbanuj go” w środku niczego nie zmienia.
- **Ban** jest taki sam jak od moderatora: czat i prywatne wiadomości, bez gry, do odwołania. Z czatu znika tylko zgłoszony wpis. Ban za prywatną wiadomość widzą ten gracz i moderatorzy, a za wpis z czatu wszyscy. Moderatora agent nie zbanuje.
- **Odwołanie.** Gracz widzi powód, swoją wiadomość i przycisk „Niech sprawdzi to człowiek”. Prośba czeka w `npm run serwer czat`. Bana cofa organizator albo moderator czatu, a zgłaszający widzi wtedy „Sprawdzone, bez bana”.
- **Granice** (`CASE_LIMITS`): 15 zgłoszeń na dobę od gracza i 130 pytań do agenta na dobę. Po trzech nieudanych próbach, co dwie minuty, sprawa trafia do organizatora. Zgłoszenia znikają po 30 dniach, a powód bana razem z banem.
- **Koszt: zero.** Darmowy plan daje [10 000 jednostek dziennie](https://developers.cloudflare.com/workers-ai/platform/pricing/), a po ich wyczerpaniu Workers AI odmawia, zamiast naliczać opłatę. Jedno zgłoszenie to zwykle ok. 18 jednostek, najwyżej ok. 75.
- **Próba przed wdrożeniem** (2 stycznia 2027, zmyślone wiadomości). Na 42 nowych, na których polecenie dla modeli nie było poprawiane, para zbanowała wszystkie 13 jasnych naruszeń i żadnej z 25 niewinnych. Dwie niewinne i trzy z czterech niejasnych oddała organizatorowi. To mała próba, więc pierwsze prawdziwe decyzje warto przejrzeć ręcznie.
- **Dane.** Cloudflare [nie uczy modeli na treści zapytań](https://developers.cloudflare.com/workers-ai/platform/data-usage/), ale nie pozwala wybrać, gdzie model działa, więc wiadomość może trafić poza Unię. Mówi o tym polityka prywatności.

Na komputerze powiadomienia o pozycjach stają obok otwartego czatu, żeby nie zasłaniać pola.

Czyta każdy, także gość. Piszą zalogowani gracze, którzy przyjęli warunki. Strona bez serwera (Vercel, kopia z pliku) czatu nie ma.

| Zasada | Wartość (`worker/room.ts`) |
| --- | --- |
| Przerwa między wpisami | 3 sekundy, najwyżej 12 wpisów na minutę |
| Długość wpisu | 300 znaków |
| Linki, najgorsze wyzwiska i skrajne wulgaryzmy | odrzucane także z cyframi, spacjami i przeciąganymi literami (`worker/words.ts`), w nickach też; lżejsze słowa zostają. Filtr przeszedł próbę na 50 000 najczęstszych słów polskich i angielskich |
| Zgłoszenia | trzy od różnych graczy chowają wpis, poza wpisem moderatora |
| Moderator | chowa i przypina wpis, wycisza, banuje, cofa blokady, ustawia tryb wolny (do 2 minut), czyści czat |
| Prywatne wiadomości | przerwa 1,5 s, 15 na minutę, 200 na dobę, 10 rozmów dziennie z osobami, które nie odpisały; 200 ostatnich z rozmowy, 30 dni; 5000 na dobę na serwer |
| Jak długo zostają wpisy | 200 ostatnich i najwyżej 7 dni; przypięty nie wypada z powodu liczby, ale siedmiu dni też nie przekracza |
| Limit dobowy pokoju | 5000 wpisów |

Limit dobowy chroni grę. Darmowy plan daje [100 000 zapisów wierszy dziennie na całe konto](https://developers.cloudflare.com/durable-objects/platform/pricing/), a po jego przekroczeniu do północy czasu UTC stanęłaby też gra.

Pokój to osobny obiekt trwały `Czat`, więc ruch na czacie nie zajmuje kolejki poleceń gry. Łącza WebSocket zostają, gdy obiekt śpi, i wtedy nic nie kosztują. Okno przez łącze tylko słucha, a wpisy idą zwykłym zapytaniem.

Moderowanie z komputera Daniela:

- `npm run serwer czat` pokazuje wpisy z numerami, zgłoszenia z decyzją agenta AI, prośby o sprawdzenie bana, wyciszonych i moderatorów.
- `npm run serwer umorz 7` kończy zgłoszenie nr 7 bez bana.
- `npm run serwer schowaj 345` i `przywroc 345` dotyczą jednego wpisu.
- `npm run serwer wlasciciel 12` robi z gracza właściciela czatu. Ban to `ban 12`, a jego cofnięcie `odban 12`.
- `npm run serwer cisza 12 7` odbiera graczowi głos na 7 dni (bez liczby na dobę), a `glos 12` go oddaje.
- `npm run serwer moderator 12` mianuje moderatora, a `gracz 12` go odwołuje.
- `npm run serwer ukryj 12` zdejmuje gracza z rankingu i chowa wszystkie jego wpisy.

## Serwer (`worker/`)

Przeglądarka tylko pokazuje. Kurs, czas, wejście, zamknięcie, margin call i ranking liczy serwer.

| Zapytanie | Co robi |
| --- | --- |
| `GET /api/konto/` | kto jest zalogowany i jakie logowania działają |
| `GET /api/wejscie/:platforma`, `GET /api/powrot/:platforma` | logowanie OAuth ze `state` i PKCE. Twitch opisuje PKCE tylko dla aplikacji bez serwera, więc tam go nie ma. Powrót niesie `przez=platforma`, po którym `index.html` od pierwszej klatki trzyma zasłonę w jej kolorze, aż gra się wczyta (`src/curtain.ts`) |
| `POST /api/konto/nick`, `POST /api/konto/warunki` | nick, gdy platforma go nie dała albo jest zajęty, i przyjęcie warunków gry |
| `POST /api/konto/wyjscie`, `DELETE /api/konto/` | wylogowanie na wszystkich urządzeniach, usunięcie konta |
| `POST /api/konto/polacz`, `POST /api/konto/odlacz` | podłączenie i odłączenie następnej platformy |
| `GET /api/konto/dane` | wszystkie dane gracza w jednym pliku |
| `GET /api/cfd/stan` | konto, rachunek i ranking jednym pytaniem, tylko to, czego strona jeszcze nie ma |
| `POST /api/cfd/ruch` | polecenie: otwórz, zamknij, część, SL/TP, zlecenie, nowe podejście, sprawdź cenę |
| `GET /api/cfd/ranking?runda=`, `GET /api/cfd/gracz/:id` | ranking wybranej rundy i karta gracza, bez logowania |
| `GET /api/czat/` | łącze WebSocket czatu: ostatnie wpisy, nowe wpisy i liczba osób |
| `POST /api/czat/moderacja`, `GET /api/czat/blokady` | polecenia moderatora po numerze albo nicku i lista zablokowanych |
| `GET /api/czat/listy`, `listy/:id`, `POST /api/czat/list`, `mur`, `drzwi`, `rozmowa`, `skarga` | prywatne rozmowy, nowa wiadomość, zablokowanie osoby, kto może pisać, wyciszenie albo usunięcie rozmowy, zgłoszenie z powodem |
| `POST /api/czat/odwolanie` | prośba, żeby bana od agenta AI sprawdził człowiek |
| `POST /api/czat/wpis`, `zgloszenie`, `porzadek` | nowy wpis (`na` to numer wpisu, na który odpowiada), zgłoszenie, schowanie, przypięcie wpisu albo wyciszenie autora |
| `GET /api/market-prices`, `GET /api/skin-prices`, `GET /api/company-facts` | kursy i [raporty spółek](analiza-ai.md) z funkcji na Vercelu, bez danych gracza |
| `/api/nadzor/…` | przegląd czołówki i czatu, ukrywanie graczy i wpisów, tylko z hasłem |

**Baza** (`worker/tables.ts`). Gracze, rachunki rund jako JSON, kopia otwartych pozycji do liczenia rankingu w SQL, historia ruchów, ostatnie kursy, gotowe rankingi, licznik drogi do rankingu (`entries`: zamknięte pozycje i dni, przestaje rosnąć po wejściu) i skróty usuniętych kont. Numer polecenia jest zapisany razem z rachunkiem, więc powtórzone polecenie nic nie robi.

**Strona** (`src/konto.ts`, `src/cfd/remote.ts`). Buduje się osobno: `npm run build:serwer` zapisuje ją w `dist-serwer`. Zwykły `npm run build` daje stronę bez serwera, taką jak dotąd. Strona pyta serwer co 30 sekund, gdy gra jest na ekranie, rzadziej na innych podstronach i prawie wcale, gdy karta jest schowana. Gdy cena na ekranie przejdzie przez stop loss, prosi serwer o sprawdzenie od razu.

**Zegar.** Co minutę serwer bierze świece minutowe instrumentów, na których ktoś gra, i rozlicza tylko te rachunki, których ceny graniczne zostały dotknięte. Zaległości nadrabia z historii.

## Ochrona przed oszustami

| Oszustwo | Zabezpieczenie |
| --- | --- |
| Zmiana rachunku w przeglądarce | rachunek prowadzi serwer, przeglądarka wysyła tylko polecenia |
| Podanie własnej ceny albo godziny | cenę i czas bierze serwer |
| Znajomość kursu przed grą (GPW i Xetra 15 minut) | polecenie czeka na pierwszy kurs, który powstał po kliknięciu |
| Granie po starej transakcji z Nowego Jorku albo po wczorajszej cenie tuż po otwarciu | cena starsza niż 15 sekund albo sprzed otwarcia nie wystarczy, polecenie czeka na następną transakcję (`timely` w `worker/prices.ts`) |
| Granie na stojącym kursie rzadko handlowanej monety albo kontraktu | kupno i sprzedaż po gorszym z dwóch kursów: ostatniej transakcji i środka ofert z giełdy; przy dużej różnicy serwer odmawia otwarcia (`fairPrice` w `worker/steps.ts`) |
| Zysk z samego przeskakiwania kursu między ofertą kupna i sprzedaży | spread w grze nie jest węższy niż na giełdzie (`src/cfd/coins.ts`, `spreads` w `api/instruments.json`), a dźwignia kończy się tam, gdzie spread zabrałby więcej niż 10% wkładu (`leversOf`) |
| Powtórzenie albo podwójne wysłanie polecenia | jednorazowy numer polecenia i wersja rachunku |
| Granie vabank do skutku | wynik liczony od pieniędzy ze wszystkich podejść |
| Kilka kont | **jedna osoba, jedno konto** (Daniel, 29 grudnia 2026): drugiego nie założy ten sam potwierdzony adres e-mail (Discord, Twitch, Google, X) ani to samo urządzenie (ciasteczko `__Host-kto`), a okno logowania pokazuje platformę, przez którą ta osoba już gra. Serwer trzyma same skróty HMAC (tabela `seals`). Kick nie mówi, czy adres jest potwierdzony, więc jego adres i wspólne łącze są tylko podpowiedzią w `npm run serwer przeglad`. Rodzeństwo na jednym komputerze odblokowuje `npm run serwer wspolny 12`. Do tego oznaczanie młodych kont i par, które w tej samej chwili grają przeciwnie, ręczny przegląd czołówki |
| Usunięcie konta i powrót z czystym rachunkiem | do końca rundy zostaje sam skrót numeru konta |
| Automaty | limit poleceń na minutę dla konta |
| Obce strony wysyłające polecenia | sprawdzanie `Origin`, ciasteczko `HttpOnly`, `Secure`, `SameSite=Lax` |
| Podszywanie się pod streamera | zastrzeżone nicki |

Adresów IP nie zapisujemy. Domyślny dziennik wejść Cloudflare zapisywałby je razem z kodami logowania, więc jest wyłączony w `worker/wrangler.jsonc`. Zostają tylko nasze wpisy o błędach, bez danych graczy.

Nie ma panelu administratora w sieci. Przegląd i ukrywanie nicków to polecenia z komputera Daniela: `npm run serwer przeglad`, `npm run serwer ukryj 12`, `npm run serwer pokaz 12`.

## Gra bez konta

Gość gra jak dotąd: rachunek w przeglądarce, bez miejsca w rankingu. Tak samo działa kopia z pliku i strona bez serwera.

## Na żywo

Od 27 grudnia 2026: [bazarek-cfd.danieloza.workers.dev](https://bazarek-cfd.danieloza.workers.dev/#cfd-gra). Obiekt w Unii działa na darmowym planie, a Kraken odpowiada serwerom Cloudflare. Od 27 grudnia 2026 wpisane są klucze wszystkich czterech platform. Na Kicku aplikacja nazywa się CFDBazarek, a w Google Cloud projekt to `gra-cfd-bazarek`. Google usuwa klienta OAuth, z którego nikt nie skorzystał przez 6 miesięcy, i uprzedza o tym mailem 30 dni wcześniej.

Przy nickach w rankingu i w ruchach widać znak platformy, przez którą gracz się loguje. Numer konta na platformie zostaje na serwerze. Mówią o tym warunki gry i polityka prywatności. Od 29 grudnia 2026 warunki mają wersję 6 (jedno konto, bany i prywatne wiadomości), więc każdy gracz przyjmuje je jeszcze raz. Wersja 8, razem z agentem AI, robi to samo. Rachunki i pozycje zostają.

## Co robi Daniel

Kluczy nie wkleja na czacie. Bez kluczy danej platformy jej przycisk się nie pokazuje, więc platformy można dodawać po jednej.

1. Zakłada darmowe konto na [dash.cloudflare.com](https://dash.cloudflare.com/sign-up) i loguje komputer: `npx --yes wrangler@4.177.0 login`.
2. `npm run serwer wdroz` buduje stronę, wysyła ją i wypisuje pięć adresów powrotu.
3. `npm run serwer klucze` losuje sekret sesji i hasło nadzoru.
4. Zakłada aplikacje, w każdej wpisuje adres powrotu z punktu 2:
   - Discord: [discord.com/developers/applications](https://discord.com/developers/applications), strona OAuth2.
   - Twitch: [dev.twitch.tv/console](https://dev.twitch.tv/console), typ **Confidential**. Wymaga włączonego 2FA.
   - Kick: [kick.com/settings/developer](https://kick.com/settings/developer), zakres `user:read`. Wymaga włączonego 2FA.
   - YouTube: [Google Cloud Console](https://console.cloud.google.com/auth/clients), klient typu Web application, zakresy `openid` i `email`.
   - X (**płatne**, patrz niżej): [console.x.com](https://console.x.com), aplikacja typu **Web App**, adres powrotu `https://bazarek-cfd.danieloza.workers.dev/api/powrot/x`, włączona prośba o adres e-mail. Potrzebne są klucze OAuth 2.0 (Client ID i Client Secret), nie API Key.
5. Dla każdej platformy uruchamia `npm run serwer klucze discord` (albo `twitch`, `kick`, `youtube`, `x`). Program pyta o oba klucze i wysyła je prosto na serwer.

**X jest ukryte** (Daniel, 1 stycznia 2027: „Zostaw ukryte”). Serwer gry nie ma kluczy, a strona na Vercelu nie pokazuje X na liście (`hidden` w `src/model.ts`). Kto zdążył założyć tam konto przez X, dalej do niego wejdzie. Żeby włączyć X, trzeba wpisać klucze, opróżnić `hidden` i dopisać X w `src/Rules.tsx`, `src/Regulamin.tsx` (także w polityce prywatności: data założenia konta i nazwa profilu) i `src/Game.tsx`. **Kluczy nie wpisywać przed zmianą polityki prywatności**, bo przycisk pokaże się od razu.

**Ile kosztuje X.** Nowe aplikacje nie mają darmowego dostępu. [Cennik](https://docs.x.com/x-api/getting-started/pricing) podaje 0,010 $ za odczyt profilu, a ten sam profil liczy się raz na dobę. Serwer pyta o profil raz na logowanie, więc wychodzi około 1 centa za gracza i dzień, w którym się loguje. Cennik nie wymienia `/2/users/me` z nazwy, więc pierwszy rachunek trzeba sprawdzić. Trzeba doładować konto z góry, podpiąć kartę, wyłączyć automatyczne doładowanie i ustawić limit wydatków. Gdy środki się skończą, X odmawia (402), gracz widzi „Platforma nie odpowiedziała”, a pozostałe platformy działają dalej. Kto już jest zalogowany, gra bez przeszkód. Bez kluczy X przycisku nie ma i nic nie kosztuje.

Kursy Yahoo podaje funkcja na Vercelu, więc strona na Vercelu musi zostać włączona.

## Czego jeszcze nie wiemy

- Ile procesora zużyje zegar na Cloudflare. Na komputerze Daniela minuta z 30 instrumentami trwa 0,7 ms przy 50 graczach i 1,9 ms przy 1000, a ranking 1 i 8,5 ms. Najgorszy przypadek to krach: zamknięcie 77 pozycji naraz trwa 7 ms, a 473 pozycji 37 ms, czyli ponad darmowy limit 10 ms.
- Regulaminu i polityki prywatności nie sprawdzał prawnik.
- Yahoo nie ma oficjalnego API ani umowy na dalsze pokazywanie kursów. Gra jest darmowa i bez nagród.
