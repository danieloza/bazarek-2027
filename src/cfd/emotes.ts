// Tylko ustalone identyfikatory globalnych emotek. Wpisy na serwerze pozostają tekstem.
const twitch = {
  Kappa: 25,
  cmonBruh: 84608,
  LUL: 425618,
  '4Head': 354,
  HeyGuys: 30259,
  WutFace: 28087,
  Jebaited: 114836,
  NotLikeThis: 58765,
}
const kick = {
  KEKW: 37226,
  Clap: 37218,
  AYAYA: 5756662,
  EZ: 5756668,
  beeBobble: 39251,
  Bwop: 37217,
  DonoWall: 5756666,
  catKISS: 4147900,
}
export const sets = { Twitch: Object.keys(twitch), Kick: Object.keys(kick) }
const images = new Map([
  ...Object.entries(twitch).map(
    ([name, id]) => [name, 'https://static-cdn.jtvnw.net/emoticons/v2/' + id + '/default/dark/2.0'] as const,
  ),
  ...Object.entries(kick).map(
    ([name, id]) => [name, 'https://files.kick.com/emotes/' + id + '/fullsize'] as const,
  ),
])
export const imageOf = (word: string) => images.get(word)
const tokens = new RegExp(
  '(@[\\p{L}\\p{N}_]+|(?<![\\p{L}\\p{N}_])(?:' + [...images.keys()].join('|') + ')(?![\\p{L}\\p{N}_]))',
  'gu',
)
export const partsOf = (text: string) => text.split(tokens)
