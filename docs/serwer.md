# Serwer na prawdziwy konkurs: plan

> **Nieaktualne od 26 grudnia 2026.** Sezon 2027 na tej stronie się nie odbędzie, więc serwer dla Bazarka nie powstanie. Plan zostaje, bo punkt 8 (notowania gry CFD) może się przydać przy rozwoju gry.

Stan na 14 grudnia 2026, notowania gry CFD w punkcie 8 na 25 grudnia. To plan, nic z niego jeszcze nie działa. Limity i regulaminy sprawdzone tego samego dnia, linki są przy każdej informacji. Dni pracy to szacunek.

## W skrócie

**Czy zdążymy na 31 grudnia?** Tak, ale tylko ze zbieraniem składów, i tylko jeśli decyzje z tabeli niżej zapadną do środy 16 grudnia. Potrzeba około 7 dni pracy. Notowania, wyniki i ranking z prawdziwych danych powstaną w styczniu, pierwszy wynik jest potrzebny dopiero pod koniec stycznia.

**Co polecam.** Stronę, serwer i bazę trzymamy w jednym miejscu, na darmowym planie Cloudflare. Na start logowanie przez Discord, Twitch i Kick. Nick z YouTube bierzemy przez Discord, bo osobne logowanie Google wymaga weryfikacji, która może nie skończyć się na czas. Linki dla 12 streamerów tworzy serwer, a Ty wysyłasz je ze swojej poczty.

**Ile to kosztuje?** 0 zł do około 25 000 graczy (szacunek w punkcie 10). Powyżej tej liczby w ostatnim dniu zapisów skończyłby się dzienny limit. Awaryjnie jest plan za 5 dolarów miesięcznie, włączany tylko na Twoje słowo.

**Największe ryzyko to notowania, a nie serwer.** Nie znalazłem darmowego źródła, które na pewno pozwala publicznie pokazywać kursy z 43 krajów z naszego katalogu. GPW daje dane opóźnione za darmo, ale po podpisaniu umowy. Trzeba do nich napisać w tym tygodniu. Drugie ryzyko to regulamin: bez niego nie otwieramy zapisów.

### Decyzje na ten tydzień

| Decyzja | Polecam | Dlaczego teraz |
| --- | --- | --- |
| Kto jest organizatorem (Ty, firma, kanał) | Ustalić jedną osobę lub firmę | Trafia do regulaminu, umowy z GPW i aplikacji logowania |
| Kto sprawdzi regulamin i politykę prywatności | Prawnik, do 23 grudnia | Gracz musi je zaakceptować przed zatwierdzeniem |
| Od ilu lat można grać | 18 lat w tej edycji | Przy młodszych dochodzą zgody rodziców |
| YouTube | Przez konto Discord z podpiętym YouTube | Google sprawdza aplikację do 10 dni, a wniosku jeszcze nie ma |
| Adres strony | Wybrać raz, przed zakładaniem aplikacji | Adres wpisuje się na każdej platformie |
| Dzika karta | Do rankingu tylko krypto, złoto i spółki | Skórek, kart i mieszkań nie umiemy uczciwie wycenić co miesiąc |
| Kiedy pokazujemy składy | Dopiero po północy 1 stycznia | Nikt nie skopiuje streamera ani lidera |

**Plan awaryjny.** 27 grudnia sprawdzamy, czy działa logowanie, zapis i regulamin. Jeśli czegoś brakuje, przed 31 grudnia ogłaszasz zapisy do 31 stycznia i sezon od lutego. To lepsze niż zbieranie składów bez regulaminu.

---

## 1. Co musi działać 31 grudnia, a co później

**Na start zapisów (około 7 dni):**

| Dzień | Praca | Dni |
| --- | --- | --- |
| wt 15.12 | Serwer, baza, zegar terminu, testy blokad | 1 |
| śr 16.12 | Logowanie Discord (także YouTube), sesja, usuwanie konta | 1 |
| czw 17.12 | Logowanie Twitch i Kick | 1 |
| pt 18.12 | Zatwierdzanie składu, sprawdzanie z katalogiem, nicki | 1 |
| pn 21.12 | Podpięcie strony, komunikaty o błędach, regulamin i prywatność | 1 |
| wt 22.12 | Linki streamerów, kopie bazy, próba obciążenia | 1 |
| śr 23.12 | Próba z 3–5 osobami na osobnym adresie, poprawki | 1 |
| nd 27.12 | Decyzja: otwieramy albo plan awaryjny | – |
| pn 28.12 | Otwarcie zapisów | – |
| czw 31.12, 23:59:59 | Koniec zapisów | – |

