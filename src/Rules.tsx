import { type CSSProperties, type ReactNode } from 'react'
import { ArrowUpRight, Hourglass, House, Layers, LockKeyhole, Plus } from 'lucide-react'
import { local } from './account'
import { bitcoin, counterStrike } from './glyphs'
import { Mark } from './Mark'
import { info } from './model'
import { clockParts, two } from './Signup'
import { close, sample, useSeason, useSecondsTo } from './stage'
import { TERMS } from './terms'
import { TeamBust } from './Teams'
import { ChartBackdrop } from './components/ui/ChartBackdrop'
import './rules.css'

// Zasady sezonu ma tylko tryb pokazowy.
const seasonFaq = [
  [
    'Jak zagrać w edycji 2027?',
    'Wybierz dwie spółki z GPW i dwie z rynków zagranicznych oraz team streamera. Możesz też zostawić miejsce puste. Skład ułożysz bez konta, ale do zatwierdzenia musisz je mieć. Załóż je przez Discord, Twitch, Kick lub YouTube i zatwierdź skład do 30 grudnia 2026. Gramy od pierwszej sesji 2027 roku, 4 stycznia, do końca grudnia.',
  ],
  [
    'Czy mogę zmienić skład po zatwierdzeniu?',
    'Tak, do końca 30 grudnia 2026. Do tego dnia możesz zmieniać spółki, dziką kartę i team, ile razy chcesz. Potem składy zamykają się na cały rok. Nicka i konta nie zmienisz.',
  ],
  [
    'Od jakiej ceny liczymy wynik?',
    'Od ceny otwarcia pierwszej sesji 2027 roku. 1 stycznia to święto, a 2 i 3 stycznia to weekend, więc giełdy ruszają w poniedziałek 4 stycznia. Każda spółka startuje od ceny otwarcia na swojej giełdzie i ta cena jest taka sama dla wszystkich: każdy, kto wybrał Intela, ma go po tej samej cenie. Nie ma znaczenia, kiedy zatwierdziłeś skład. Dzika karta bez sesji, na przykład kryptowaluta, startuje od stanu z 4 stycznia o 9:00.',
  ],
  [
    'Co oznacza wynik mojego składu?',
    'Każda z czterech pozycji ma na starcie 25% udziału. Liczymy średnią z czterech zmian procentowych od ceny startowej. Możesz zostawić puste pole: przez cały rok daje 0%. Celem jest pobicie S&P 500. Wykres porówna go też z innymi indeksami, od WIG20 po Nikkei 225.',
  ],
  [
    'Co się dzieje przy remisie?',
    'Gracze z takim samym wynikiem do dwóch miejsc po przecinku dzielą miejsce. Jeśli dwie osoby zajmują pierwsze miejsce, kolejna jest trzecia. W rankingu dzikich kart liczy się wyłącznie wynik karty.',
  ],
  [
    'Co mogę wybrać jako dziką kartę?',
    'Dowolny kruszec, kryptowalutę, konkretną kartę kolekcjonerską, skórkę CS2, spółkę spoza głównej listy lub cenę metra kwadratowego mieszkania. Dzika karta ma osobny ranking i nie zmienia wyniku czterech spółek.',
  ],
  [
    'Jak wygrywa team?',
    'W każdym miesiącu porównujemy średnie wyniki dziesięciu najlepszych osób z każdego teamu. Zwycięski team wskazuje cel charytatywny, na który organizator planuje przeznaczyć 1 000 zł. Najlepszy gracz tego teamu dostaje paczkę edukacyjną.',
  ],
  [
    'Czy streamerzy też grają?',
    'Tak. Każdy streamer wybiera własny skład i bierze udział tak jak pozostali gracze. Nicki streamerów są zastrzeżone, więc nikt inny ich nie użyje. W rankingu możesz wyświetlić samych streamerów.',
  ],
  [
    'Co czeka na zwycięzcę w grudniu?',
    'W grudniu kończy się ranking całoroczny. Organizator planuje dodatkową nagrodę specjalną. Szczegóły poznamy w trakcie edycji.',
  ],
  [
    'Jak działa konto na Bazarku?',
    'Zakładasz je raz, przez Discord, Twitch, Kick lub YouTube, i grasz pod nickiem z tej platformy. Potem nie zmienisz platformy ani nie założysz drugiego konta. Po zalogowaniu masz własny panel ze składem, wynikiem i rywalami. Streamerzy wchodzą przez link wysłany na adres e-mail, który podali organizatorowi. ' +
      local,
  ],
  ['Czy udział w grze wiąże się z kosztami?', info],
]
const closedFaq = [
  [
    'Czy sezon 2027 się odbędzie?',
    'Nie na tej stronie. Nie ma tu terminów, wyników ani nagród. Bazarek 2.0 zostaje jako skończony projekt, a rozwija się dalej gra CFD.',
  ],
  [
    'Co mogę tu zrobić?',
    'Ułożyć skład z czterech spółek, dobrać dziką kartę i team, a potem zapisać kartę gracza jako obraz. Obejrzysz też notowania spółek z całego świata i zagrasz w CFD za fake money.',
  ],
  [
    'Czy mogę zmienić skład po zatwierdzeniu?',
    'Tak, kiedy chcesz i ile razy chcesz. Służy do tego „Zmień skład” w Twoim panelu. Nick i konto zostają.',
  ],
  [
    'Co mogę wybrać jako dziką kartę?',
    'Dowolny kruszec, kryptowalutę, konkretną kartę kolekcjonerską, skórkę CS2, spółkę spoza głównej listy lub cenę metra kwadratowego mieszkania.',
  ],
  [
    'Jak działa gra CFD?',
    'Zaczynasz z 10 000 $ na niby i handlujesz po prawdziwych kursach. Runda trwa miesiąc, a kto wyzeruje rachunek, wraca dopiero w następnej.',
  ],
  [
    'Jak działa konto na Bazarku?',
    'Wybierasz Discord, Twitch, Kick lub YouTube i dostajesz własny panel. ' + local,
  ],
  ['Czy to coś kosztuje?', info],
]
const faq = sample ? seasonFaq : closedFaq

