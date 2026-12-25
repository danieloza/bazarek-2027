# Bazarek Finansowy 2.0 — pokaz edycji 2027

Otwórz **Bazarek-2027.html** w Chrome bez uruchamiania serwera. Panel, ranking i porównania działają też offline. Zakładka TradingView wymaga dostępu do internetu. Gra CFD potrzebuje prawdziwych kursów, więc w tym pliku da się ją obejrzeć, ale nie da się w niej handlować. Na telefonie najlepiej użyć wersji serwowanej przez HTTP. Podglądy załączników w komunikatorach mogą blokować JavaScript.

## Pokaz w minutę

1. Przewiń scenę z bykiem: cztery hasła i dwa panele. Kliknij **Zbuduj skład** lub **Spółki**. Kliknięcie logo w dowolnym miejscu strony wraca na samą górę, a w trakcie lotu leci raz głos „bajka, zabawa, gra”. Przycisk **Spekulujesz?** w lewym dolnym rogu otwiera okienko z filmem.
2. Wpisz CDR i XTB, potem NVDA i Apple. Ikona wykresu w wierszu spółki otwiera jej prawdziwe notowania z TradingView i z tego widoku też można ją wybrać. Po kliknięciu spółki pod globusem pojawia się jej krótki opis. Krzyżyk na karcie spółki albo drugie kliknięcie na liście ją odznacza. Bez spółki przycisk zmienia się w **Zostaw puste** i pole zostaje puste.
3. Wybierz dziką kartę z listy (krypto, kruszce, penny stocks, mieszkania, karty, skórki) albo pomiń krok. Przy mieszkaniach, kartach i skórkach widać cenę i jej źródło, a po wybraniu krypto, kruszcu lub spółki kurs z TradingView. Obróć karuzelę albo kliknij twarz na pasku pod nią i wybierz team streamera.
4. Załóż konto przez Discord, Twitch, Kick albo YouTube w trybie demo, sprawdź skład i kliknij **Zatwierdź skład**. Z przycisku startują rakiety, które lecą jak wykres notowań i wybuchają świecami nad widokiem „Wchodzisz do gry” (`src/components/ui/fireworks.ts`, wyłączone przy ograniczonym ruchu). Na kartę gracza spada pieczęć i od razu można ją udostępnić. Do końca 30 grudnia skład zmienisz w swoim panelu przyciskiem **Zmień skład**. Konto i nick zostają.
5. W linii **Podgląd** nad nagłówkiem sekcji wybierz **W trakcie** albo **Finał**. Przed startem panel odlicza czas, a wyniki otwiera **Zobacz przykładowy sezon**. W panelu przesuń miesiąc, kliknij **Odtwórz sezon** i odwróć kartę gracza. Potem przejdź do rankingu. Przełącz indeks, wskaż miesiąc na wykresie, odwróć kafelek „Powyżej S&P 500”, wpisz „gry Japonia” w wyszukiwarkę i kliknij wiersze graczy. Przejdź do rankingu dzikich kart i wyboru miesiąca dla społeczności.
6. Kliknij **Poznaj CFD demo** obok **Zbuduj skład**: z przycisku rozlewa się koło i otwiera stronę o CFD. Przewijaj, aż animacja zamieni się w okrąg z pojęciami, a potem sprawdź w kalkulatorze, przy jakim ruchu kursu przepada wkład. **Strona główna** w lewym górnym rogu wraca przez wir. **Zagraj za fake money** prowadzi przez konto i osiem zgód do gry z 10 000 $. W grze kliknij **SL**, **TP** i **Stop/limit** na wykresie, przeciągnij linię zlecenia, włącz cztery wykresy i narysuj Fibonacciego. Potem otwórz pozycję i kliknij logo: dzwonek w nagłówku pokazuje wynik i powiadomienia z gry na każdej podstronie.

## Etapy sezonu

Strona zmienia się z kalendarzem (`src/stage.ts`, czas polski):

- **Przed startem**, do poniedziałku 4 stycznia 2027, 9:00: po intrze są odliczanie, zapisy i teamy (`src/Signup.tsx`), a ranking, porównania i społeczności mają plakietkę „Przykładowy sezon”. Składy można zapisywać i zmieniać do końca 30 grudnia 2026. Od 31 grudnia są zamknięte, a odliczanie liczy już do startu gry.
- **W trakcie**, od otwarcia GPW 4 stycznia 2027 (1 stycznia to święto, giełdy stoją): zapisy znikają, ranking jest pierwszy, a wykresy, suwaki i lista miesięcy kończą się na bieżącym miesiącu. Każda spółka startuje od ceny otwarcia pierwszej sesji na swojej giełdzie, tej samej dla wszystkich, którzy ją wybrali. Dzika karta bez sesji startuje od wartości z 4 stycznia, 9:00. Otwarta strona przełącza się sama.
- **Finał**, od 1 stycznia 2028: cały rok i zwycięzca.

