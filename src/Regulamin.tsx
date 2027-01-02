import { type MouseEvent, type ReactNode } from 'react'
import { calm } from './glide'
import { served as live } from './konto'
import { PRIVACY } from './terms'
import { PORTFOLIO } from './Powered'
import './regulamin.css'
import { later, tr } from './lang'

const out = (href: string, name: string) => (
  <a href={href} target="_blank" rel="noopener">
    {name}
  </a>
)
const mail = 'danielusz.99@gmail.com'
const write = <a href={'mailto:' + mail}>{mail}</a>
// Każde zdanie opisuje to, co strona robi naprawdę. Nowe źródło kursów, nowe dane na serwerze albo statystyki
// wymagają zmiany tekstu razem z datą. Strona bez serwera gry i strona z serwerem mówią o danych co innego.
const DATE = later('2 stycznia 2027')
type Section = [title: string, points: ReactNode[]]
const rules = (): Section[] => [
  [
    tr('Co to za strona'),
    [
      <>
        {tr('Bazarek 2.0 i gra CFD to darmowy projekt do zabawy i nauki. Prowadzi go')}{' '}
        {out(PORTFOLIO, 'DANIELOZA')}.
      </>,
      <>
        {tr(
          'To nie jest oficjalna strona Bazarka Finansowego. Nie przyjmujemy tu zgłoszeń na sezon 2027 i nie prowadzimy konkursu.',
        )}
      </>,
      tr('Korzystając ze strony, zgadzasz się na ten regulamin.'),
    ],
  ],
  [
    tr('Kto może grać'),
    [
      tr('Stronę może oglądać każdy. W grę CFD grają tylko osoby, które skończyły 18 lat.'),
      ...(live
        ? [
            tr(
              'Bez konta zagrasz w CFD tylko dla siebie. Do wspólnego rankingu i do zatwierdzenia składu potrzebujesz konta. Logujesz się przez jedną z platform z okna logowania, na jej własnej stronie.',
            ),
            <>
              {tr(
                'Jedna osoba ma jedno konto. Program nie założy drugiego na ten sam adres e-mail ani na tym samym urządzeniu, także przez inną platformę. Gracie w domu na jednym komputerze? Napisz na',
              )}{' '}
              {write}
              {tr(', a odblokujemy konto drugiej osobie.')}
            </>,
            tr('Nick widzą wszyscy. Nie może obrażać, udawać kogoś innego ani zdradzać czyichś danych.'),
            tr(
              'Konto usuniesz w swoim panelu, kiedy zechcesz. Ta sama platforma wpuści Cię znowu od następnej rundy, żeby nikt nie zaczynał po stracie z czystym rachunkiem.',
            ),
          ]
        : [
            tr(
              'Do zatwierdzenia składu i do gry CFD potrzebujesz konta. Zakładasz je jednym wyborem, bez hasła i bez adresu e-mail.',
            ),
            tr(
              'Discord, Twitch, Kick albo YouTube ustawia tylko Twój nick na tej stronie. Strona nie łączy się z Twoim kontem na tych platformach.',
            ),
          ]),
    ],
  ],
  [
    tr('Tryb gościa'),
    [
      tr(
        'Z linku z trybem gościa wchodzisz bez konta. Skład, rachunek w grze i ustawienia są wtedy tylko w tej karcie przeglądarki. Znikają, gdy ją zamkniesz, zresetujesz demo albo miną 24 godziny.',
      ),
      tr(
        'Gracze, ekipy i wyniki w rankingu Bazarka oraz rywale w grze CFD są w tym trybie wymyśleni. Kursy są prawdziwe. Gość nie wchodzi do wspólnego rankingu ani na czat.',
      ),
    ],
  ],
  [
    tr('Skład i karta gracza'),
    [
      tr('Skład to cztery miejsca na spółki, team i dzika karta dla chętnych. Zmieniasz go, kiedy chcesz.'),
      tr('Skład nie bierze udziału w żadnej rywalizacji. Nagród nie ma.'),
      tr(
        'Kartę gracza możesz zapisać jako obraz i pokazać innym. Za to, gdzie i z jakim opisem ją wrzucisz, odpowiadasz Ty.',
      ),
    ],
  ],
  [
    tr('Gra CFD'),
    [
      tr(
        'Runda trwa miesiąc według czasu w Polsce. Każdy zaczyna ją z 10 000 $ na niby. Tych pieniędzy nie da się kupić, wypłacić ani wymienić.',
      ),
      tr('Dźwignia mnoży zysk i stratę. Gdy pozycja straci cały wkład, gra zamyka ją sama.'),
      tr(
        'Zysk z otwartych pozycji liczy się do wolnych środków, więc możesz go włożyć w następne pozycje. Kto to zrobi, ma wspólny margin call: gdy cały rachunek spadnie do zera, gra zamyka wszystkie jego pozycje naraz. Poniżej zera nikt nie spada.',
      ),
      tr(
        'Każda pozycja płaci spread przy otwarciu i zamknięciu oraz koszt za każdą noc: 0,05% kwoty, którą obracasz, na krypto i 0,02% na reszcie.',
      ),
      tr(
        'Spread zależy od instrumentu: od 0,02% do 1%. Rzadziej handlowane kryptowaluty i waluty mają szerszy spread, a część kryptowalut także niższą najwyższą dźwignię. Koszt widać w zleceniu, zanim otworzysz pozycję.',
      ),
      tr(
        'Kto wyzeruje rachunek, może zacząć nowe podejście z kolejnymi 10 000 $. Wynik liczy się wtedy od pieniędzy ze wszystkich podejść.',
      ),
      ...(live
        ? [
            tr(
              'Rachunek w rankingu prowadzi serwer gry i to jego zapis się liczy. Kryptowaluty i kontrakty kupujesz i sprzedajesz po kursie z chwili, w której polecenie do niego dotarło: z ostatniej transakcji i środka między ofertami kupna i sprzedaży na giełdzie liczy się ten mniej korzystny dla Ciebie. Akcje i indeksy z Nowego Jorku oraz waluty kupujesz i sprzedajesz po cenie ostatniej transakcji, a gdy ma ona ponad 15 sekund, po cenie następnej. Na opóźnionych giełdach liczy się pierwszy kurs, który powstał po kliknięciu. Cena może się więc trochę różnić od tej na ekranie.',
            ),
            tr(
              'Stop lossy, take profity, margin calle i zlecenia serwer sprawdza co minutę na podstawie świec minutowych, także gdy strona jest zamknięta.',
            ),
            tr(
              'Od rundy styczniowej 2027 miejsce w rankingu dostaje, kto w danym miesiącu zamknie 5 pozycji w co najmniej 3 różnych dniach według czasu w Polsce. Zamknięcie części pozycji się nie liczy, dopiero całej. Do tego czasu gra poza rankingiem i widzi, ile mu brakuje.',
            ),
            tr('Nagród za miejsce w rankingu nie ma.'),
          ]
        : []),
      tr(
        'Prawdziwe CFD to ryzykowne instrumenty i większość osób traci na nich pieniądze. Wynik w grze nie mówi, jak poszłoby Ci naprawdę.',
      ),
    ],
  ],
  ...(live
    ? ([
        [
          tr('Uczciwa gra'),
          [
            tr(
              'Nie wolno grać kilkoma kontami, umawiać się na przeciwne pozycje, wysyłać poleceń automatem ani wykorzystywać błędnych kursów.',
            ),
            tr(
              'Kto to robi albo ma nick, którego nie wolno używać, może zniknąć z rankingu i z ruchów graczy. Dalej gra na swoim rachunku. Program tylko podpowiada, komu się przyjrzeć, a decyduje człowiek.',
            ),
            <>
              {tr('Nie zgadzasz się z ukryciem? Napisz na')} {write}
              {tr('. Sprawdzimy to jeszcze raz i odpowiemy w ciągu 14 dni.')}
            </>,
          ],
        ],
        [
          tr('Czat graczy'),
          [
            tr(
              'Na wspólnym czacie piszą zalogowani gracze, którzy przyjęli warunki gry. Czyta go każdy, także bez konta. Za swoje wpisy odpowiadasz Ty.',
            ),
            tr(
              'Nie wolno obrażać, grozić, szczuć na innych, podawać cudzych danych, wysyłać linków i reklam ani namawiać do transakcji za prawdziwe pieniądze.',
            ),
            tr(
              'Program odrzuca linki, skrajne wulgaryzmy, najgorsze wyzwiska i wpisy wysyłane za szybko. Wpis, który zgłosi trzech graczy, znika od razu, a my możemy go przywrócić.',
            ),
            tr(
              'Przy zgłoszeniu wybierasz powód. Zgłoszony wpis czyta agent AI, czyli dwa modele językowe, z których każdy ocenia go osobno. Gdy oba uznają, że jasno łamie zasady, autor dostaje bana, a wpis znika. Gdy się nie zgadzają albo nie mają pewności, decyduje organizator.',
            ),
            tr(
              'Przy banie od agenta AI zobaczysz powód i wiadomość, o którą poszło. Jednym przyciskiem poprosisz, żeby sprawdził to człowiek.',
            ),
            tr(
              'Moderator może schować wpis, wyciszyć gracza najwyżej na 14 dni albo dać mu bana, który trwa, dopóki ktoś go nie cofnie. Znikają wtedy też wpisy tej osoby. Każde takie polecenie widać na czacie. Gry blokada nie dotyczy.',
            ),
            <>
              {tr('Nie zgadzasz się ze schowaniem wpisu, wyciszeniem albo banem? Napisz na')} {write}
              {tr(
                '. Sprawdzi to człowiek i odpowie w ciągu 14 dni. Pod ten sam adres zgłosisz też wpis, który łamie prawo.',
              )}
            </>,
          ],
        ],
        [
          tr('Prywatne wiadomości'),
          [
            tr(
              'Zalogowani gracze mogą pisać do siebie prywatnie. Obowiązują te same zasady i ten sam filtr co na czacie, a kto ma bana albo wyciszenie, ten prywatnie też nie napisze.',
            ),
            tr(
              'Każdą osobę możesz zablokować, a rozmowę wyciszyć albo usunąć ze swojej skrzynki. W ustawieniach wybierasz, kto może do Ciebie pisać.',
            ),
            tr(
              'Zgłoszona wiadomość przechodzi tę samą drogę co wpis z czatu. Czyta ją agent AI, a potem może ją przeczytać organizator, zawsze bez reszty rozmowy. Moderatorzy czatu nie widzą prywatnych wiadomości.',
            ),
          ],
        ],
      ] satisfies Section[])
    : []),
  [
    tr('Kursy i ceny'),
    [
      tr(
        'Kursy kryptowalut w grze podaje giełda Kraken, a akcji, indeksów, funduszy i walut Yahoo Finance. Metale, ropa i gaz, US100, US500, JP225 i KR200 oraz Samsung, CXMT, MiniMax i Kioxia to kontrakty z Hyperliquid. Ich kurs może różnić się od rynku bazowego. Instrument z dopiskiem ETF to fundusz z giełdy w Nowym Jorku: idzie za swoim rynkiem, ale nie jest mu równy. Kursy z giełd w Warszawie, Frankfurcie, Paryżu, Amsterdamie, Madrycie, Londynie i Hongkongu są opóźnione o 15 minut, a z Mediolanu o 20.',
      ),
      tr(
        'Poza grą notowania pochodzą z TradingView i CoinGecko, a ceny kart i skórek ze Scryfall i Skinport.',
      ),
      tr(
        'Liczby w Analizie AI pochodzą z raportów, które spółki składają w amerykańskiej komisji SEC. Pobiera je nasz serwer, bez danych o Tobie. Analiza służy do nauki i nie jest poradą inwestycyjną.',
      ),
      tr(
        'To dane innych firm. Mogą się spóźnić, pomylić albo zniknąć. Gdy źródło kursów w grze milknie, gra wstrzymuje handel.',
      ),
    ],
  ],
  [
    tr('To nie są porady'),
    [
      tr(
        'Nic na tej stronie nie jest rekomendacją, ofertą ani poradą inwestycyjną. Dotyczy to także składów, opisów spółek i wyników w grze.',
      ),
      tr(
        'Decyzje o prawdziwych pieniądzach podejmujesz na własną odpowiedzialność i na podstawie innych źródeł.',
      ),
    ],
  ],
  [
    tr('Twoje dane'),
    live
      ? [
          tr(
            'Konto, rachunek i ruchy z gry CFD oraz wpisy na czacie są na serwerze gry. Skład, alarmy, notatki, rysunki i ustawienia zostają w Twojej przeglądarce.',
          ),
          tr(
            'Nick, platformę, przez którą się logujesz, wynik, wolne środki, otwarte pozycje i ruchy z gry CFD oraz wpisy na czacie widzi każdy, także bez logowania. Swoich stop lossów, take profitów i zleceń nie pokazujesz nikomu.',
          ),
          <>
            {tr('Co dokładnie zapisujemy, po co i na jak długo, opisuje')}{' '}
            <a href={PRIVACY}>{tr('polityka prywatności')}</a>.
          </>,
        ]
      : [
          tr(
            'Nick, skład, rachunek w grze, alarmy, rysunki i ustawienia są w pamięci Twojej przeglądarki. Nie wysyłamy ich na żaden serwer i nie mamy do nich dostępu.',
          ),
          tr(
            'Skasujesz je, czyszcząc w przeglądarce dane tej strony. Nie da się ich potem odzyskać, a na innym urządzeniu zaczynasz od nowa.',
          ),
          tr('Strona nie ma reklam ani statystyk odwiedzin i nie zapisuje własnych plików cookie.'),
          tr(
            'Żeby pokazać kursy, Twoja przeglądarka łączy się z serwisami Kraken, TradingView, CoinGecko i Scryfall, a po włączeniu filmu także z YouTube. Widzą one Twój adres IP i mogą używać własnych plików cookie.',
          ),
          tr(
            'Strona stoi na serwerach firmy Vercel, która przetwarza adres IP i inne techniczne dane o wejściach.',
          ),
        ],
  ],
  [
    tr('Czego nie wolno'),
    [
      tr(
        'Nie wolno zakłócać działania strony, pobierać z niej danych automatem ani używać jej do czegoś, co łamie prawo.',
      ),
    ],
  ],
  [
    tr('Znaki, nazwy i zdjęcia'),
    [
      tr(
        'Nazwy i loga spółek, giełd i platform oraz nazwy i wizerunki twórców należą do ich właścicieli. Ich obecność tutaj nie oznacza, że współpracują z tym projektem albo go polecają.',
      ),
      <>
        {tr('Jeśli to Twój znak albo wizerunek i nie chcesz go tutaj,')}{' '}
        {out(`${PORTFOLIO}#kontakt`, tr('napisz'))}
        {tr(', a go usuniemy.')}
      </>,
    ],
  ],
  [
    tr('Zgłoszenia i zmiany'),
    [
      live ? (
        <>
          {tr('Błąd albo reklamację zgłosisz na')} {write}
          {tr('. Odpowiemy w ciągu 14 dni.')}
        </>
      ) : (
        <>
          {tr('Błąd albo reklamację zgłosisz przez')} {out(`${PORTFOLIO}#kontakt`, tr('stronę DANIELOZA'))}
          {tr('. Odpowiemy w ciągu 14 dni.')}
        </>
      ),
      tr('Strona jest darmowa, więc może mieć przerwy, zmienić się albo zniknąć razem z trwającą rundą.'),
      tr(
        'Zmiany regulaminu pojawiają się na tej stronie z nową datą. Regulamin nie odbiera Ci praw, które daje konsumentom polskie prawo.',
      ),
    ],
  ],
]
const privacyText = (): Section[] => [
  [
    tr('Kto odpowiada za dane'),
    [
      <>
        {tr('Administratorem danych jest Daniel Danek. W każdej sprawie o danych pisz na')} {write}.
      </>,
    ],
  ],
  [
    tr('Co zapisujemy'),
    [
      tr(
        'Z platformy, przez którą się logujesz: jej nazwę, numer Twojego konta i nick. Discord i Twitch mówią też, kiedy to konto powstało. Na YouTube wybierasz własny nick i możesz wskazać kanał. Na Twitchu i Kicku zapamiętujemy też nazwę kanału.',
      ),
      tr(
        'Gdy podłączysz następną platformę, zapisujemy z niej to samo, oprócz daty założenia konta, i dzień podłączenia. Wiemy wtedy, że te konta należą do jednej osoby. Robisz to dobrowolnie i możesz ją odłączyć w swoim panelu.',
      ),
      tr('Hasła nie widzimy, bo wpisujesz je na stronie platformy.'),
      tr(
        'Platforma podaje nam też Twój adres e-mail. Nie zapisujemy go i nic na niego nie wysyłamy. Zostaje sam skrót, z którego nie da się odczytać adresu. Po nim poznajemy, że ta sama osoba zakłada drugie konto.',
      ),
      tr(
        'Z gry: polecenia, pozycje, zlecenia, ruchy i wynik, a do tego dzień pierwszego i ostatniego wejścia.',
      ),
      tr(
        'Z czatu: Twoje wpisy z godziną i to, na który wpis odpowiadasz, wpisy, które zgłaszasz, i to, czy konto ma bana albo wyciszenie.',
      ),
      tr(
        'Z prywatnych wiadomości: ich treść z godziną, kto do kogo pisał, czy wiadomość jest przeczytana, kogo blokujesz, które rozmowy wyciszasz albo usuwasz i kto może do Ciebie pisać.',
      ),
      tr(
        'Ze zgłoszeń: treść zgłoszonej wiadomości, jej autora, powód, kto zgłosił, decyzję i prośbę, żeby sprawdził ją człowiek.',
      ),
      tr(
        'Nie zapisujemy adresów IP. Przy logowaniu zostaje na 30 dni skrót adresu, który podpowiada nam, że kilka kont gra z jednego łącza. Nie prowadzimy statystyk odwiedzin i nie mamy reklam.',
      ),
    ],
  ],
  [
    tr('Po co'),
    [
      tr(
        'Żeby prowadzić Twoje konto, rachunek i ranking, czyli grę, na którą zgadzasz się w regulaminie. Podstawą jest umowa (art. 6 ust. 1 lit. b RODO).',
      ),
      tr(
        'Żeby ranking był uczciwy: jedna osoba ma jedno konto, a my szukamy umówionych pozycji. Podstawą jest nasz uzasadniony interes (art. 6 ust. 1 lit. f RODO).',
      ),
      tr(
        'Żeby na czacie dało się rozmawiać: chowamy wpisy, wyciszamy i banujemy konta, które łamią zasady, a zgłoszone wiadomości ocenia agent AI. Podstawą też jest nasz uzasadniony interes.',
      ),
      tr(
        'Podajesz dane dobrowolnie. Bez nich zagrasz tylko bez konta, a wtedy rachunek nie opuszcza przeglądarki.',
      ),
    ],
  ],
  [
    tr('Kto to widzi'),
    [
      tr(
        'Każdy, także bez logowania: Twój nick, platforma, przez którą się logujesz, wynik, wolne środki, otwarte pozycje, ostatnie ruchy, wyniki zamkniętych pozycji z tej rundy, wpisy na czacie i dzień, od którego grasz w tej rundzie.',
      ),
      tr(
        'Tylko Ty i my: stop lossy, take profity, zlecenia, schowane wpisy, Twoje zgłoszenia, podłączone platformy i numery kont na nich. Jeśli włączysz publiczny link w panelu gracza, każdy zobaczy adres Twojego profilu na tej jednej platformie. Na Discordzie zawiera on numer użytkownika. Link możesz w każdej chwili ukryć.',
      ),
      tr(
        'Prywatne wiadomości: tylko Ty i druga osoba. Samą wiadomość, którą ktoś zgłosi, czyta też agent AI i możemy przeczytać ją my. Nie są szyfrowane od końca do końca, więc nie pisz w nich haseł.',
      ),
      tr(
        'Bany i wyciszenia: każdy, kto ma akurat otwarty czat, a ich listę tylko moderatorzy i my. Ban od agenta AI za prywatną wiadomość widzisz tylko Ty, moderatorzy i my.',
      ),
      tr('Danych nie sprzedajemy i nikomu nie przekazujemy poza firmą, na której serwerach stoi gra.'),
    ],
  ],
  [
    tr('Gdzie leżą'),
    [
      tr(
        'Strona i gra stoją na serwerach firmy Cloudflare, która przetwarza dane w naszym imieniu. Baza graczy i czat działają i zapisują się w Unii Europejskiej.',
      ),
      tr(
        'Zgłoszoną wiadomość oceniają modele językowe na serwerach Cloudflare, także poza Unią. Dostają tylko jej treść, miejsce i powód zgłoszenia, bez nicków i numerów kont. Cloudflare deklaruje, że nie uczy na niej modeli i jej nie przechowuje.',
      ),
      tr(
        'Samo połączenie może przejść przez serwer Cloudflare poza Unią, a firma widzi wtedy Twój adres IP. Jej umowa przewiduje na to standardowe klauzule umowne i Ramy Ochrony Danych UE i USA.',
      ),
      tr(
        'Obrazki emotek na czacie przeglądarka pobiera z Twitcha, Kicka i BetterTTV. O kursy akcji, indeksów, surowców i walut pyta nasz serwer, bez danych o Tobie. Kursy kontraktów z Hyperliquid Twoja przeglądarka pobiera też bezpośrednio z Hyperliquid. Kursy kryptowalut Twoja przeglądarka bierze prosto z giełdy Kraken, a poza grą łączy się też z TradingView, CoinGecko i Scryfall oraz z YouTube, gdy włączysz film. Te firmy widzą Twój adres IP i mogą używać własnych plików cookie.',
      ),
    ],
  ],
  [
    tr('Jak długo'),
    [
      tr('Dopóki masz konto. Konto, na które nikt nie wchodził przez rok, usuwa się samo.'),
      tr(
        'Wpisy na czacie znikają najpóźniej po 7 dniach. Trzymamy też tylko 200 ostatnich, więc zwykle znikają szybciej. Wpis, który usuniesz, inni przestają widzieć od razu, a z bazy znika w tym samym terminie.',
      ),
      tr(
        'Prywatne wiadomości znikają po 30 dniach, a z jednej rozmowy zostaje najwyżej 200 ostatnich. Rozmowa, którą usuniesz, znika od razu z Twojej skrzynki, a z bazy w tym samym terminie albo dzień po tym, jak usunie ją też druga osoba.',
      ),
      tr(
        'Zgłoszenie z kopią wiadomości i decyzją znika po 30 dniach. Gdy skończyło się banem od agenta AI, powód i wiadomość zostają do końca bana.',
      ),
      tr(
        'Po usunięciu konta dane znikają od razu, także z dawnych rankingów, z czatu i z prywatnych rozmów, w obu skrzynkach. Do końca miesiąca zostają tylko skróty numerów kont i adresów e-mail oraz numer gracza, po których poznamy, że ktoś próbuje wrócić w tej samej rundzie. Po koncie z banem na czacie zostają one przez rok.',
      ),
      tr(
        'Po odłączeniu platformy jej dane znikają od razu. Do końca miesiąca zostają tylko skróty numeru konta i adresu e-mail, żeby nie dało się nią założyć drugiego konta w grze. Po banie na czacie zostają przez rok.',
      ),
      tr('Kopie bazy, które robi Cloudflare, znikają najpóźniej po 30 dniach.'),
    ],
  ],
  [
    tr('Pliki cookie i pamięć przeglądarki'),
    [
      tr(
        'Używamy trzech własnych plików cookie. Jeden pamięta przez 30 dni, że to Ty. Drugi żyje 10 minut i pilnuje, żeby nikt nie podszył się pod Twoje logowanie. Trzeci pamięta przez rok, które konto gra na tym urządzeniu, i pilnuje, żeby nie powstało obok niego następne.',
      ),
      tr(
        'W pamięci przeglądarki zostają skład, alarmy, notatki, rysunki, powiadomienia, ustawienia i rachunek z gry bez konta. Nie wysyłamy ich nigdzie. Skasujesz je razem z danymi tej strony.',
      ),
    ],
  ],
  [
    tr('Twoje prawa'),
    [
      tr('W swoim panelu pobierzesz wszystkie dane i usuniesz konto, bez pisania do nas.'),
      <>
        {tr(
          'Możesz też poprosić nas o dostęp do danych, poprawienie ich, ograniczenie albo przeniesienie i sprzeciwić się szukaniu nieuczciwych kont i porządkowaniu czatu. Napisz na',
        )}{' '}
        {write}
        {tr(', a odpowiemy najpóźniej w ciągu miesiąca.')}
      </>,
      <>
        {tr('Jeśli uznasz, że łamiemy prawo, możesz złożyć skargę do')}{' '}
        {out('https://uodo.gov.pl/', tr('Prezesa UODO'))}.
      </>,
      tr(
        'O ukryciu gracza w rankingu i o wyciszeniu na czacie decyduje człowiek. Bana może dać też agent AI, bez udziału człowieka, gdy inny gracz zgłosi Twoją wiadomość. Nie napiszesz wtedy na czacie ani prywatnie, a w grze nic się nie zmienia. Program sam odrzuca albo chowa pojedyncze wpisy i odmawia założenia drugiego konta. Każdą z tych decyzji może na Twoją prośbę sprawdzić człowiek.',
      ),
    ],
  ],
]
const idOf = (i: number) => 'par-' + (i + 1)

