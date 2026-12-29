import { fold } from '../src/names'

// Wpis bez znaków, które odwracają tekst, udają pustkę albo wychodzą poza swój wiersz. Emoji zostają całe.
export function clean(text: unknown) {
  if (typeof text !== 'string') return ''
  return (
    text
      .slice(0, 4000)
      .normalize('NFC')
      // Łącznik i wybór wyglądu trzymają emoji w całości.
      .replace(/(?![\u200d\ufe0f])\p{Cf}/gu, '')
      .replace(/(?!\u200d)[\p{Cc}\p{Cs}\p{Co}\p{Cn}\p{Z}]+/gu, ' ')
      .replace(/((?!\ufe0f)\p{M}{2})((?!\ufe0f)\p{M})+/gu, '$1')
      .replace(/^[\s\u200d\ufe0f]+|[\s\u200d\ufe0f]+$/gu, (edge) => edge.replace(/[\s\u200d]+/g, ''))
  )
}

const ends =
  'pl|com|net|org|io|gg|tv|me|ly|eu|app|dev|xyz|info|ru|link|shop|online|site|store|live|club|vip|top|biz|cc|us|uk|de|page|pro|win|bet|casino|finance|trade|money'
// Adres z kropką, a z odstępem albo nawiasem przed nią także rozbity: „zysk . com”, „zysk(.)com”.
const links = new RegExp(
  String.raw`\bh(tt|xx)ps?\b\s*:|\bwww\s*\.|[\p{L}\d-](\.|[\s([{]+\.[\s)\]}]*)(${ends})(?![\p{L}\d-])`,
  'iu',
)
export const linked = (text: string) => links.test(text)

// Czat nie przepuszcza dwóch rzeczy: obelg za pochodzenie, orientację i namawiania do zrobienia sobie krzywdy oraz
// skrajnych wulgaryzmów. Lżejsze słowa („dupa”, „zajebiście”) zostają, a resztą zajmują się zgłoszenia i moderatorzy.
const twins: Record<string, string> = {
  ...{ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i', '€': 'e' },
  // Litery cyrylicy, które wyglądają jak nasze.
  ...{ а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', к: 'k', и: 'u', і: 'i', ј: 'j', в: 'w' },
}
const slurs =
  /(^| )(czarnuch|ciapat|ciapak|zydostw|parchat|pedalstw|cwel|ciot[aoy] |nigger|nigga|faggot|kike )|(^| )(zabij sie|powies sie|potnij sie|kys|kill yourself)( |$)/
// Przedrostki są wypisane, bo „podsłuchuje” też ma w środku to, czego szukamy, a „Jebaited” to emotka z Twitcha.
const before = '(?:(?:na|po|po?d|za|roz|wy|do|prze|przy|nad|od|ob|nie|matko|w|z|s|u|o)*)'
const filth = new RegExp(
  [
    'ku+r+[wv]|k[uo]rwa |qrw|sukinsyn|pierd[oa]l(?!y )|pizd|spizg|kutas|motherf|fu+ck|fck |blyat|pidor',
    `(?:^| )${before}(?:c?huj|ch[uo]j[aeiuoy ]|jeb(?!ait|el |sen|is[tc]))`,
    '(?:^| )(?:cip(?:a|e|y|ie|o|ka|ki|ke|ko|ek|sko|ska)|dziw(?:ka|ki|ke|ko|kami|kom|ce)|cunts?|whores?|pussy|wank(?:er|ers)?) ',
    '(?:^| )(?:wy|prze|po|z|za)?ruch(?:ac|a|am|asz|aja|al|ala|ali|anie|ania|any|ana|ajac|aj) ',
  ].join('|'),
)
const letters = (text: string) => ` ${text.replace(/[^a-z]+/g, ' ')} `
// To samo zdanie w kilku odczytaniach: z cyframi zamiast liter, z przeciąganymi literami i z literami rozstawionymi
// spacjami albo kropkami.
function readings(text: string) {
  const plain = fold(text.normalize('NFKD')),
    decoded = [...plain].map((c) => twins[c] ?? c).join('')
  return [letters(plain), letters(decoded)].map((line) =>
    line.replace(/(?<= )[a-z](?: [a-z])+(?= )/g, (spaced) => spaced.replaceAll(' ', '')),
  )
}
const squeeze = (line: string) => line.replace(/([a-z])\1+/g, '$1')
export const cruel = (text: string) =>
  readings(text).some((line) => slurs.test(line) || filth.test(line) || filth.test(squeeze(line)))
