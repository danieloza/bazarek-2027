import { type CSSProperties, type ReactNode } from 'react'
import { ArrowUpRight, Hourglass, House, Layers, LockKeyhole, Plus } from 'lucide-react'
import { local } from './account'
import { bitcoin, counterStrike } from './glyphs'
import { demo } from './demo'
import { live } from './konto'
import { Mark } from './Mark'
import { crews, info } from './model'
import { clockParts, two } from './Signup'
import { close, season, useSeason, useSecondsTo } from './stage'
import { TERMS } from './terms'
import { TeamBust } from './Teams'
import { ChartBackdrop } from './components/ui/ChartBackdrop'
import './rules.css'
import { tr } from './lang'

// Zasady sezonu ma tylko tryb pokazowy.
const seasonFaq = () => [
  [
    tr('Jak zagrać w edycji 2027?'),
    tr(
      'Wybierz dwie spółki z GPW i dwie z rynków zagranicznych oraz team streamera. Możesz też zostawić miejsce puste. Skład ułożysz bez konta, ale do zatwierdzenia musisz je mieć. Załóż je przez Discord, Twitch, Kick lub YouTube i zatwierdź skład do 30 grudnia 2026. Gramy od pierwszej sesji 2027 roku, 4 stycznia, do końca grudnia.',
    ),
  ],
  [
    tr('Czy mogę zmienić skład po zatwierdzeniu?'),
    tr(
      'Tak, do końca 30 grudnia 2026. Do tego dnia możesz zmieniać spółki, dziką kartę i team, ile razy chcesz. Potem składy zamykają się na cały rok. Nicka i konta nie zmienisz.',
    ),
  ],
  [
    tr('Od jakiej ceny liczymy wynik?'),
    tr(
      'Od ceny otwarcia pierwszej sesji 2027 roku. 1 stycznia to święto, a 2 i 3 stycznia to weekend, więc giełdy ruszają w poniedziałek 4 stycznia. Każda spółka startuje od ceny otwarcia na swojej giełdzie i ta cena jest taka sama dla wszystkich: każdy, kto wybrał Intela, ma go po tej samej cenie. Nie ma znaczenia, kiedy zatwierdziłeś skład. Dzika karta bez sesji, na przykład kryptowaluta, startuje od stanu z 4 stycznia o 9:00.',
    ),
  ],
  [
    tr('Co oznacza wynik mojego składu?'),
    tr(
      'Każda z czterech pozycji ma na starcie 25% udziału. Liczymy średnią z czterech zmian procentowych od ceny startowej. Możesz zostawić puste pole: przez cały rok daje 0%. Celem jest pobicie S&P 500. Wykres porówna go też z innymi indeksami, od WIG20 po Nikkei 225.',
    ),
  ],
  [
    tr('Co się dzieje przy remisie?'),
    tr(
      'Gracze z takim samym wynikiem do dwóch miejsc po przecinku dzielą miejsce. Jeśli dwie osoby zajmują pierwsze miejsce, kolejna jest trzecia. W rankingu dzikich kart liczy się wyłącznie wynik karty.',
    ),
  ],
  [
    tr('Co mogę wybrać jako dziką kartę?'),
    tr(
      'Dowolny kruszec, kryptowalutę, konkretną kartę kolekcjonerską, skórkę CS2, spółkę spoza głównej listy lub cenę metra kwadratowego mieszkania. Dzika karta ma osobny ranking i nie zmienia wyniku czterech spółek.',
    ),
  ],
  [
    tr('Jak wygrywa team?'),
    tr(
      'W każdym miesiącu porównujemy średnie wyniki dziesięciu najlepszych osób z każdego teamu. Zwycięski team wskazuje cel charytatywny, na który organizator planuje przeznaczyć 1 000 zł. Najlepszy gracz tego teamu dostaje paczkę edukacyjną.',
    ),
  ],
  [
    tr('Czy streamerzy też grają?'),
    tr(
      'Tak. Każdy streamer wybiera własny skład i bierze udział tak jak pozostali gracze. Nicki streamerów są zastrzeżone, więc nikt inny ich nie użyje. W rankingu możesz wyświetlić samych streamerów.',
    ),
  ],
  [
    tr('Co czeka na zwycięzcę w grudniu?'),
    tr(
      'W grudniu kończy się ranking całoroczny. Organizator planuje dodatkową nagrodę specjalną. Szczegóły poznamy w trakcie edycji.',
    ),
  ],
  [
    tr('Jak działa konto na Bazarku?'),
    tr`Zakładasz je raz, przez Discord, Twitch, Kick lub YouTube, i grasz pod nickiem z tej platformy. Potem nie zmienisz platformy ani nie założysz drugiego konta. Po zalogowaniu masz własny panel ze składem, wynikiem i rywalami. Streamerzy wchodzą przez link wysłany na adres e-mail, który podali organizatorowi. ${tr(local)}`,
  ],
  [tr('Czy udział w grze wiąże się z kosztami?'), tr(info)],
]
const closedFaq = () => [
  [
    tr('Czy sezon 2027 się odbędzie?'),
    tr(
      'Nie na tej stronie. Nie ma tu terminów, wyników ani nagród. Bazarek 2.0 zostaje jako skończony projekt, a rozwija się dalej gra CFD.',
    ),
  ],
  [
    tr('Co mogę tu zrobić?'),
    tr(
      'Ułożyć skład z czterech spółek, dobrać dziką kartę i team, a potem zapisać kartę gracza jako obraz. Obejrzysz też notowania spółek z całego świata i zagrasz w CFD za fake money.',
    ),
  ],
  [
    tr('Czy mogę zmienić skład po zatwierdzeniu?'),
    tr(
      'Tak, kiedy chcesz i ile razy chcesz. Służy do tego „Zmień skład” w Twoim panelu. Nick i konto zostają.',
    ),
  ],
  [
    tr('Co mogę wybrać jako dziką kartę?'),
    tr(
      'Dowolny kruszec, kryptowalutę, konkretną kartę kolekcjonerską, skórkę CS2, spółkę spoza głównej listy lub cenę metra kwadratowego mieszkania.',
    ),
  ],
  [
    tr('Jak działa gra CFD?'),
    tr(
      'Zaczynasz z 10 000 $ na niby i handlujesz po prawdziwych kursach. Runda trwa miesiąc, a kto wyzeruje rachunek, wraca dopiero w następnej.',
    ),
  ],
  [
    tr('Jak działa konto na Bazarku?'),
    tr`Wybierasz Discord, Twitch, Kick lub YouTube i dostajesz własny panel. ${live ? tr('Pozostałe platformy możesz w nim podłączyć i wchodzić przez każdą z nich. ') : ''}${tr(local)}`,
  ],
  [tr('Czy to coś kosztuje?'), tr(info)],
]
const faq = season ? seasonFaq : closedFaq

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
const faces = demo ? crews.slice(0, 4) : ['Xntentacion', 'Patiro', 'Mokry Suchar', 'Nitro']
const steps = (): { tone: string; title: string; text: string; art: ReactNode }[] => [
  {
    tone: '#d0ff63',
    title: tr('Wybierz cztery spółki'),
    text: tr`Dwie z GPW i dwie ze świata. ${season ? tr('Każda waży 25% wyniku.') : tr('Każda waży 25% składu.')}`,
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
    title: tr('Dorzuć dziką kartę'),
    text: tr`Krypto, kruszec, mieszkanie, karta albo skin z CS2. ${season ? tr('Gra w osobnym rankingu.') : tr('To Twój piąty typ.')}`,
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
    title: tr('Wejdź do teamu'),
    text: season
      ? tr('Streamerzy też grają. Co miesiąc najlepszy team wskazuje cel charytatywny.')
      : demo
        ? tr('Dwanaście wymyślonych ekip do wyboru. Maskotka trafi na Twoją kartę.')
        : tr('Dwanaście ekip do wyboru. Twarz streamera trafi na Twoją kartę.'),
    art: (
      <span className="art-crew">
        {faces.map((team) => (
          <TeamBust key={team} team={team} />
        ))}
      </span>
    ),
  },
  {
    tone: '#ffa1d6',
    title: season ? tr('Zatwierdź do 30 grudnia') : tr('Zatwierdź i weź kartę'),
    text: season
      ? tr(
          'Do tego dnia możesz zmienić zdanie. Potem skład zostaje na cały rok, a wszyscy startują od tej samej ceny.',
        )
      : tr('Zapiszesz ją jako obraz i pokażesz innym. Skład zmienisz, kiedy chcesz.'),
    art: (
      <span className="art-lock">
        <b>{season ? tr('Do 30.12') : tr('Karta')}</b>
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
export function Countdown({ title = tr('Do końca zapisów'), to = close }: { title?: string; to?: number }) {
  const left = useSecondsTo(to)
  const parts = clockParts(left)
  if (!left)
    return <p className="rules-clock done">{to === close ? tr('Zapisy zamknięte') : tr('Gra trwa')}</p>
  return (
    <div className="rules-clock">
      <p>
        <Hourglass size={15} /> {title}
      </p>
      <div role="timer" aria-label={tr`${title}: ${parts[0].value} dni i ${parts[1].value} godz.`}>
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
          <h2>{tr('Zasady gry')}</h2>
          {stage !== 'before' && <Countdown />}
        </header>
        <ol className="rules-steps">
          {steps().map(({ tone, title, text, art }, i) => (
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
        {season && (
          <ol className="rules-season">
            <li>
              <small>{tr('do 30 grudnia 2026')}</small>
              <b>{tr('Zapisy i zmiany')}</b>
            </li>
            <li>
              <small>{tr('4 stycznia 2027')}</small>
              <b>{tr('Start gry')}</b>
            </li>
            <li>
              <small>{tr('co miesiąc')}</small>
              <b>{tr('Wygrywa jeden team')}</b>
            </li>
            <li>
              <small>{tr('31 grudnia 2027')}</small>
              <b>{tr('Finał i nagroda specjalna')}</b>
            </li>
          </ol>
        )}
        <div className="rules-faq">
          <ChartBackdrop seed={11} />
          <div>
            <h3>{tr('Masz pytanie?')}</h3>
            <p>
              {tr('Tu są odpowiedzi na te, które wracają najczęściej. Resztę ma')}{' '}
              <a href={TERMS}>{tr('regulamin')}</a>.
            </p>
            <button className="pill lime" onClick={play}>
              {label}
              <ArrowUpRight />
            </button>
          </div>
          <div>
            {faq().map(([q, a]) => (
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
