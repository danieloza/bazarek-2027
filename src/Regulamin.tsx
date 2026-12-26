import { type MouseEvent, type ReactNode } from 'react'
import { calm } from './glide'
import { PORTFOLIO } from './Powered'
import './regulamin.css'

const out = (href: string, name: string) => (
  <a href={href} target="_blank" rel="noopener">
    {name}
  </a>
)
// Każde zdanie opisuje to, co strona robi naprawdę. Nowe źródło kursów, zapis danych na serwerze, statystyki albo
// wspólny ranking wymagają zmiany paragrafów 5 i 7 razem z datą.
const DATE = '26 grudnia 2026'
const sections: [title: string, points: ReactNode[]][] = [
  [
    'Co to za strona',
    [
      <>
        Bazarek 2.0 i gra CFD to darmowy projekt do zabawy i nauki. Prowadzi go {out(PORTFOLIO, 'DANIELOZA')}.
      </>,
      <>
        To nie jest oficjalna strona Bazarka Finansowego. Nie przyjmujemy tu zgłoszeń na sezon 2027 i nie
        prowadzimy konkursu.
      </>,
      'Korzystając ze strony, zgadzasz się na ten regulamin.',
    ],
  ],
  [
    'Kto może grać',
    [
      'Stronę może oglądać każdy. W grę CFD grają tylko osoby, które skończyły 18 lat.',
      'Do zatwierdzenia składu i do gry CFD potrzebujesz konta. Zakładasz je jednym wyborem, bez hasła i bez adresu e-mail.',
      'Discord, Twitch, Kick albo YouTube ustawia tylko Twój nick na tej stronie. Strona nie łączy się z Twoim kontem na tych platformach.',
    ],
  ],
  [
    'Skład i karta gracza',
    [
      'Skład to cztery miejsca na spółki, team i dzika karta dla chętnych. Zmieniasz go, kiedy chcesz.',
      'Skład nie bierze udziału w żadnej rywalizacji. Nagród nie ma.',
      'Kartę gracza możesz zapisać jako obraz i pokazać innym. Za to, gdzie i z jakim opisem ją wrzucisz, odpowiadasz Ty.',
    ],
  ],
  [
    'Gra CFD',
    [
      'Runda trwa miesiąc według czasu w Polsce. Każdy zaczyna ją z 10 000 $ na niby. Tych pieniędzy nie da się kupić, wypłacić ani wymienić.',
      'Dźwignia mnoży zysk i stratę. Gdy pozycja straci cały wkład, gra zamyka ją sama.',
      'Kto wyzeruje rachunek, wraca w następnej rundzie.',
      'Prawdziwe CFD to ryzykowne instrumenty i większość osób traci na nich pieniądze. Wynik w grze nie mówi, jak poszłoby Ci naprawdę.',
    ],
  ],
  [
    'Kursy i ceny',
    [
      'Kursy kryptowalut w grze podaje giełda Kraken, a akcji, indeksów, surowców i walut Yahoo Finance. Część z nich jest opóźniona o 15 albo 30 minut.',
      'Poza grą notowania pochodzą z TradingView i CoinGecko, a ceny kart i skórek ze Scryfall i Skinport.',
      'To dane innych firm. Mogą się spóźnić, pomylić albo zniknąć. Gdy źródło kursów w grze milknie, gra wstrzymuje handel.',
    ],
  ],
  [
    'To nie są porady',
    [
      'Nic na tej stronie nie jest rekomendacją, ofertą ani poradą inwestycyjną. Dotyczy to także składów, opisów spółek i wyników w grze.',
      'Decyzje o prawdziwych pieniądzach podejmujesz na własną odpowiedzialność i na podstawie innych źródeł.',
    ],
  ],
  [
    'Twoje dane',
    [
      'Nick, skład, rachunek w grze, alarmy, rysunki i ustawienia są w pamięci Twojej przeglądarki. Nie wysyłamy ich na żaden serwer i nie mamy do nich dostępu.',
      'Skasujesz je, czyszcząc w przeglądarce dane tej strony. Nie da się ich potem odzyskać, a na innym urządzeniu zaczynasz od nowa.',
      'Strona nie ma reklam ani statystyk odwiedzin i nie zapisuje własnych plików cookie.',
      'Żeby pokazać kursy, Twoja przeglądarka łączy się z serwisami Kraken, TradingView, CoinGecko i Scryfall, a po włączeniu filmu także z YouTube. Widzą one Twój adres IP i mogą używać własnych plików cookie.',
      'Strona stoi na serwerach firmy Vercel, która przetwarza adres IP i inne techniczne dane o wejściach.',
    ],
  ],
  [
    'Czego nie wolno',
    [
      'Nie wolno zakłócać działania strony, pobierać z niej danych automatem ani używać jej do czegoś, co łamie prawo.',
    ],
  ],
  [
    'Znaki, nazwy i zdjęcia',
    [
      'Nazwy i loga spółek, giełd i platform oraz nazwy i wizerunki twórców należą do ich właścicieli. Ich obecność tutaj nie oznacza, że współpracują z tym projektem albo go polecają.',
      <>
        Jeśli to Twój znak albo wizerunek i nie chcesz go tutaj, {out(PORTFOLIO + '#kontakt', 'napisz')}, a go
        usuniemy.
      </>,
    ],
  ],
  [
    'Zgłoszenia i zmiany',
    [
      <>
        Błąd albo reklamację zgłosisz przez {out(PORTFOLIO + '#kontakt', 'stronę DANIELOZA')}. Odpowiemy w
        ciągu 14 dni.
      </>,
      'Strona jest darmowa, więc może mieć przerwy, zmienić się albo zniknąć razem z trwającą rundą.',
      'Zmiany regulaminu pojawiają się na tej stronie z nową datą. Regulamin nie odbiera Ci praw, które daje konsumentom polskie prawo.',
    ],
  ],
]
const idOf = (i: number) => 'par-' + (i + 1)

export default function Regulamin() {
  // Adres mówi, który widok jest otwarty, więc spis treści przewija bez zmiany adresu.
  const jump = (e: MouseEvent, i: number) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    const title = document.getElementById(idOf(i))!
    title.focus({ preventScroll: true })
    title.scrollIntoView({ behavior: calm() ? 'instant' : 'smooth' })
  }
  return (
    <main id="regulamin" className="terms">
      <div className="wrap">
        <header>
          <h1>Regulamin</h1>
          <p>
            Darmowa gra, wirtualne pieniądze, prawdziwe kursy. Nagród nie ma, a wszystko, co zrobisz, zostaje
            w Twojej przeglądarce.
          </p>
        </header>
        <div className="terms-body">
          <nav aria-label="Spis treści">
            <ol>
              {sections.map(([title], i) => (
                <li key={title}>
                  <a href="#regulamin" onClick={(e) => jump(e, i)}>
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
            <p className="terms-date">Obowiązuje od {DATE}.</p>
          </div>
        </div>
      </div>
    </main>
  )
}
