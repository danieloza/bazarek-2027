import { imageName } from '../cardImage'
import { percent } from '../model'
import { studioMark } from '../Powered'
import { share } from './format'
import type { Summary } from './summary'
import { START } from './ledger'
import { tr } from '../lang'

export type ResultData = {
  nick: string
  summary: Summary
  value: number
  result: number
  month: string
  year: string
  // Których rywali z rynku gracz wyprzedza.
  beaten: string[]
}
const ink = '#101015',
  white = '#faf9ff'
// Karta wyniku z gry CFD: 1:1 do posta albo 9:16 na relację. Krzywa rachunku jest horyzontem całego obrazka.
export async function resultImage(data: ResultData, tall: boolean) {
  const { nick, summary, result, month, year, beaten } = data
  const [anton, body] = await Promise.all([
    document.fonts.load('400 120px Anton', tr('WYNIK ') + nick),
    document.fonts.load('750 40px "Manrope Variable"', 'Zażółć ' + nick),
  ])
  if (!anton.length || !body.length) throw Error('Brak kroju pisma')
  const canvas = document.createElement('canvas'),
    w = (canvas.width = 1080),
    h = (canvas.height = tall ? 1920 : 1080),
    c = canvas.getContext('2d')!
  const text = (
    s: string,
    x: number,
    y: number,
    size: number,
    width: number,
    fill: string,
    display = false,
    align: CanvasTextAlign = 'left',
  ) => {
    const font = (n: number) => (display ? `400 ${n}px Anton` : `750 ${n}px "Manrope Variable"`)
    c.fillStyle = fill
    c.textAlign = align
    c.textBaseline = 'middle'
    c.font = font(size)
    const wide = c.measureText(s).width
    if (wide > width) c.font = font(Math.max(20, Math.floor((size * width) / wide)))
    c.fillText(s, x, y, width)
  }
  // Limonka na zysku, róż na stracie, lila, gdy wynik stoi na zerze.
  const flat = Math.abs(result) < 0.005,
    color = flat ? '#d3c8ff' : result > 0 ? '#d0ff63' : '#ffa1d6'
  c.fillStyle = color
  c.fillRect(0, 0, w, h)

  const top = tall ? 210 : 84
  c.save()
  c.translate(62, top - 24)
  c.scale(1.46, 1.46)
  Object.assign(c, { lineJoin: 'round', lineCap: 'round', lineWidth: 5.6, strokeStyle: ink })
  c.stroke(new Path2D('M4 26 16 11l8 10L38 4m-13 1 13-1-.5 13'))
  c.restore()
  text(tr('Gra CFD'), 139, top, 50, 300, ink)
  text(`${month} ${year}`, w - 60, top, 40, 420, ink, false, 'right')
  const name = tall ? 380 : 198
  text(nick, 57, name, tall ? 124 : 92, 966, ink, true)
  text(percent(result), 52, name + (tall ? 270 : 200), tall ? 330 : 240, 976, ink, true)

  // Krzywa rachunku i wszystko pod nią.
  const { curve } = summary,
    values = curve.map(({ value }) => value),
    high = Math.max(START, ...values),
    low = Math.min(START, ...values),
    from = tall ? 890 : 555,
    to = tall ? 1270 : 722
  const y = (value: number) => (high === low ? (from + to) / 2 : from + (1 - (value - low) / (high - low)) * (to - from)),
    x = (i: number) => (i / (curve.length - 1)) * w
  c.beginPath()
  c.moveTo(0, h)
  curve.forEach(({ value }, i) => c.lineTo(x(i), y(value)))
  c.lineTo(w, h)
  c.fillStyle = ink
  c.fill()
  // Od jakiej kwoty zaczynał. Widać ją tylko tam, gdzie leży pod krzywą.
  c.save()
  c.clip()
  c.strokeStyle = color
  c.globalAlpha = 0.55
  c.lineWidth = 3
  c.setLineDash([4, 14])
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(0, y(START))
  c.lineTo(w, y(START))
  c.stroke()
  c.restore()

  const facts = [
    [String(summary.count), summary.count === 1 ? tr('pozycja') : tr('pozycji')],
    [summary.rate === undefined ? '–' : share(summary.rate, 0), tr('na plusie')],
    [share(summary.drop, 1), tr('największy spadek')],
  ]
  const row = tall ? 1425 : 808
  facts.forEach(([value, name], i) => {
    const at = 60 + i * 330
    text(value, at, row, tall ? 96 : 78, 300, white, true)
    text(name, at, row + (tall ? 78 : 62), 30, 300, '#c7c6d6')
  })
  const lines = [
    summary.tries > 1 ? tr`${summary.tries}. podejście, wynik liczony od wszystkich` : '',
    beaten.length ? tr`Lepiej niż ${beaten.slice(0, 2).join(tr(' i '))}` : '',
  ].filter(Boolean)
  lines.slice(0, tall ? 2 : 1).forEach((line, i) => text(line, 60, (tall ? 1600 : 940) + i * 52, 32, 960, color))
  c.fillStyle = '#54545f'
  c.fillRect(60, h - (tall ? 200 : 96), 960, 2)
  const foot = h - (tall ? 145 : 48)
  text(tr('Fake money, prawdziwe kursy'), 60, foot, 30, 560, white)
  text('powered by', 742, foot, 22, 120, '#c7c6d6')
  c.save()
  c.translate(866, foot - 14)
  c.scale(0.88, 0.88)
  c.fillStyle = '#bd94ff'
  c.fill(new Path2D(studioMark))
  c.restore()
  text('DANIELOZA', 910, foot, 30, 112, white, true)

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('PNG'))), 'image/png'),
  )
  return new File([blob], imageName(nick).replace('bazarek-2027-', 'cfd-'), { type: 'image/png' })
}