// Cztery kroki gry. Ilustracje to te same loga, karty i twarze, które gracz zobaczy w kreatorze.
const tiles = [
  ['CDR', 'PL'],
  ['NVDA', 'US'],
  ['XTB', 'PL'],
  ['AAPL', 'US'],
]
const glyph = (d: string) => (
  <svg viewBox="0 0 24 24" fill="currentColor">
    <path d={d} />
  </svg>
)
const suits = [<House />, glyph(counterStrike), <Layers />, glyph(bitcoin)]
// Brzeg pieczęci: 18 fal dookoła koła.
export const seal =
  'M' +
  Array.from({ length: 181 }, (_, i) => {
    const a = (i / 90) * Math.PI
    const r = 46 + Math.cos(a * 18) * 3.6
    return (50 + Math.cos(a) * r).toFixed(1) + ' ' + (50 + Math.sin(a) * r).toFixed(1)
  }).join('L')
const steps: { tone: string; title: string; text: string; art: ReactNode }[] = [
  {
    tone: '#d0ff63',
    title: 'Wybierz cztery spółki',
    text: 'Dwie z GPW i dwie ze świata. ' + (sample ? 'Każda waży 25% wyniku.' : 'Każda waży 25% składu.'),
    art: (
      <span className="art-tiles">
        {tiles.map(([name, country]) => (
          <span key={name}>
            <Mark name={name} country={country} />
          </span>
        ))}
      </span>
    ),
  },
  {
    tone: '#a8dcff',
    title: 'Dorzuć dziką kartę',
    text:
      'Krypto, kruszec, mieszkanie, karta albo skin z CS2. ' +
      (sample ? 'Gra w osobnym rankingu.' : 'To Twój piąty typ.'),
    art: (
      <span className="art-cards">
        {suits.map((suit, i) => (
          <i key={i}>
            {suit}
            {suit}
          </i>
        ))}
      </span>
    ),
  },
  {
    tone: '#d3c8ff',
    title: 'Wejdź do teamu',
    text: sample
      ? 'Streamerzy też grają. Co miesiąc najlepszy team wskazuje cel charytatywny.'
      : 'Dwanaście ekip do wyboru. Twarz streamera trafi na Twoją kartę.',
    art: (
      <span className="art-crew">
        {['Xntentacion', 'Patiro', 'Mokry Suchar', 'Nitro'].map((team) => (
          <TeamBust key={team} team={team} />
        ))}
      </span>
    ),
  },
  {
    tone: '#ffa1d6',
    title: sample ? 'Zatwierdź do 30 grudnia' : 'Zatwierdź i weź kartę',
    text: sample
      ? 'Do tego dnia możesz zmienić zdanie. Potem skład zostaje na cały rok, a wszyscy startują od tej samej ceny.'
      : 'Zapiszesz ją jako obraz i pokażesz innym. Skład zmienisz, kiedy chcesz.',
    art: (
      <span className="art-lock">
        <b>{sample ? 'Do 30.12' : 'Karta'}</b>
        <i>
          <svg viewBox="0 0 100 100" fill="currentColor">
            <path d={seal} />
          </svg>
          <LockKeyhole />
        </i>
      </span>
    ),
  },
]
// Mały licznik w panelu gracza w trybie pokazowym. Duży stoi na początku strony, w zapisach. Domyślnie liczy do końca
// zapisów.
export function Countdown({ title = 'Do końca zapisów', to = close }: { title?: string; to?: number }) {
  const left = useSecondsTo(to)
  const parts = clockParts(left)
  if (!left) return <p className="rules-clock done">{to === close ? 'Zapisy zamknięte' : 'Gra trwa'}</p>
  return (
    <div className="rules-clock">
      <p>
        <Hourglass size={15} /> {title}
      </p>
      <div role="timer" aria-label={`${title}: ${parts[0].value} dni i ${parts[1].value} godz.`}>
        {parts.map(({ value, unit }) => (
          <span key={unit} aria-hidden="true">
            <b>{two(value)}</b>
            {unit}
          </span>
        ))}
      </div>
    </div>
  )
}