Linia **Podgląd** (`src/Stages.tsx`) i adres `/?etap=przed`, `trwa` albo `final` służą tylko do pokazywania demo. Podgląd „W trakcie” udaje 15 czerwca 2027, a „Przed startem” odlicza od dwunastu dni, gdy prawdziwy termin już minął. Ten podgląd przesuwa też zegar zapisów, więc po 31 grudnia `?etap=przed` znów pozwala zatwierdzić skład w tej przeglądarce. W prawdziwym konkursie przełącznik trzeba usunąć, a datę brać z serwera.

## Panel streamera i nowe widoki

- W osobnym profilu przeglądarki wybierz **Zaloguj się → Jesteś streamerem?**. Wpisz demonstracyjny adres `mokrysuchar@streamer.test`, wybierz **Wyślij link → Demo: otwórz skrzynkę → Wejdź jako Mokry Suchar**. Aplikacja nie wysyła poczty. W panelu i zapisanych danych nie ma adresu.
- W panelu streamera (`src/Captain.tsx`) suwak pokazuje wynik teamu za jeden miesiąc, miejsce i jego zmianę. Wyróżnione świece oznaczają miesiące z wyborem celu charytatywnego na 1 000 zł. Dalej widać najlepszą dziesiątkę, trzy kolejne osoby ze stratą do progu oraz popularne spółki. Po zatwierdzeniu składu dochodzi własny wynik od początku sezonu i porównanie z ekipą. Bez składu streamer widzi statystyki ekipy, także po końcu zapisów.
- **Wyloguj się** przy nicku lub w menu telefonu kończy sesję Bazarka. Gracz wraca przez tę samą platformę, streamer przez swój adres testowy. Zatwierdzony skład zostaje zablokowany. Demo nie loguje do zewnętrznych usług ani z nich nie wylogowuje.
- **Udostępnij kartę** jest dostępne po zatwierdzeniu składu. Podgląd i plik PNG powstają lokalnie. Wybierz skład lub wynik za okres od początku roku do widocznego miesiąca. Formaty to 1080 × 1350 i 1080 × 1920. Pobieranie pozostaje dostępne również w przeglądarce bez obsługi plików w Web Share lub schowku. Aby wyłączyć zdjęcia w eksporcie, ustaw `SHARE_PHOTOS = false` w `src/cardImage.ts` i zbuduj projekt ponownie. Przyciski X, YouTube, Facebook i Discord (`src/social.ts`) przygotowują post: karta trafia do schowka albo do pobranych, a okno pokazuje, gdzie ją dodać. Żaden z tych portali nie przyjmuje obrazka z linku, a gotowy tekst posta dostaje tylko X.
- **Profil** w rozwiniętym wierszu rankingu oraz nick wśród rywali, w dziesiątce lub przy liderze ekipy otwierają `#gracz/<nick>`. Przykład to [Mokry Suchar](https://bazarek-2027-demo.vercel.app/#gracz/Mokry%20Suchar). Profil pokazuje symulację bez danych konta. **Porównaj ze mną** dodaje obie osoby, jeśli jesteś zalogowany i masz skład. Wstecz przywraca widok listy w tej samej karcie.
- Przy grudniu w swoim panelu wybierz **Twój rok**. Pięć plansz pokazuje wynik gracza, najlepszy miesiąc, wkład spółki, najlepsze miejsce i kartę do zapisania. Działają dotyk, strzałki, pauza i Escape. Ograniczony ruch wyłącza automatyczną zmianę plansz. Dane pochodzą z `src/season.ts`.

## Panel gracza i porównania

- Miejsca ex aequo wynikają z wartości zaokrąglonych do dwóch miejsc po przecinku. Przy dwóch pierwszych miejscach kolejny gracz ma trzecie. Dzikie karty mają niezależną kolejność, a wspólne podium można rozwinąć. Przy równoczesnej próbie zatwierdzenia składu w dwóch kartach przeglądarka, która obsługuje Web Locks, kolejkuje zapisy.
- W symulacji spółkę identyfikuje kod kraju i symbol. Dla identycznych symboli w jednym składzie widać kody rynków, np. PL:CDR, CA:CDR i AU:CDR. Wersja demonstracyjna zachowuje poprzednie przebiegi dla 36 spółek stałej puli. Symulacje innych instrumentów mogą się zmienić.

- Skład można układać bez logowania, ale zatwierdzić tylko z kontem. Konto zakłada się raz, przez jedną z czterech platform (`src/account.ts`), i tylko nią można się potem zalogować. Nick pochodzi z platformy, gracz go nie wpisuje. Demo pokazuje przykładowy, np. Gracz_Discord.
- Panel gracza (`src/Panel.tsx`, adres `#panel`) pokazuje dane zalogowanej osoby. Przed zatwierdzeniem prowadzi krok po kroku do składu. Po zatwierdzeniu pokazuje wynik, miejsce, skład, sąsiadów w tabeli, pojedynek ze streamerem, team i odznaki dla wybranego miesiąca. Liczby pochodzą z tej samej symulacji co ranking (`src/season.ts`). Dane konta i dodatkowy przycisk wylogowania są z tyłu karty gracza.
- Puste pole w składzie ma 25% wagi i daje 0% przez cały rok. Można zostawić puste nawet wszystkie cztery. Odznaczenie jednej spółki nie przesuwa pozostałych. Składy zapisane w starszej wersji jako „Gotówka” pokazują się teraz jako „Puste pole”.
- Najechanie na logo spółki otwiera dymek z opisem i zmianą dnia (`src/components/ui/CompanyBubble.tsx`). Opisy najczęściej wybieranych spółek są w `src/about.ts`, reszta dostaje opis z branży. Kurs i zmiana dnia pochodzą z TradingView, z tego samego symbolu co w panelu notowań, a dla części kryptowalut z CoinGecko. Gdy giełda nie pozwala pokazać kursu poza TradingView, dymek mówi o tym zamiast podawać liczbę.
- Wybór przebiega kolejno przez dwa miejsca GPW i dwa zagraniczne. Glob z komponentu Globe Traffic wskazuje lokalizację rynku notowań. To może być inny kraj niż siedziba firmy. Katalog ma ponad 31 tys. spółek z 43 krajów i 590 kryptowalut, a każda pozycja ma ikonkę. Listę zawężają filtry **Kraj** i **Branża** (`src/MarketFilters.tsx`), na GPW sama branża. Liczby przy pozycjach uwzględniają drugi filtr. Około 2 tys. zagranicznych spółek nie ma branży w źródłach, więc widać je tylko bez tego filtra.
- W rankingu jest 300 symulowanych osób w 12 teamach. Streamerzy też grają: pierwszy gracz każdego teamu to jego streamer, a zakładka **Streamerzy** pokazuje tylko ich, razem ze średnim wynikiem ekipy. Wyszukiwanie zachowuje numer pozycji. Rozwiń gracza i wybierz **Porównaj**. Do zestawienia można dodać do 10 osób. Wybierz miesiąc na wykresie albo sprawdź w **Gracze kontra giełda**, ilu graczy na stu pokonało wybrany indeks i kto ile zarobił, osobno dla składów i dzikich kart (`src/components/ui/Crowd.tsx`).
- Kafelek **Znajdź spółkę, indeks lub krypto** przeszukuje cały katalog po nazwie, symbolu, kraju i branży. Wynik spółki i kryptowaluty otwiera jej kurs i zmianę dnia z TradingView, obok jest wykres i symulacja, a spółka, którą ktoś ma w składzie, prowadzi do listy jej właścicieli. Ta sama wyszukiwarka (`src/search.ts`) działa przy układaniu składu, np. „Japonia” daje same japońskie spółki.
- Do porównań jest 38 indeksów z ponad 30 krajów (`src/indices.ts`). Ich przebiegi są symulowane tak samo jak spółki.
- W **Wykresach spółek** w rankingu jest cała baza spółek i indeksów z wyszukiwarką, więc wykresy można obejrzeć przed wyborem. Wykresy spółek z własnego składu są w panelu gracza i streamera (sekcja ze składem). Kliknij pozycję. Domyślna symulacja korzysta z tych samych danych co ranking i paski. Dopiero po wyborze zakładki **TradingView** strona wczytuje [zewnętrzny widżet](https://www.tradingview.com/widget-docs/widgets/charts/advanced-chart/) z oznaczeniem giełdy i spółki. Część giełd, np. Tokio, Londyn i Hongkong, nie pozwala pokazywać notowań na obcych stronach, wtedy jest link do TradingView (`src/tradingview.ts`). Widżet nie aktualizuje punktacji. Dostępność, opóźnienie i poprawność mapowania symboli wymagają sprawdzenia dla każdego rynku.

## CFD na niby

- Strona **Poznaj CFD demo** (adres `#cfd`) tłumaczy zasady. Gra działa pod adresem `#cfd-gra` i wymaga konta. Kod obu jest w `src/cfd/`. Ruch animacji pochodzi z pliku `coffee-spiral-scroll.html` od Daniela, a kawę zastąpiły świece i wykres. W tle pierwszego widoku jedzie wykres ze świec 3D (`src/cfd/train.ts`). Wejście na stronę i do gry po przyjęciu warunków prowadzi koło z przycisku (`src/dip.ts`), a powrót na główną wir (`src/cfd/whirl.ts`). Przy ograniczonym ruchu w systemie animacja stoi, a przejść nie ma. Bez WebGL 2 strona pokazuje sam tekst z pojęciami.
- Runda trwa miesiąc według czasu w Polsce. Każdy zaczyna z 10 000 $, dźwignia sięga ×100, a wygrywa najlepszy wynik. Strata nigdy nie przekracza wkładu. Kto wyzeruje rachunek, odpada do końca rundy. Zasady liczy `src/cfd/ledger.ts`.
- Wszystkie kursy w grze są prawdziwe. Sześć kryptowalut idzie prosto z giełdy Kraken (`src/cfd/kraken.ts`). Akcje, indeksy, surowce i waluty podaje Yahoo Finance przez naszą funkcję `api/market-prices.cjs`, bo źródło nie wpuszcza przeglądarek z innych stron. Nowy Jork i waluty są na żywo, Warszawa i Frankfurt mają 15 minut opóźnienia, a surowce 30 ([tak podaje Yahoo](https://help.yahoo.com/kb/SLN2310.html)). Złoto, srebro i ropa to najbliższe kontrakty terminowe. Pod nazwą instrumentu widać źródło i opóźnienie. Gdy źródło milczy, gra mówi o tym i wstrzymuje handel, a ceny nie zmyśla.
- Rywali jest 300 i są wymyśleni (`src/cfd/rivals.ts`). Grają na tych samych prawdziwych kursach co gracz, a ich ruchy, pozycje i historia są widoczne dla wszystkich.
- Handel trwa wtedy, gdy działa prawdziwa giełda, i jest przesunięty o opóźnienie kursu (`src/cfd/hours.ts`): Warszawa 9:15–17:15, Frankfurt 9:15–17:45, Nowy Jork 9:30–16:00 swojego czasu, surowce i waluty od niedzielnego do piątkowego wieczoru, krypto całą dobę. Bez przesunięcia rano obowiązywałaby jeszcze wczorajsza cena. W nocy, w weekendy i w święta kurs stoi, przy instrumencie świeci księżyc, a pozycji nie da się otworzyć ani zamknąć. Dni wolne wynikają z reguł zgodnych z kalendarzami giełd na 2026 rok. Godziny surowców i walut są uproszczone. Panel **Godziny rynków** pokazuje, co jest otwarte i kiedy ruszy reszta.
- Na komputerze cała gra mieści się w oknie. Kupno i sprzedaż to jedno kliknięcie na wykresie albo w zleceniu obok, a pozycję można zamknąć przy jej cenie wejścia. Nad listą **Twoje pozycje** stoi wynik wszystkich razem. Panel **Wygląd** zmienia rodzaj i kolory wykresu, tło, wielkość interfejsu i to, które panele widać. **Układ strony** ma pięć pozycji: domyślny, pionowy, poziomy, pełny ekran (sam wykres) i fullscreen (cały monitor). Ustawienia zostają w tej przeglądarce (`src/cfd/look.ts`).
- Stop loss i take profit można ustawić przed zakupem i po nim, a ich linie przeciągać po wykresie. **Stop/limit** składa zlecenie prosto z wykresu, razem z SL i TP. Plus przy osi ceny albo prawy przycisk myszy otwiera menu przy tej cenie: zlecenie albo alarm.
- Nad wykresem są wskaźniki, cztery strategie i szablony (`src/cfd/studies.ts`), alarmy cenowe oraz jeden, dwa albo cztery wykresy naraz. Strategia tylko pokazuje sygnały, nie gra za gracza. Po lewej stoją narzędzia do rysowania: linie, Fibonacci, formacja XABCD, prognoza long i short, pędzel, tekst, emoji, linijka, lupa, magnes, kłódka, ukrywanie i kosz (`src/cfd/Tools.tsx`, `src/cfd/shapes.ts`). Przy osi czasu włącza się skalę procentową, logarytmiczną i automatyczną.
- Lista instrumentów ma szukanie, filtry (ulubione, hot, sentyment, popularne i rodzaje instrumentów) oraz zębatkę **Personalizuj Market Watch**, która wybiera kolumny i ich kolejność. Sentyment i popularność liczą się z pozycji wymyślonych rywali.
- Chowany pasek **Menu gry** prowadzi do startu, pozycji, rankingu, alarmów, powiadomień, godzin rynków, zasad, ustawień i konta. Pokazuje też stan połączenia z giełdą i ma wylogowanie.
- Powiadomienia (`src/cfd/Watcher.tsx`) przychodzą na każdej podstronie, także nad otwartym oknem, gdy gracz jest zalogowany. Mówią o zleceniach, alarmach, godzinach rynków, miejscu w rankingu, dużym zysku i o tym, że pozycja straciła już 75% wkładu. Można je wyłączyć w całości albo po jednym rodzaju. Dzwonek w nagłówku (`src/cfd/Bell.tsx`) pokazuje wynik na żywo, a w okienku otwarte pozycje i ostatnie powiadomienia. Przełącznik **Na pulpicie, gdy karta jest schowana** oddaje je systemowi, za zgodą gracza i tylko tam, gdzie przeglądarka to umie. Do gry wraca też przycisk **Wróć do CFD demo** w panelu konta. Demo nie ma serwera, więc przy zamkniętej stronie nic nie zadzwoni, a zlecenia i alarmy z tego czasu rozliczą się dopiero po powrocie.
- Rachunek też jest zapisany w przeglądarce, więc można go tam zmienić. Konkurs o prawdziwe nagrody potrzebuje serwera, który sam trzyma rachunki, kursy i czas zleceń.

## Co działa lokalnie

To frontend demonstracyjny w języku polskim. Bez rejestracji, połączeń z platformami, realnego obrotu, transferów, konkursu i publikowania typów. Profil demo, szkic i zapisany skład są wspólne dla tej przeglądarki w obrębie jednego adresu. Wylogowanie kończy sesję, a konto i skład zostają na urządzeniu. W trybie prywatnym albo po przeniesieniu HTML zapis może być niedostępny.

- Spółki, dziką kartę i team można zmieniać do końca 30 grudnia 2026 czasu polskiego, tylko z panelu (**Zmień skład**). Nick i konto zostają z pierwszego zapisu. Od 31 grudnia żaden przycisk nie prowadzi do edycji i zapisy są zamknięte. Po wylogowaniu strona wygląda jak dla gościa, a zapisany skład wraca po zalogowaniu tym samym kontem. Blokada działa w tej przeglądarce i można ją obejść, czyszcząc jej dane albo zmieniając zegar. Prawdziwy konkurs musi pilnować tego na serwerze.
- Zdjęcia teamów są w `src/Teams.tsx` (mapa `photos`). Brakujące zastępuje sylwetka ze znakiem zapytania. Dodawanie zdjęć opisuje `research/teamy/README.md`.
- Okienko z filmem (`src/Film.tsx`, `film.css`, `film-crash.ts`) odtwarza [film Kanału Giełdowego](https://www.youtube.com/watch?v=yMjtz8bpIdQ) z youtube-nocookie.com. Strona łączy się z YouTube dopiero po kliknięciu, a po zamknięciu ramka znika. Na iPhonie odtwarzanie może wymagać dotknięcia filmu. W pliku HTML otwartym z dysku jest tylko link.
- Głos przy locie loga (`src/voice.ts`, `public/bajka-zabawa-gra.mp3`) pochodzi z nagrania od właściciela projektu, skąd i jak wycięty opisuje `research/glos/README.md`. Przerwanie lotu wycisza głos. Przy ograniczonym ruchu logo jest zwykłym linkiem bez dźwięku.
- Ceny mieszkań, kart i skórek oraz obrazki kart i skórek są zapisane w `public/dzikie.json` i `public/dzikie/` z dnia podanego na liście. Składa je `research/katalog/dzikie.mjs`, źródła opisuje [katalog](public/stocks-provenance.md). Krypto, kruszce i penny stocks mają kurs na żywo z TradingView (`src/WildQuote.tsx`). Gdzie ceny nie ma, strona pisze „brak ceny” albo „Brak danych o kursie”. Te ceny nie wpływają na ranking, który jest symulacją.
- Dzika karta na stronie to bryła 3D w WebGL2 (`src/components/ui/WildAce.tsx` i `wild-ace-gl.ts`). Można nią kręcić myszą, palcem i klawiaturą, a każdy pełny obrót pokazuje inną kategorię albo wybraną pozycję. Każda kategoria ma wygrawerowaną ikonę (`wild-ace-icons.ts`), np. znak Counter-Strike przy skórkach CS2. Przy ograniczonym ruchu stoi, a bez WebGL2 zostaje płaska wersja. Gdy przeglądarka odbierze stronie kartę graficzną, intro i dzika karta same stawiają nową scenę (`src/revive.ts`).
- Dane spółek oraz ograniczenia opisuje [katalog](public/stocks-provenance.md). Kod kraju wskazuje rynek notowania. Blokada powtórzeń symbolu lub nazwy w obrębie rynku nie zastępuje walidacji emitenta po ISIN.
- Gracze, zwroty, klasyfikacja społeczności i wszystkie indeksy to powtarzalna symulacja. Prawdziwe osoby pojawiają się jako proponowane ekipy i gracze z wymyślonymi składami i wynikami. Informacja o symulacji jest pod rankingiem, w Społecznościach i w stopce. Udział poszczególnych twórców i budżet wymagają potwierdzenia przez organizatora.
- Dwa paski notowań są widoczne od Rankingu do stopki (`src/components/ui/market-tape.tsx`). Górny ma 9 spółek z GPW, dolny 9 zagranicznych oraz Bitcoina i Ethereum. Kursy i zmiany podaje widżet TradingView, więc mogą być opóźnione i nie wpływają na symulowany ranking. Pauza zatrzymuje oba paski i pokazuje linki do spółek, tak samo jak brak połączenia z TradingView.
- Każda spółka ma 25% wagi startowej. Oddzielny ranking dzikich kart nie zmienia głównego. Dla każdej ekipy liczymy średnią z dziesięciu najlepszych wyników miesięcznych. S&P 500 jest indeksem głównym. Pozostałe indeksy służą do porównań.
- Przed uruchomieniem konkursu trzeba zintegrować OAuth po stronie serwera, ustalić identyfikatory kont, uprawnienia do zastrzeżonych nazw, regulamin, terminy i listę instrumentów. Potrzebne będą wspólna baza i źródła notowań z zasadami rozliczania walut, zdarzeń korporacyjnych i dzikich kart.

- Nicki streamerów są zastrzeżone (`src/streamers.ts`), także z cyframi zamiast liter i dopiskami typu „TV”. Streamer wchodzi przez link z e-maila i gra we własnym teamie. W demo nic nie jest wysyłane, a adresy w domenie `.test` są zmyślone. W prawdziwym konkursie listę adresów i sprawdzanie linku musi mieć serwer, bo tutaj wszystko da się obejść w przeglądarce.
- Kliknięcie w menu uruchamia przejście ze świec (`src/curtain.ts`). Przy ograniczonym ruchu menu to zwykłe linki.
- Na telefonie ranking zaczyna się od pięciu wierszy, teamy od pięciu, a składy i wskaźnik wyników w porównaniach od samego nagłówka. Resztę rozwija przycisk (`src/Fold.tsx`). Po intrze w nagłówku zostaje **Zbuduj skład**.
- Pierwszy kadr intra (napis i byk) jest wpisany w `index.html`, więc widać go, zanim wczyta się JavaScript. Po zmianie pierwszej sceny w `Hero.tsx` trzeba poprawić także ten fragment. Strona pobiera `public/bull.webp`, a oryginał PNG leży w `research/bull.png`.

## Uruchamianie źródeł

Użyj Node.js 22.12+ albo 24. W katalogu projektu uruchom `npm ci`, potem `npm run dev`. Domyślny adres to [127.0.0.1:5277](http://127.0.0.1:5277). Zależności i wersje są w `package-lock.json`. Moduły panelu streamera, podsumowania, eksportu i CFD pobierają się na żądanie. Wersja offline zawiera wszystkie cztery oraz komplet arkuszy ikon, dlatego jest większa. Gra CFD nie ma w niej kursów, bo potrzebuje internetu.

### Sprawdzanie w PowerShell

```powershell
npx playwright install chromium webkit
npx tsc --noEmit
npm test
npm run build
node scripts/check-portable.mjs
npm run preview
```

W drugim oknie, z tego samego katalogu, uruchom testy na działającym podglądzie.

```powershell
$env:BASE_URL = 'http://127.0.0.1:4277'
npm test
Remove-Item Env:BASE_URL
```

Playwright uruchamia Chrome na komputerze i w widoku telefonu oraz WebKit z profilem iPhone 13. Sam WebKit uruchomisz przez `npm test -- --project=webkit`. Jeśli nie masz Chrome w domyślnej ścieżce Windows, możesz ustawić `CHROME_PATH` albo użyć Chromium z Playwright. Testy ustawiają zegar i tworzą dane w osobnych kontekstach. Test dwóch kart wymaga tego samego adresu, łącznie z portem. `localhost` i `127.0.0.1` mają oddzielne magazyny.

Testy importują `test` i `expect` z `tests/base.ts`, a nie wprost z Playwrighta. WebKit z Playwright 1.66 na Windows potrafi na kilkanaście sekund przestać rysować stronę z WebGL ([zgłoszenie](https://github.com/microsoft/playwright/issues/43989)). Strażnik w tym pliku wznawia rysowanie, tylko w WebKicie i tylko przy zastoju. Poprawka jest w [WebKicie](https://github.com/WebKit/WebKit/pull/80415) od 25 listopada 2026, ale nie w Playwright 1.66. Po aktualizacji do wydania z poprawką strażnika można usunąć.

WebKit 27.2 na tym Windowsie obsługuje WebGL2, popover, Web Locks i jednostki kontenera. Brakuje Web Share, a `ClipboardItem.supports('image/png')` zwraca `false`. WebKit z Playwright pokazywał też lustrzany tył odwracanych kafelków, więc niewidoczna strona jest dodatkowo ukrywana przez `visibility`. Testy wykonują rzeczywiste pobranie PNG, sprawdzają ukrycie niedostępnych przycisków i symulują API udostępniania, anulowania oraz kopiowania. Na fizycznym iPhonie pozostaje potwierdzić systemowe menu, schowek, odsłuch oraz gesty.

### Pomiary 14 grudnia 2026

Wagi dotyczą plików z kompilacji, w kB dziesiętnych. Kompresję policzono poleceniem `gzipSync` z Node.

| Plik | Przed | Po | Przed gzip | Po gzip |
| --- | ---: | ---: | ---: | ---: |
| Główny JS | 491,54 | 497,55 | 180,07 | 182,43 |
| CSS | 148,45 | 159,37 | 35,66 | 38,07 |
| Panel streamera na żądanie | — | 5,97 | — | 2,48 |
| Udostępnianie na żądanie | — | 7,23 | — | 3,61 |
| Twój rok na żądanie | — | 3,20 | — | 1,62 |

Samodzielny HTML urósł z 5,97 do 29,13 MB. Zawiera cały katalog ikon do eksportu dowolnego składu bez internetu. Strona na Vercelu pobiera potrzebne arkusze osobno.

Poniższe wyniki to mediany w milisekundach. Chrome działał w świeżych kontekstach Playwright na tym samym komputerze przy 1366 × 768 px i ograniczonym ruchu. Pomiar przycisku obejmuje opóźnienie sprawdzania widoczności przez Playwright.

| Próba | Pierwsza treść (FCP) | Zdarzenie load | Widoczny przycisk logowania |
| --- | ---: | ---: | ---: |
| Przed zmianami, 5 wejść na vite preview | 348 | 528 | 564 |
| Po zmianach, 5 wejść na vite preview | 420 | 651 | 693 |
| Poprzednia wersja, 10 wejść naprzemiennych | 488 | 733 | 830 |
| Nowa wersja, 10 wejść naprzemiennych | 488 | 731,5 | 851 |

Pierwsze dwie serie dzieliło kilka godzin pracy. Dodatkowe porównanie używało wspólnego lokalnego serwera HTTP bez cache, po dwa uruchomienia w każdej z dziesięciu par, na zmianę zaczynając od starszej i nowszej paczki. To pomiary lokalne. Czas na telefonie i przez sieć komórkową może się różnić.

#### Wolny telefon, przed i po odchudzeniu startu

Mediany z trzech wejść. Chrome 390 × 844 px, łącze 1,6 Mb/s z opóźnieniem 150 ms, procesor spowolniony czterokrotnie. „Przed” to paczka z demo z 14 grudnia.

| Próba | Przed | Po |
| --- | ---: | ---: |
| Pierwszy obraz (FCP), ms | 4048 | 1264 |
| Byk na ekranie (LCP), ms | 11 472 | 4032 |
| Scena WebGL, ms | 11 668 | 4332 |
| Działający przycisk, ms | 3887 | 4005 |
| Pobrane dane, kB | 2148 | 773 |

Byk waży 345 KB zamiast 1728 KB. Średnia różnica koloru to 1,1 na 255, kształt jest identyczny. Strona na telefonie 390 px skróciła się przed startem z 13 351 do 10 143 px, a w trakcie sezonu do 9026 px.

## Publikacja

[Publiczne demo](https://bazarek-2027-demo.vercel.app/) zawiera statyczny interfejs i dwie funkcje: ceny skórek i kursy do gry CFD. Po `npm run build` uruchom `node scripts/stage-vercel.mjs <katalog-wdrożenia>`, aby spakować aktualny `dist` i obie funkcje razem. Wdrożenie prebuilt wymaga powiązania katalogu z istniejącym projektem demo.

## Dane w demo

- Notowania giełdowe wyświetla TradingView. Wyszukiwarka domyślnie pokazuje notowania, a symulację sezonu można otworzyć osobno. Nintendo pokazuje kurs akcji we Frankfurcie w EUR i zachowuje link do Tokio w JPY.
- Kurs wybranej kryptowaluty pobiera CoinGecko, jeśli jest jednoznaczne dopasowanie nazwy i tickera i brakuje pary TradingView. Zmiana CoinGecko dotyczy ostatnich 24 godzin. Mapowanie bazuje na publicznej liście `/api/v3/coins/list`.
- Podgląd skórek pobiera najniższe oferty Skinport dla zapisanych wariantów ze wspólnej pamięci podręcznej. Bez sieci korzysta z datowanego zapisu. Ceny transakcyjne mieszkań są kwartalne. Większość kart ma zapis z dnia wygenerowania katalogu. Sześć konkretnych wydań Magic ma wycenę w EUR od Scryfall po wyborze, a Pikachu Illustrator ma opisany wynik konkretnej aukcji.
- Kursy krypto w grze CFD podaje [publiczny interfejs giełdy Kraken](https://docs-legacy.kraken.com/api/docs/guides/global-intro/). Użycie komercyjne wymaga wcześniejszej zgody giełdy. Pozostałe kursy w tej grze pochodzą z Yahoo Finance. To źródło nieoficjalne: Yahoo nie prowadzi publicznego API, więc adres może przestać działać, a prawa do danych mają giełdy. Prawdziwy konkurs potrzebuje źródła z umową ([docs/serwer.md](docs/serwer.md), punkt 8).
- Kod i dostęp do katalogu nie rozstrzygają prawa do użycia ilustracji. Przed konkursem sprawdź zgody na reprodukcję ilustracji TCG i skórek oraz warunki każdego źródła cen. [Pokémon Support](https://support.pokemon.com/hc/en-us/articles/360000634094-Can-I-use-Pok%C3%A9mon-images-or-materials) · [Skinport API](https://docs.skinport.com/items)

## Projekt i materiały

Kierunek wzięty z przekazanych przykładów Driftlab, Web3 Bento, Matrix Code Rain, Globe Traffic, Leaderboard Card, Coffee Spiral (strona CFD) i Glass Notification (powiadomienia). Zmienione treści, przebieg prezentacji, układ mobilny i warstwa danych. Niebo z materiału Driftlab. [Byk i prompt](BULL.md). Przed startem właściwego konkursu należy potwierdzić prawa do wykorzystania dostarczonych materiałów, danych, logotypów spółek, wizerunków streamerów i głosu z nagrania. Lokalny komplet licencji bibliotek i krojów w public/licenses.txt, licencja FinanceDatabase w public/stock-world-license.txt.

W [oryginalnym serwisie](https://bazarekfinansowy.pl/) dostępne są wcześniejsze edycje, porównania, zastrzeżenia i historia zmian. Ten projekt pozostaje oddzielny od tamtej aplikacji.
