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
// Emotki globalne BetterTTV i te, które ma prawie każdy polski czat.
const bttv = {
  catJAM: '5f1b0186cf6d2144653d2970',
  monkaW: '59ca6551b27c823d5b1fd872',
  PepeLaugh: '59b73909b27c823d5b1f6052',
  OMEGALUL: '583089f4737a8e61abb0186b',
  Pepega: '5aca62163e290877a25481ad',
  peepoHappy: '5a16ee718c22a247ead62d4a',
  Sadge: '5e0fa9d40550d42106b8a489',
  POGGERS: '58ae8407ff7b7276f8e594f2',
  HYPERS: '5980af4e3a1ac5330e89dc76',
  pepeJAM: '5b77ac3af7bddc567b1d5fb2',
  GIGACHAD: '609431bc39b5010444d0cbdc',
  PauseChamp: '5cd6b08cf1dac14a18c4b61f',
  peepoClap: '5d38aaa592fc550c2d5996b8',
  ':tf:': '54fa8f1401e468494b85b537',
  CiGrip: '54fa8fce01e468494b85b53c',
  DatSauce: '54fa903b01e468494b85b53f',
  ForeverAlone: '54fa909b01e468494b85b542',
  GabeN: '54fa90ba01e468494b85b543',
  HailHelix: '54fa90f201e468494b85b545',
  ShoopDaWhoop: '54fa932201e468494b85b555',
  'M&Mjc': '54fab45f633595ca4c713abc',
  bttvNice: '54fab7d2633595ca4c713abf',
  WatChuSay: '54fa99b601e468494b85b55d',
  tehPoleCat: '566ca11a65dbbdab32ec0558',
  AngelThump: '566ca1a365dbbdab32ec055b',
  TaxiBro: '54fbefeb01abde735115de5b',
  BroBalt: '54fbf00a01abde735115de5c',
  CandianRage: '54fbf09c01abde735115de61',
  'D:': '55028cd2135896936880fdd7',
  VisLaud: '550352766f86a5b26c281ba2',
  KaRappa: '550b344bff8ecee922d2a3c1',
  FishMoley: '566ca00f65dbbdab32ec0544',
  Hhhehehe: '566ca02865dbbdab32ec0547',
  KKona: '566ca04265dbbdab32ec054a',
  PoleDoge: '566ca09365dbbdab32ec0555',
  sosGame: '553b48a21f145f087fc15ca6',
  CruW: '55471c2789d53f2d12781713',
  RarePepe: '555015b77676617e17dd2e8e',
  haHAA: '555981336ba1901877765555',
  FeelsBirthdayMan: '55b6524154eefd53777b2580',
  RonSmug: '55f324c47f08be9f0a63cce0',
  KappaCool: '560577560874de34757d2dc0',
  FeelsBadMan: '566c9fc265dbbdab32ec053b',
  bUrself: '566c9f3b65dbbdab32ec052e',
  ConcernDoge: '566c9f6365dbbdab32ec0532',
  FeelsGoodMan: '566c9fde65dbbdab32ec053e',
  FireSpeed: '566c9ff365dbbdab32ec0541',
  NaM: '566ca06065dbbdab32ec054e',
  SourPls: '566ca38765dbbdab32ec0560',
  FeelsSnowMan: '566dde0e65dbbdab32ec068f',
  FeelsSnowyMan: '566decae65dbbdab32ec0699',
  LuL: '567b00c61ddbe1786688a633',
  SaltyCorn: '56901914991f200c34ffa656',
  monkaS: '56e9f494fff3cc5c35e5287e',
  VapeNation: '56f5be00d48006ba34f530a4',
  ariW: '56fa09f18eff3b595e93ac26',
  notsquishY: '5709ab688eff3b595e93c595',
  FeelsAmazingMan: '5733ff12e72c3c0814233e20',
  DuckerZ: '573d38b50ffbf6cc5cc38dc9',
  FeelsPumpkinMan: '580e438942170bfd57189866',
  SqShy: '59cf182fcbe2693d59d7bf46',
  Wowee: '58d2e73058d8950a875ad027',
  WubTF: '5dc36a8db537d747e37ac187',
  cvR: '5e76d2ab8c0f5c3723a9a87d',
  cvL: '5e76d2d2d112fc372574d222',
  cvHazmat: '5e76d338d6581c3724c0f0b2',
  cvMask: '5e76d399d6581c3724c0f0b8',
  DogChamp: '5ffdf28dc96152314ad63960',
}
// Ruchome są ciężkie, więc przychodzą w mniejszym rozmiarze.
const heavy = ['catJAM', 'GIGACHAD', 'SourPls']
export const sets = { Twitch: Object.keys(twitch), Kick: Object.keys(kick), BTTV: Object.keys(bttv) }
export type EmoteSet = keyof typeof sets
const images = new Map([
  ...Object.entries(twitch).map(
    ([name, id]) => [name, 'https://static-cdn.jtvnw.net/emoticons/v2/' + id + '/default/dark/2.0'] as const,
  ),
  ...Object.entries(kick).map(
    ([name, id]) => [name, 'https://files.kick.com/emotes/' + id + '/fullsize'] as const,
  ),
  ...Object.entries(bttv).map(
    ([name, id]) =>
      [name, `https://cdn.betterttv.net/emote/${id}/${heavy.includes(name) ? 1 : 2}x.webp`] as const,
  ),
])
export const imageOf = (word: string) => images.get(word)
const tokens = new RegExp(
  '(@[\\p{L}\\p{N}_]+|(?<![\\p{L}\\p{N}_])(?:' +
    [...images.keys()].map((name) => name.replace(/[.*+?^$()[\]{}|\\]/g, '\\$&')).join('|') +
    ')(?![\\p{L}\\p{N}_]))',
  'gu',
)
export const partsOf = (text: string) => text.split(tokens)