export function Rules({ play, label }: { play: () => void; label: string }) {
  const { stage } = useSeason()
  return (
    <section id="zasady" className="rules">
      <div className="wrap">
        <header className="rules-top">
          <h2>Zasady gry</h2>
          {stage !== 'before' && <Countdown />}
        </header>
        <ol className="rules-steps">
          {steps.map(({ tone, title, text, art }, i) => (
            <li key={title} style={{ '--tone': tone } as CSSProperties}>
              <span className="rules-no" aria-hidden="true">
                {i + 1}
              </span>
              <span className="rules-art" aria-hidden="true">
                {art}
              </span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
        {sample && (
          <ol className="rules-season">
            <li>
              <small>do 30 grudnia 2026</small>
              <b>Zapisy i zmiany</b>
            </li>
            <li>
              <small>4 stycznia 2027</small>
              <b>Start gry</b>
            </li>
            <li>
              <small>co miesiąc</small>
              <b>Wygrywa jeden team</b>
            </li>
            <li>
              <small>31 grudnia 2027</small>
              <b>Finał i nagroda specjalna</b>
            </li>
          </ol>
        )}
        <div className="rules-faq">
          <ChartBackdrop seed={11} />
          <div>
            <h3>Masz pytanie?</h3>
            <p>
              Tu są odpowiedzi na te, które wracają najczęściej. Resztę ma <a href={TERMS}>regulamin</a>.
            </p>
            <button className="pill lime" onClick={play}>
              {label}
              <ArrowUpRight />
            </button>
          </div>
          <div>
            {faq.map(([q, a]) => (
              <details key={q} name="zasady">
                <summary>
                  {q}
                  <span>
                    <Plus />
                  </span>
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
