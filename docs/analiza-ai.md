# Analiza AI: raporty spółek i ryzyko portfela

MVP z 31 grudnia 2026 na gałęzi `feat/analiza-ai`. Od tego samego dnia działa na żywo: [serwer gry](https://bazarek-cfd.danieloza.workers.dev/#cfd-gra) i [strona na Vercelu](https://bazarek-2027-demo.vercel.app/?demo=true#cfd). Działa też w trybie gościa, po polsku i po angielsku.

Przycisk **Analiza AI** stoi przy kursie nad wykresem i w menu gry. Otwiera kafelek na miejscu czatu, a na telefonie wysuwa go z dołu. Kafelek pokazuje instrument z wykresu i zmienia się razem z nim. Pełny raport i ryzyko portfela są na osobnej stronie, do której prowadzą dwa przyciski na dole kafelka.

## Co pokazuje

**Spółka.** 278 spółek z giełd w Nowym Jorku, które są w grze (`api/companies.json`): 168 ze Stanów i 110 z 28 innych krajów. Sześć spółek z Nowego Jorku (SPCX, ANT, CBRS, SKHY, IBN, CNI) nie ma tu liczb, bo SEC nie podaje ich dla nich w postaci danych. Kafelek mówi o tym wprost i pokazuje sam rok kursu. Przychody, zysk, marże, przepływy pieniężne i dług za kwartał, ostatnie 12 miesięcy i rok, zawsze obok tego samego okresu rok wcześniej. Każda liczba ma odnośnik do raportu na sec.gov.

**Rok kursu.** Tylko w kafelku i dla każdego instrumentu, także krypto i spółek bez raportów w SEC: najniższa i najwyższa cena, zmiana przez miesiąc i rok, odchylenie z jednego dnia i największy spadek. Liczy to przeglądarka z dziennych świec (`src/cfd/daily.ts`), a poniżej 60 dni notowań nie pokazuje żadnych liczb.

**Mój portfel.** Otwarte pozycje z wirtualnego rachunku: koncentracja, branże, zmienność, historyczne obsunięcie i udział każdej pozycji w ryzyku. Wszystko liczy przeglądarka. Na zewnątrz idą tylko pytania o historię kursów, bez kwot, dźwigni i nicku.

Zdania podsumowania składa program z policzonych liczb. Model językowy jest dodatkiem i domyślnie jest wyłączony.

## Uruchomienie

```powershell
npm run dev
```

Gra bez konta: <http://127.0.0.1:5277/?demo=true#cfd>, potem **Analiza AI** nad wykresem. Po angielsku: `/?demo=true&lang=en#cfd`. Klucze nie są potrzebne. Pierwsze otwarcie spółki trwa parę sekund, bo serwer pobiera z SEC kilka megabajtów. Kolejne są z pamięci.

Zmienne środowiska, wszystkie nieobowiązkowe i tylko po stronie serwera:

| Zmienna | Do czego |
| --- | --- |
| `SEC_USER_AGENT` | podpis z kontaktem, o który [prosi SEC](https://www.sec.gov/about/webmaster-frequently-asked-questions#developers), np. `Nazwa strony kontakt@twojadomena.pl`. Bez niego idzie ogólna nazwa programu. Na produkcji jest ustawiony od 31 grudnia 2026. Każda zmiana zaczyna działać dopiero po kolejnym wdrożeniu na Vercelu. |
| `COMPANY_NOTE_URL`, `COMPANY_NOTE_MODEL` | adres zgodny z OpenAI Chat Completions i nazwa modelu. Dopiero oba włączają przycisk **Wyjaśnij prościej**. |
| `COMPANY_NOTE_KEY` | klucz, jeśli model go wymaga. Nie trafia do przeglądarki ani do logów. |
| `COMPANY_NOTE_TIMEOUT` | ile milisekund czekać na model, domyślnie 60 000 |

Darmowy wariant z modelem na własnym komputerze (Ollama):

```powershell
$env:COMPANY_NOTE_URL = 'http://127.0.0.1:11434/v1/chat/completions'
$env:COMPANY_NOTE_MODEL = 'qwen3.5:4b'
npm run dev
```

Testy tej części:

```powershell
npx playwright test company risk analiza kafelek serwer.droga
```

## Jak to działa

```
data.sec.gov ─► api/company-facts.cjs ─► api/company-figures.cjs ─► przeglądarka
                (lista spółek, pamięć,      (wszystkie obliczenia)     (src/cfd/Insight.tsx, Analysis.tsx)
                 odstępy między pytaniami)          │
                                                    └─► api/company-note.cjs (model, opcja)

Kraken, Yahoo, Hyperliquid ─► przeglądarka ─► src/cfd/risk.ts ─► src/cfd/Portfolio.tsx
```

- `GET /api/company-facts?id=AAPL` przyjmuje tylko spółki z listy. Inne pytanie dostaje 400, więc adres nie jest przejściem do obcych stron.
- SEC pozwala na 10 pytań na sekundę. Jeden proces wysyła najwyżej cztery, pojedynczo. Odpowiedź żyje 6 godzin. Po błędzie jest minuta przerwy, a po 403 i 429 dziesięć minut. W tym czasie strona dostaje poprzednią kopię z datą sprawdzenia.
- Na Cloudflare ten sam adres prowadzi przez serwer gry do funkcji na Vercelu, bez ciasteczek i nagłówków gracza.

## Zasady obliczeń

- **Kwartał**, którego spółka nie podała osobno, to różnica dwóch sum od początku roku. **12 miesięcy** to ostatni rok plus ten rok do dziś minus ten sam okres rok wcześniej.
- **Wolne przepływy** to przepływy operacyjne minus inwestycje. **Dług netto** to dług finansowy minus gotówka i jej ekwiwalenty, bez papierów wartościowych.
- Marże porównujemy w punktach procentowych. Zmiana od straty, do straty i od zera nie ma procentów.
- Dokumenty na walne zgromadzenie (DEF 14A) nie są źródłem. Tesla podaje w nich inny zysk za 2025 rok niż w raporcie rocznym.
- **Scenariusze** powtarzają najlepszy i najgorszy wzrost oraz marżę samej spółki z ostatnich pięciu lat. To przeliczenie, a nie prognoza, i nic nie mówi o kursie akcji. Nie ma ich przy krótkiej historii i u spółek, których wynik bywał większy niż cała sprzedaż (Strategy, Robinhood).
- **Banki** nie mają marży operacyjnej, długu ani wolnych przepływów, bo te liczby znaczą u nich co innego.
- **Ryzyko portfela** zakłada dzisiejszy skład przez cały ostatni rok i liczy zmiany tylko z dni, w których wszystkie instrumenty mają kurs. Potrzeba co najmniej 60 wspólnych dni. Nie obejmuje spreadu, opłat za noc, stop lossa ani zamknięcia pozycji przez grę.

Czego brakuje, strona nazywa: brak pozycji w raporcie, instrument bez historii i jaka część portfela jest policzona, liczby starsze niż zwykły odstęp między raportami, nowszy raport, którego liczb SEC jeszcze nie ma w danych, oraz niesprawdzona lista raportów.

## Co wzięliśmy z czterech projektów

Kod jest własny, żadne repozytorium nie jest zainstalowane ani skopiowane. Skille i instrukcje były tylko czytane, nic z nich nie zostało uruchomione.

| Projekt | Licencja | Wymagania | Co się przydało | Czego nie bierzemy |
| --- | --- | --- | --- | --- |
| [EdgarTools](https://github.com/dgunning/edgartools) | MIT | Python 3.11+, pandas, pyarrow, lxml | sposób liczenia kwartału i 12 miesięcy oraz to, że jedna pozycja ma w raportach wiele nazw | cała biblioteka, bo wymaga osobnego serwera |
| [financial-services](https://github.com/anthropics/financial-services) | Apache 2.0 | Claude i konektory MCP, m.in. FactSet, S&P, LSEG, które mogą wymagać abonamentu | układ omówienia wyników: liczba, zmiana, źródło | konektory i agenci |
| [Vibe-Trading](https://github.com/HKUDS/Vibe-Trading) | MIT | Python 3.11–3.14, kilkadziesiąt zależności, serwer agenta | pomysł na prześwietlenie portfela: efektywna liczba pozycji i udział w ryzyku | agent, handel i podłączanie giełd |
| [gs-quant](https://github.com/goldmansachs/gs-quant) | Apache 2.0 | Python 3.10+, scipy, statsmodels, a część funkcji wymaga konta Goldman Sachs | definicje zmienności i obsunięcia | cała biblioteka |

Żaden nie potrzebuje karty graficznej do tego, co tu robimy. Dane z sec.gov są publiczne i [wolno je kopiować i rozpowszechniać bez zgody SEC](https://www.sec.gov/about/privacy-information#dissemination).

### Serwer z EdgarTools czy samo SEC API

| | EdgarTools na osobnym serwerze | SEC API w obecnej funkcji |
| --- | --- | --- |
| Infrastruktura | drugi język, drugi serwer do utrzymania | bez zmian: funkcja obok `market-prices` |
| Koszt | darmowy hosting usypia albo ma limity | 0 zł w obecnych limitach |
| Zależności | pandas, pyarrow, lxml i kilkanaście innych | żadnych nowych |
| Co daje więcej | teksty raportów, segmenty, transakcje zarządu | to, czego potrzebuje MVP |
| Ryzyko | aktualizacje biblioteki i Pythona | sami pilnujemy nazw pozycji w raportach |

Wybrane jest SEC API. EdgarTools wróci do rozmowy, gdy będą potrzebne segmenty albo treść raportów.

## Ograniczenia

- Tylko spółki, które składają raporty w SEC. Polskie i niemieckie z gry ich nie składają.
- TSMC i ASML podają do danych SEC tylko lata, w swojej walucie (dolar tajwański i euro). Liczb TSMC za 2025 rok jeszcze tam nie ma, więc strona pokazuje 2024 rok z ostrzeżeniem i odnośnikiem do nowszego raportu. To samo dotyczy Toyoty, Sony, Ryanaira, Infosysa i BHP.
- Novartis, HSBC, Santander i ICICI nie weszły na listę, bo w danych SEC brakuje ich przychodów albo całych sprawozdań.
- Dane SEC to liczby przepisane przez spółki. Pomyłka w raporcie jest też tutaj.
- Pamięć funkcji ginie po uśpieniu serwera, a każdy proces ma własną. Resztę trzyma pamięć podręczna Vercela.
- SEC odpowiada serwerom Vercela: 31 grudnia 2026 nowa wersja podała przed przełączeniem wszystkie 92 spółki, zwykle w 1,5 sekundy, najdłużej w 2,4.
- Funkcja na Vercelu ma 10 sekund na odpowiedź (`scripts/stage-vercel.mjs`), a model językowy potrzebuje zwykle więcej. **Wyjaśnij prościej** jest więc na razie do użytku lokalnego.

## Wdrożenie i wycofanie

Wymaga zgody Daniela. Kolejność: `SEC_USER_AGENT` na Vercelu, funkcja na Vercelu, sprawdzenie `/api/company-facts?id=AAPL`, dopiero potem Cloudflare. W odwrotnej kolejności zakładka pokazuje błąd pobierania.

Zmiana nie rusza bazy, rachunków ani zapisu gry. Stara wersja nie zna jednak 57 spółek dołożonych razem z kafelkiem, więc przed cofnięciem trzeba sprawdzić, czy nikt nie ma w nich otwartej pozycji ani zlecenia. Najpierw Cloudflare, potem Vercel:

```
npx wrangler@4.177.0 rollback 369b8e74-771e-4823-b553-2114b9e59e5e        # z katalogu worker
npx vercel@68.2.0 rollback dpl_6KcfqjQSF3hdJaR9qAR448pUEyzR               # z katalogu paczki w qa
```

Na żywo od 31 grudnia 2026 rano (obecne numery wersji są w `docs/cfd-liga.md`): Vercel `dpl_485KfS6TYiT9vPMPBNueEVf1MJw8`, Cloudflare `26e64127`. Wersja sprzed kafelka to ta z poleceń wyżej, a sprzed całej analizy: Vercel `dpl_3pmfFUtP6GaCKuF7SuKqbwW3P7UW`, Cloudflare `cc3a0765`.