Zapas to tylko 24–27 grudnia, czyli święta. Jeśli platforma odrzuci aplikację albo regulamin się opóźni, trzeba wejść w plan awaryjny.

**Styczeń i później:** źródło notowań i pierwszy ranking (4–6 dni, potrzebne do 31 stycznia), panel gracza i streamera z prawdziwych danych (3–4 dni), publiczna lista składów do sprawdzenia (pół dnia, 1–2 stycznia). Do tego czasu panel po zatwierdzeniu pokazuje sam skład i napis „Pierwszy wynik pod koniec stycznia”, bez symulacji.

## 2. Konta

| Platforma | O co prosimy gracza | Co dostajemy | Weryfikacja aplikacji |
| --- | --- | --- | --- |
| Discord | [`identify`](https://docs.discord.com/developers/topics/oauth2), bez e-maila | stałe ID, nick, [datę założenia konta zapisaną w ID](https://docs.discord.com/developers/reference) | dokumentacja nie wspomina o zgodzie dla tego zakresu |
| YouTube przez Discord | dodatkowo [`connections`](https://docs.discord.com/developers/resources/user) | ID i nazwę podpiętego kanału oraz informację, czy jest potwierdzony | jak wyżej |
| Twitch | [logowanie bez dodatkowych zakresów](https://dev.twitch.tv/docs/authentication/getting-tokens-oidc/) | stałe ID, nick, [datę założenia konta](https://dev.twitch.tv/docs/api/reference/#get-users) | dokumentacja nie wspomina |
| Kick | [`user:read`](https://docs.kick.com/getting-started/scopes) | [stałe ID, nick, e-mail i zdjęcie](https://docs.kick.com/apis/users), bez daty założenia | dokumentacja nie wspomina |
| YouTube przez Google | `youtube.readonly` | ID, nazwę i [datę założenia kanału](https://developers.google.com/youtube/v3/docs/channels) | [do 10 dni, własna domena, polityka prywatności, film pokazowy](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification) |

Kick zwraca e-mail, nawet gdy go nie potrzebujemy. Serwer go nie zapisuje.

**Dlaczego nie Google na start.** Aplikacja bez weryfikacji pokazuje ostrzeżenie i ma limit [100 nowych użytkowników łącznie](https://support.google.com/cloud/answer/7454865). Do tego dane z YouTube trzeba [co 30 dni odświeżać albo kasować](https://developers.google.com/youtube/terms/developer-policies), więc przy całorocznym rankingu musielibyśmy trzymać klucze dostępu graczy. Discord załatwia to raz, przy zakładaniu konta. Cena: gracz z YouTube musi mieć Discorda z podpiętym kanałem.

**Jak przebiega logowanie.** Standardowe OAuth z kodem, `state` i PKCE tam, gdzie platforma je obsługuje ([Kick wymaga](https://docs.kick.com/getting-started/generating-tokens-oauth2-flow), Discord zaleca). Dane na czas logowania leżą w podpisanym ciasteczku ważnym 10 minut. Klucz dostępu z platformy służy do jednego odczytu nicka i nie jest zapisywany. Na Discordzie bierzemy `username`, bo jest unikalny, a nie wyświetlaną nazwę, którą każdy ustawia dowolnie.

**Streamerzy.** Serwer tworzy 12 losowych linków, po jednym na team. W bazie leży tylko skrót tokenu i nazwa teamu, a adresy e-mail zostają w Twojej poczcie i w ogóle nie trafiają na serwer. Link działa raz i przez 7 dni. Token jest po znaku `#`, więc nie trafia do dzienników serwera. Zużywa się dopiero po kliknięciu „Wejdź”, żeby nie zużył go skaner poczty. Nowy link unieważnia poprzedni.

Wysyłka z serwera nie jest potrzebna. Gdyby kiedyś była: [Cloudflare na darmowym planie wysyła tylko na potwierdzone adresy z konta](https://developers.cloudflare.com/email-service/platform/pricing/), a [Resend daje 100 wiadomości dziennie i 3 000 miesięcznie](https://resend.com/docs/knowledge-base/account-quotas-and-limits).

## 3. „Tylko raz”

Serwer pilnuje, żeby jedno konto na platformie miało jeden skład. Nie da się za darmo zagwarantować, że jedna osoba nie wejdzie czterema kontami. Da się to utrudnić i wyłapać przed wskazaniem zwycięzcy.

| Zabezpieczenie | Co daje | Koszt dla uczciwego gracza | Decyzja |
| --- | --- | --- | --- |
| Jedno konto na ID z platformy | blokuje drugi skład z tego samego konta | żaden | tak |
| Punkt w regulaminie: jedna osoba, jedno konto | podstawa do wykluczenia | jedno zaznaczenie | tak |
| Oznaczenie kont założonych po ogłoszeniu konkursu | pokazuje konta zakładane pod grę | żaden, bo nie blokuje | tak, Discord i Twitch |
| Ręczne sprawdzenie czołówki przed ogłoszeniem wyniku | wyłapuje to, co ma znaczenie dla nagród | żaden | tak |
| [Turnstile](https://developers.cloudflare.com/turnstile/plans/), test na boty | zatrzymuje automaty, nie ludzi | zwykle niewidoczny | w rezerwie |
| Tylko Discord | najprostsze pilnowanie | odcina część widzów | nie |
| Blokada po adresie IP | słabe | karze rodziny, akademiki i sieci komórkowe | nie |
| SMS lub dokument | mocne | duży, płatne, wrażliwe dane | nie |

## 4. Model danych

Baza to D1, czyli SQLite u Cloudflare. Poniższy schemat sprawdziłem lokalnie na SQLite 3.50.4: z 20 równoczesnych zapisów tego samego konta przeszedł dokładnie jeden, a edycja, podmiana i zapis po terminie zostały zablokowane. Na D1 trzeba te testy powtórzyć pierwszego dnia.

```sql
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value INTEGER NOT NULL
) WITHOUT ROWID;
-- closes_at to 2027-01-01 00:00 czasu polskiego. Póki opens_at ma tę samą wartość, zapisy są zamknięte.
INSERT INTO settings VALUES ('opens_at', 1798758000), ('closes_at', 1798758000);

CREATE TABLE accounts (
  id            INTEGER PRIMARY KEY,
  provider      TEXT NOT NULL CHECK (provider IN ('discord','twitch','kick','youtube','streamer')),
  subject       TEXT NOT NULL,          -- stałe ID z platformy, nie nick
  nick          TEXT NOT NULL,          -- nick z chwili założenia konta
  team_owner    TEXT,                   -- tylko u streamera: nazwa jego teamu
  platform_born INTEGER,                -- kiedy powstało konto na platformie, jeśli wiadomo
  rules_version TEXT NOT NULL,
  created_at    INTEGER NOT NULL DEFAULT (unixepoch()),
  deleted_at    INTEGER,
  UNIQUE (provider, subject)
);

CREATE TABLE entries (
  account_id   INTEGER PRIMARY KEY REFERENCES accounts(id),
  pl1 TEXT, pl2 TEXT, world1 TEXT, world2 TEXT,   -- 'PL:CDR' albo NULL, czyli puste pole
  wild_kind    TEXT, wild_id TEXT, wild_name TEXT,
  team         TEXT NOT NULL,
  confirmed_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (pl1 IS NULL OR pl2 IS NULL OR pl1 <> pl2),
  CHECK (world1 IS NULL OR world2 IS NULL OR world1 <> world2)
);

CREATE TABLE reasons (                  -- wolny tekst osobno, żeby dało się go usunąć
  account_id INTEGER PRIMARY KEY REFERENCES accounts(id),
  text       TEXT NOT NULL CHECK (length(text) <= 360)
);

CREATE TABLE instruments (              -- katalog z public/stocks.json
  id   TEXT PRIMARY KEY,                -- 'PL:CDR'
  side TEXT NOT NULL CHECK (side IN ('pl','world','crypto'))
) WITHOUT ROWID;

CREATE TABLE streamer_links (
  token_hash BLOB PRIMARY KEY,          -- SHA-256 tokenu, sam token zna tylko streamer
  team       TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at    INTEGER
) WITHOUT ROWID;

CREATE TRIGGER entries_window BEFORE INSERT ON entries
WHEN unixepoch() <  (SELECT value FROM settings WHERE key = 'opens_at')
  OR unixepoch() >= (SELECT value FROM settings WHERE key = 'closes_at')
BEGIN SELECT RAISE(ABORT, 'closed'); END;

CREATE TRIGGER entries_frozen BEFORE UPDATE ON entries
BEGIN SELECT RAISE(ABORT, 'frozen'); END;

CREATE TRIGGER entries_kept BEFORE DELETE ON entries
WHEN unixepoch() >= (SELECT value FROM settings WHERE key = 'closes_at')
BEGIN SELECT RAISE(ABORT, 'frozen'); END;

CREATE TRIGGER entries_once BEFORE INSERT ON entries
WHEN EXISTS (SELECT 1 FROM entries WHERE account_id = NEW.account_id)
BEGIN SELECT RAISE(IGNORE); END;       -- bez tego REPLACE INTO podmienia skład
```

Serwer uruchamia bazę z włączonym pilnowaniem kluczy obcych. `REPLACE INTO` omija blokadę edycji, dlatego jest osobny wyzwalacz `entries_once`.

Katalog (31 602 spółki i 590 kryptowalut) musi leżeć w tabeli. Samo wczytanie pliku `stocks.json` zajęło na tym komputerze 5–8 ms, a serwer ma [10 ms procesora na zapytanie](https://developers.cloudflare.com/workers/platform/limits/).

**Usunięcie konta.** Przed terminem: znika skład, uzasadnienie i nick, zostaje samo ID platformy, żeby nie dało się wrócić z drugim składem. Po terminie: znika uzasadnienie, nick zmienia się na „Gracz usunięty”, ID platformy jest zastępowane, a skład zostaje bez związku z osobą, żeby ranking się nie przesunął.

## 5. Zapytania do serwera

| Zapytanie | Co robi | Odmowy |
| --- | --- | --- |
| `GET /api/config` | czas serwera, otwarcie, termin, wersja regulaminu, lista platform | – |
| `GET /api/auth/:platforma/start` | przekierowuje do platformy | 404 nieznana platforma |
| `GET /api/auth/:platforma/callback` | zakłada konto albo loguje do istniejącego; po terminie tylko loguje | 400 zły `state`, 403 zapisy zamknięte |
| `POST /api/auth/streamer` | wymienia token z linku na konto streamera | 410 zużyty lub przeterminowany |
| `GET /api/me` | konto i skład zalogowanej osoby | 401 |
| `POST /api/entry` | zatwierdza skład, przebieg niżej | 401, 403 `closed`, 409 `rules_changed`, 422 błędny skład |
| `DELETE /api/me` | usuwa konto | 401 |
| `POST /api/logout` | kasuje sesję | – |

Nie ma panelu administratora w sieci. Linki streamerów, oznaczenia kont i eksport robi się poleceniem z Twojego komputera. Jednego miejsca do włamania mniej.

Sesja to podpisane ciasteczko (`HttpOnly`, `Secure`, `SameSite=Lax`, 30 dni), bez zapisu w bazie. Każde `POST` i `DELETE` sprawdza nagłówek `Origin`. Strona pyta o `/api/me` tylko wtedy, gdy zwykłe ciasteczko mówi, że ktoś się logował, więc goście nie zużywają limitu.

## 6. Zatwierdzenie składu

1. Przeglądarka wysyła cztery miejsca (ID albo puste), dziką kartę, team, uzasadnienie i wersję regulaminu.
2. Serwer rozpoznaje konto po sesji. Nick i platformę bierze z bazy, nigdy z przesłanych danych.
3. Jeśli skład tego konta już istnieje, odsyła zapisany i kończy. Tak samo po terminie.
4. Sprawdza skład: dwa miejsca z GPW, dwa ze świata, bez powtórek, każde ID z katalogu, team z listy, uzasadnienie do 360 znaków. Streamer może grać tylko w swoim teamie.
5. Zapisuje w jednej [transakcji](https://developers.cloudflare.com/d1/worker-api/d1-database/) skład i uzasadnienie (także puste):

   ```sql
   INSERT INTO entries (account_id, pl1, pl2, world1, world2, wild_kind, wild_id, wild_name, team)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
   ON CONFLICT (account_id) DO NOTHING
   RETURNING confirmed_at;
   INSERT INTO reasons (account_id, text) VALUES (?, ?) ON CONFLICT (account_id) DO NOTHING;
   ```

6. Odczytuje skład z bazy i odsyła go razem z godziną i krótkim kodem potwierdzenia. Dopiero wtedy strona pokazuje „Zatwierdzone”.

| Sytuacja | Co się dzieje |
| --- | --- |
| Dwie karty naraz | Wygrywa pierwszy zapis. Druga karta dostaje zapisany skład i komunikat, że ten obowiązuje |
| Odpowiedź zginęła po drodze | Ponowne kliknięcie zwraca ten sam skład |
| Kliknięcie o 23:59:59, zapis po północy | Odmowa. Liczy się zegar bazy w chwili zapisu i tak trzeba napisać w regulaminie |
| Przestawiony zegar w telefonie | Bez wpływu. Odliczanie bierze czas z `/api/config` |
| Serwer nie odpowiada | Strona mówi, że skład nie jest zapisany, i zachowuje szkic |

W kodzie strony `lockEntry` i `register` (dziś zapis w przeglądarce) zamieniają się na te zapytania. Szkic składu nadal leży w przeglądarce.

**Dowód, że nikt nic nie zmienił.** Po północy publikujemy plik ze wszystkimi składami (nick, wybory, godzina) i jego skrót SHA-256 na Twoim kanale. Każdy może później sprawdzić, że lista jest ta sama.

## 7. Zastrzeżone nicki

Funkcja `reserved()` z `src/streamers.ts` nie korzysta z przeglądarki, więc trafia do wspólnego pliku używanego przez stronę i serwer, razem z testami. Decyduje serwer, przy zakładaniu konta. Sztuczne adresy `@streamer.test` zostają tylko w trybie pokazowym (`npm run pokaz`).

Ktoś może uczciwie nazywać się podobnie do streamera. Nie blokujemy mu gry: dostaje nick „Gracz” z numerem i wyjaśnienie. Serwer usuwa też z nicków niewidoczne znaki, a obraźliwy nick organizator może ukryć. Takie same nicki z różnych platform są dozwolone, obok stoi ikona platformy.

## 8. Notowania

| Źródło | Co wiadomo | Czy wystarczy |
| --- | --- | --- |
| GPW, akcje | [Dane opóźnione o 15 minut są bezpłatne, jeśli dostęp do strony jest bezpłatny. Dalsze pokazywanie, także danych z gpw.pl, wymaga umowy](https://www.gpw.pl/pub/GPW/files/PDF/dane_rynkowe/Polityka_dotyczaca_Danych_Rynkowych_GPW_.pdf) (pkt 6). [W umowie podaje się adres strony i oświadcza brak opłat. GPW może uznać stronę za „publikację w mediach”, wtedy potrzebna jest jeszcze osobna pisemna zgoda](https://www.gpw.pl/pub/GPW/files/PDF/dane_rynkowe/Umowa_Licencyjna_Dane_Rynkowe_zalaczniki_1.10.2026.pdf). Bez oświadczenia opłata za akcje to [10 100 zł rocznie](https://www.gpw.pl/pub/GPW/files/PDF/cennik/Umowa_Licencyjna_Dane_Rynkowe_Cennik_1.01.2027.pdf) | Tak, po podpisaniu |
| Nasdaq | [Dane z końca dnia nie wymagają wcześniejszej zgody](https://www.nasdaqtrader.com/content/AdministrationSupport/Policy/USEquitiesandOptionsDataPolicies.pdf) (wersja 2.6). Dotyczy giełdy, nie dostawcy, od którego weźmiemy plik | Częściowo |
| NYSE | [Kto udostępnia dane dalej, nawet opóźnione, podpisuje umowę](https://ctaplan.com/publicdocs/ctaplan/Policy_Delayed_Market_Data.pdf) (dokument z 2016 r.) | Nie bez umowy |
| EODHD | Darmowo [20 zapytań dziennie](https://eodhd.com/pricing), a [użytkownik prywatny nie może pokazywać danych innym](https://eodhd.com/financial-apis/terms-conditions) | Nie |
| Twelve Data | [Plan darmowy bez prawa pokazywania na zewnątrz](https://twelvedata.com/pricing) | Nie |
| Alpha Vantage | [Tylko użytek osobisty i prywatny](https://www.alphavantage.co/terms_of_service/) | Nie |
| TradingView | [Tylko wyświetlanie. Zakaz pobierania danych, obróbki i użytku komercyjnego bez umowy](https://www.tradingview.com/policies/) | Wykres tak, liczenie wyników nie |
| Krypto, CoinGecko | [10 000 zapytań miesięcznie, wymagany podpis](https://www.coingecko.com/en/api/pricing). [Zapisywanie danych jest odradzane, a zapisane trzeba odświeżać co najmniej raz na 24 godziny](https://www.coingecko.com/en/api_terms) | Prawie. Trzeba zapytać o zapis kursu startowego |
| Krypto na żywo, Kraken | [Kursy i świece bez klucza, użycie komercyjne po wcześniejszej zgodzie](https://docs-legacy.kraken.com/api/docs/guides/global-intro/). Korzysta z nich gra CFD | Po zgodzie giełdy |
| Akcje, indeksy, surowce i waluty, Yahoo Finance | [USA i waluty na żywo, GPW i Xetra po 15 minutach, surowce po 30](https://help.yahoo.com/kb/SLN2310.html). Korzysta z nich gra CFD. Nie ma oficjalnego API ani umowy, a plik `robots.txt` tego adresu nie życzy sobie automatów | Tylko do zabawy, nie w konkursie z nagrodami |
| Waluty i złoto, NBP | [Darmowe API z kursami i ceną złota](https://api.nbp.pl/) | Tak dla złota. Srebra i platyny nie ma |

Serwisy Stooq i Yahoo odpadają w konkursie: regulaminu Stooq nie znalazłem, a Yahoo nie ma oficjalnego API.

Gra CFD trzyma na razie rachunek w przeglądarce, więc gracz może go zmienić. W prawdziwym konkursie rachunki, ceny wejścia, czas zleceń, margin call i listę ruchów musi prowadzić serwer, a przeglądarka tylko je pokazuje.

**Opóźnione kursy można wykorzystać.** Kto ma gdzie indziej kurs na żywo, przez 15 minut wie, co za chwilę zrobi cena w grze. Dla zabawy to nie szkodzi, ale przy nagrodach już tak. Serwer powinien więc wykonywać zlecenie po pierwszym kursie, który powstał na giełdzie po kliknięciu, czyli na GPW kwadrans później. Prostsze wyjście to zostawić w konkursie tylko rynki z kursem na żywo.

**Ile to zapytań.** Otwarta gra pyta naszą funkcję co 10 sekund, czyli 360 razy na godzinę. Poza grą pyta co 30 sekund, gdy gracz ma coś na tych rynkach, a bez tego co 5 minut. Odpowiedź jest wspólna dla wszystkich przez 8 sekund, więc liczba graczy nie zwiększa ruchu do Yahoo. Darmowy Vercel daje [milion zapytań i milion uruchomień funkcji miesięcznie](https://vercel.com/docs/plans/hobby), czyli najwyżej około 2700 godzin gry wszystkich graczy razem. Po przekroczeniu [wstrzymuje stronę](https://vercel.com/docs/limits/fair-use-guidelines), a nie nalicza opłat. Ten plan jest [tylko do użytku osobistego albo niekomercyjnego](https://vercel.com/legal/terms), więc konkurs i tak potrzebuje innego miejsca.

Zlecenia stop i limit, stop loss, take profit i alarmy cenowe gra sprawdza dziś tylko na otwartej stronie, a po powrocie gracza rozlicza zaległy czas ze świec. Serwer musi sprawdzać je przy każdym nowym kursie, także gdy gracza nie ma. Powiadomienie poza stroną (e-mail albo przeglądarka) wymaga osobnej zgody gracza. Godziny handlu i dni wolne serwer powinien brać z kalendarza giełdy, a nie z reguł w `src/cfd/hours.ts`, bo giełda może dopisać wolny dzień albo skrócić sesję. Rysunki, szablony, ulubione i układ strony mogą zostać w przeglądarce, ale wtedy gracz nie zobaczy ich na drugim urządzeniu.

**Co z tego wynika.** Rynku zagranicznego nie mamy dziś zabezpieczonego. Proponuję:

1. Teraz napisać do GPW (`dystrybucja.informacji@gpw.pl`) o umowę na dane opóźnione dla bezpłatnej strony oraz zapytać, czy wynik procentowy liczy się jak dane i czy porównanie z WIG20 wymaga osobnej umowy.
2. Napisać do dwóch dostawców danych zagranicznych z prośbą o zgodę na bezpłatny, edukacyjny konkurs.
3. Publicznie pokazywać wynik całego składu, a nie tabelę kursów. Procent pojedynczej spółki pozwala odtworzyć kurs, więc samo przeliczenie na procenty nie załatwia sprawy licencji.
4. Wpisać do regulaminu zasady liczenia przed startem, a źródło podać przed pierwszym rankingiem.

Jeśli do 20 stycznia nie będzie zgody na rynki zagraniczne, rankingu z nimi nie publikujemy i decydujesz, co dalej. Ręczne wpisywanie ma sens najwyżej przy kilkudziesięciu różnych spółkach.

**Zasady liczenia do regulaminu:**

- Start: kurs zamknięcia z ostatniej sesji 2026 roku na rodzimej giełdzie. Krypto: kurs z końca 31 grudnia. To zgodne z tym, co dziś mówi strona.
- Koniec miesiąca: zamknięcie ostatniej sesji miesiąca na danej giełdzie.
- Waluta: procent liczony w walucie notowania, bez przeliczania na złote. Inaczej wynik zależałby też od kursu dolara.
- Split i scalenie akcji: korygujemy, żeby wynik się nie zmienił.
- Dywidendy: nie doliczamy, tak samo w składach i w porównaniu z indeksem.
- Zawieszenie, wycofanie z giełdy, przejęcie: do końca roku liczy się ostatni kurs.

**Dzika karta.** Mieszkania: dane NBP są kwartalne i wychodzą z opóźnieniem ([raport za III kwartał 2025 ukazał się w grudniu 2025](https://nbp.pl/wp-content/uploads/2025/12/Informacja-o-cenach-mieszkan-w-III-2025.pdf)), więc wynik za cały 2027 rok byłby około marca 2028. Skórki CS2: [umowa Steam dopuszcza tylko użytek osobisty i niekomercyjny oraz zakazuje botów i skryptów](https://store.steampowered.com/subscriber_agreement/). Karty kolekcjonerskie: nie znalazłem źródła z prawem publikacji, a gracz wpisuje je dowolnym tekstem. Polecam zostawić te trzy kategorie jako wybór „dla zabawy”, bez miejsca w rankingu, i napisać to na stronie przed otwarciem zapisów.

**Jak liczymy.** Raz w miesiącu skrypt na Twoim komputerze pobiera składy i kursy, liczy ranking i tworzy gotowe pliki, które wgrywamy ze stroną. Odwiedzający ranking nie obciążają wtedy bazy. Wyniki graczy dzielimy na 256 plików, bo osobny plik dla każdego przekroczyłby [limit 20 000 plików](https://developers.cloudflare.com/workers/platform/limits/) (strona ma ich już 1 962).

## 9. Prawo i dane osobowe

To nie jest porada prawna.

**Co zbieramy:**

| Dane | Po co | Jak długo | Widoczne publicznie |
| --- | --- | --- | --- |
| Platforma, ID, nick | jedno konto, ranking | do rozliczenia sezonu, najpóźniej 31.01.2028 | nick i platforma |
| Skład, team, godzina | gra | jak wyżej | tak, po terminie |
| Uzasadnienie wyboru | opis składu | jak wyżej, do usunięcia w każdej chwili | do decyzji |
| Data założenia konta na platformie | wykrywanie kont pod konkurs | do 31.01.2027 | nie |
| Konto bez zatwierdzonego składu | – | do 31.01.2027 | nie |

Nie zbieramy e-maili graczy, zdjęć z platform, numerów telefonu ani adresów IP. Bazę zakładamy z [przechowywaniem w UE](https://developers.cloudflare.com/d1/configuration/data-location/), tego ustawienia nie da się zmienić później.

**Co wynika ze źródeł:**

- Jeśli podstawą jest zgoda, dziecko może ją wyrazić samo od 16 lat ([RODO, art. 8](https://gdpr-text.com/pl/read/article-8/)). Nie znalazłem polskiego przepisu, który obniża ten wiek.
- Serwis musi mieć regulamin dostępny przed założeniem konta: zakres usługi, wymagania techniczne, zakaz treści bezprawnych, zawieranie i rozwiązywanie umowy, reklamacje ([ustawa o usługach elektronicznych, art. 8](https://eli.gov.pl/api/acts/DU/2024/1513/text/T/D20241513L.pdf)).
- Obietnica nagrody za najlepszy wynik jest bezskuteczna, jeśli nie podano terminu ubiegania się o nią ([Kodeks cywilny, art. 921](https://eli.gov.pl/api/acts/DU/2026/795/text/T/D20260795L.pdf)).
- Zakłady wzajemne to takie, w których uczestnicy wpłacają stawki, a gry losowe zależą od przypadku. Wątpliwości rozstrzyga decyzją minister finansów ([ustawa hazardowa, art. 2](https://eli.gov.pl/api/acts/DU/2025/595/text/U/D20250595Lj.pdf)). Udział w Bazarku jest darmowy.

**Pytania do prawnika i księgowego:**

1. Czy bezpłatny konkurs na najlepszy skład, z nagrodą, na pewno nie jest grą losową?
2. Czy 18 lat w regulaminie i oświadczenie wystarczą, czy potrzeba czegoś więcej?
3. Kto i komu przekazuje 1 000 zł miesięcznie i jak to rozliczyć? Jak opodatkować paczkę edukacyjną i nagrodę w grudniu?
4. Czy publiczne składy streamerów z uzasadnieniem mogą być uznane za rekomendacje inwestycyjne?
5. Jaka jest podstawa przetwarzania danych: umowa czy zgoda? Czy okresy z tabeli są właściwe?
6. Czy po usunięciu konta skład bez nicka może zostać w rankingu?
7. Czy można publikować własne wyniki procentowe bez licencji na kursy?

## 10. Koszty i limity

Założenia: 40% graczy zapisuje się ostatniego dnia, każdy wysyła wtedy 10 zapytań i powoduje 6 zapisów w bazie. W miesiącu każdy odwiedza stronę 5 razy, co daje razem około 15 zapytań do serwera. Pełne przewinięcie dzisiejszego demo to 35 plików i 2,8 MB (zmierzone 14 grudnia).

| | Cloudflare Workers i D1 | Vercel Hobby i Neon | Strona na Cloudflare, reszta w Supabase |
| --- | --- | --- | --- |
| Najważniejsze limity | [100 000 zapytań dziennie](https://developers.cloudflare.com/workers/platform/limits/), [100 000 zapisów dziennie](https://developers.cloudflare.com/d1/platform/pricing/), [pliki strony bez limitu](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) | [1 mln żądań i 100 GB miesięcznie](https://vercel.com/docs/plans/hobby), [100 godzin CU](https://neon.com/docs/introduction/plans) | [500 000 wywołań miesięcznie, 500 MB bazy](https://supabase.com/pricing) |
| 300 graczy | 1 200 zapytań w ostatni dzień, 1% limitu | 5% żądań, 4 GB | 1% wywołań |
| 3 000 graczy | 12 000 zapytań, 12% | 53% żądań, 42 GB | 9% wywołań |
| 30 000 graczy | **120 000 zapytań, za dużo o 20%**. Zapisy 72 000, mieszczą się | **5,25 mln żądań i 420 GB, za dużo** | 90% wywołań |
| Gdzie kończy się darmowy plan | około 25 000 graczy, czyli 10 000 zapisujących się jednego dnia | około 5 700 graczy | około 33 000 graczy |
| Co się dzieje po przekroczeniu | błędy do północy UTC, czyli do 1:00 w Polsce | strona wstrzymana, zwykle do 30 dni | [powiadomienie, okres przejściowy, potem ograniczenia](https://supabase.com/docs/guides/platform/billing-faq) |
| Haczyki | jedna baza obsługuje zapytania po kolei | [tylko użytek osobisty lub niekomercyjny](https://vercel.com/legal/terms). Baza działa najwyżej 400 godzin miesięcznie | baza usypia po tygodniu bez ruchu, brak automatycznych kopii, [Kicka nie ma na liście logowań](https://supabase.com/docs/guides/auth/social-login) |
| Wyjście awaryjne | [5 USD miesięcznie, 10 mln zapytań](https://developers.cloudflare.com/workers/platform/pricing/) | 20 USD miesięcznie za osobę | od 25 USD miesięcznie |

**Wybór: Cloudflare.** Ma największy zapas tam, gdzie będzie tłok, i jedno konto do pilnowania. W [regulaminie](https://www.cloudflare.com/terms/) nie znalazłem zakazu użytku komercyjnego na darmowym planie. Cloudflare może jednak wstrzymać darmową usługę w każdej chwili i za nią nie odpowiada.

Vercel może zostać dla demo. Prawdziwy konkurs z nagrodami i zarabiającymi streamerami może nie być „niekomercyjny”.

**Kopie.** D1 pozwala [cofnąć bazę o 7 dni](https://developers.cloudflare.com/d1/platform/limits/). Do tego w czasie zapisów codzienny [eksport](https://developers.cloudflare.com/d1/best-practices/import-export-data/) na Twój komputer i jeden zaraz po terminie.

## 11. Co robisz Ty

Tego nie zrobi agent, bo wymaga Twojego konta, zgody albo podpisu. Kluczy nie wklejaj na czacie, wpisujesz je sam poleceniem, które dostaniesz.

Do środy 16 grudnia:

1. Decyzje z tabeli na początku.
2. Wiadomość do GPW i do prawnika. Treść mogę przygotować.
3. Konto Cloudflare z weryfikacją dwuetapową, plan darmowy, bez karty.
4. Aplikacje na [Discordzie](https://discord.com/developers/applications), [Twitchu](https://dev.twitch.tv/console/apps) i [Kicku](https://docs.kick.com/getting-started/kick-apps-setup).

Do 27 grudnia:

5. Zatwierdzony regulamin i polityka prywatności.
6. Próba zapisu na telefonie i lista 3–5 osób do testów.
7. Wysłanie linków streamerom i słowo „otwieramy”.

Po 31 grudnia: publikacja skrótu listy składów i umowy na notowania.

## 12. Czego nie potwierdziłem

- Czy Discord, Twitch i Kick nie mają dodatkowej weryfikacji. Dokumentacja o niej nie mówi, wyjdzie przy zakładaniu aplikacji.
- Czy `youtube.readonly` jest oznaczone przez Google jako wrażliwe. Widać to dopiero w panelu Google. Plan z Discordem od tego nie zależy.
- Czy przechowywanie D1 w UE działa na darmowym planie. Strona tego nie mówi, sprawdzamy przy zakładaniu bazy.
- Daty ostatniej sesji 2026 roku dla GPW i giełd zagranicznych. Trzeba je spisać z kalendarzy giełd przed startem.
- Zasad ponownego użycia danych NBP. Strona z regulaminem się nie otworzyła.
- Stawki podatku od nagród i progu zwolnienia na 2026 i 2027 rok. Źródła podają różne liczby.
- Zachowania D1 przy prawdziwym tłoku. Stąd próba obciążenia 22 grudnia.
- Czy Kraken zgodzi się na użycie kursów w konkursie z nagrodami. Trzeba zapytać giełdę przed startem.
