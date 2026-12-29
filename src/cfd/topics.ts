import { words } from '../lang'

// Sześć pojęć na okręgu, w tej samej kolejności co przedmioty w ring.ts.
// name i hint opisują sąsiadów na łukach, title i text przedmiot na wprost.
export const topics = words([
  {
    name: 'Kontrakt CFD',
    hint: 'zakład o ruch ceny',
    title: 'Zakład o ruch ceny',
    text: 'Nie kupujesz Bitcoina ani akcji. Obstawiasz, czy cena wzrośnie, czy spadnie, i dostajesz różnicę. Albo ją oddajesz.',
  },
  {
    name: 'Long i short',
    hint: 'w górę albo w dół',
    title: 'Long albo short',
    text: 'Long zarabia, gdy cena rośnie. Short zarabia, gdy cena spada. Kierunek wybierasz przed otwarciem pozycji.',
  },
  {
    name: 'Dźwignia',
    hint: 'mnoży zysk i stratę',
    title: 'Dźwignia mnoży wszystko',
    text: 'Przy ×100 ze 100 $ robi się pozycja za 10 000 $. Ruch ceny o 1% podwaja wkład albo zabiera go w całości.',
  },
  {
    name: 'Depozyt',
    hint: 'Twój wkład',
    title: 'Depozyt to Twój wkład',
    text: 'Tyle blokujesz pod jedną pozycję. Możesz też włożyć zysk z otwartych pozycji, ale wtedy grasz całym rachunkiem.',
  },
  {
    name: 'Margin call',
    hint: 'strata zjada wkład',
    title: 'Margin call kończy zabawę',
    text: 'Gdy strata zje depozyt, gra zamyka pozycję za Ciebie. Kto gra niezrealizowanym zyskiem, temu zamyka cały rachunek.',
  },
  {
    name: 'Ranking',
    hint: 'jeden zwycięzca',
    title: 'Wygrywa najlepszy zwrot',
    text: 'Liczy się stan rachunku na koniec miesiąca, dzielony przez pieniądze ze wszystkich podejść.',
  },
])
