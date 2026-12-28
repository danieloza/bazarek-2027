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

// Tylko to, czego nie da się powiedzieć w żartach. Resztą zajmują się zgłoszenia i moderatorzy.
const twins: Record<string, string> = {
  0: 'o',
  1: 'i',
  3: 'e',
  4: 'a',
  5: 's',
  7: 't',
  '@': 'a',
  $: 's',
  '!': 'i',
}
const stems =
  /(^| )(czarnuch|ciapat|ciapak|zydostw|parchat|pedalstw|cwel|nigger|nigga|faggot|kike )|(^| )(zabij sie|powies sie|potnij sie|kys|kill yourself)( |$)/
export const cruel = (text: string) =>
  stems.test(
    [...fold(text)]
      .map((c) => twins[c] ?? c)
      .join('')
      .replace(/[^a-z]+/g, ' ') + ' ',
  )