export default function Regulamin({ privacy = false }: { privacy?: boolean }) {
  const sections = privacy ? privacyText() : rules()
  // Adres mówi, który widok jest otwarty, więc spis treści przewija bez zmiany adresu.
  const jump = (e: MouseEvent, i: number) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    const title = document.getElementById(idOf(i))!
    title.focus({ preventScroll: true })
    title.scrollIntoView({ behavior: calm() ? 'instant' : 'smooth' })
  }
  return (
    <main id={privacy ? 'prywatnosc' : 'regulamin'} className="terms">
      <div className="wrap">
        <header>
          <h1>{privacy ? tr('Prywatność') : tr('Regulamin')}</h1>
          <p>
            {privacy
              ? tr('Polityka prywatności: co o Tobie zapisujemy, po co i jak to usunąć.')
              : live
                ? tr(
                    'Darmowa gra, wirtualne pieniądze, prawdziwe kursy. Nagród nie ma, a wynik w grze CFD widzą wszyscy.',
                  )
                : tr(
                    'Darmowa gra, wirtualne pieniądze, prawdziwe kursy. Nagród nie ma, a wszystko, co zrobisz, zostaje w Twojej przeglądarce.',
                  )}
          </p>
        </header>
        <div className="terms-body">
          <nav aria-label={tr('Spis treści')}>
            <ol>
              {sections.map(([title], i) => (
                <li key={title}>
                  <a href={privacy ? PRIVACY : '#regulamin'} onClick={(e) => jump(e, i)}>
                    {title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <div>
            {sections.map(([title, points], i) => (
              <section key={title} aria-labelledby={idOf(i)}>
                <span aria-hidden="true">§ {i + 1}</span>
                <div>
                  <h2 id={idOf(i)} tabIndex={-1}>
                    {title}
                  </h2>
                  {points.length > 1 ? (
                    <ol>
                      {points.map((point, k) => (
                        <li key={k}>{point}</li>
                      ))}
                    </ol>
                  ) : (
                    <p>{points[0]}</p>
                  )}
                </div>
              </section>
            ))}
            <p className="terms-date">{tr`Obowiązuje od ${tr(DATE)}.`}</p>
          </div>
        </div>
      </div>
    </main>
  )
}
