import { bitcoin, counterStrike, ethereum } from '../../glyphs'

// Ikony wycinane w karcie. Każda rysuje się w polu 100 × 100.
// cut to dziura w karcie, keep to wysepka folii, która zostaje w środku dziury.
export type IconName = 'btc' | 'eth' | 'coin' | 'bars' | 'house' | 'cards' | 'cs' | 'penny'
type Pen = {
  cut: (path: string | Path2D) => void
  keep: (path: string | Path2D) => void
  line: (path: string | Path2D, width: number) => void // pasek folii wzdłuż ścieżki
  text: (value: string, x: number, y: number, size: number) => void
}
const from24 = (d: string) => {
  const path = new Path2D()
  path.addPath(new Path2D(d), new DOMMatrix().scale(100 / 24))
  return path
}
const round = (x: number, y: number, w: number, h: number, r: number, turn = 0) => {
  const path = new Path2D()
  const box = new Path2D()
  box.roundRect(x, y, w, h, r)
  path.addPath(
    box,
    new DOMMatrix().translate(50, 96).rotate(turn).translate(-50, -96), // wachlarz wokół dołu
  )
  return path
}
const star = (cx: number, cy: number, r: number) =>
  'M' +
  Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const q = i % 2 ? r * 0.42 : r
    return (cx + Math.cos(a) * q).toFixed(2) + ' ' + (cy + Math.sin(a) * q).toFixed(2)
  }).join('L') +
  'Z'
// Sztabka w rzucie z lekkiej góry: czoło, wierzch i bok rozdzielone paskami folii.
const bar = ({ cut, line }: Pen, x: number, y: number) => {
  cut(`M${x} ${y + 35}l6.500-27 8-7h24l8 7 6.500 27z`)
  line(`M${x + 6.5} ${y + 8}h40`, 2)
}
const disc = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0z`

export const icons: Record<IconName, (pen: Pen, word: string) => void> = {
  btc: ({ cut }) => cut(from24(bitcoin)),
  eth: ({ cut }) => cut(from24(ethereum)),
  coin: ({ cut, line, text }, word) => {
    cut(disc(50, 50, 49))
    line(disc(50, 50, 40.5), 2.4)
    text(word, 50, 50, word.length > 4 ? 22 : word.length > 3 ? 27 : 34)
  },
  bars: (pen) => {
    bar(pen, 23.5, 13)
    bar(pen, -4.5, 53)
    bar(pen, 51.5, 53)
    for (const [x, y] of [
      [50, 34],
      [22, 74],
      [78, 74],
    ])
      pen.keep(star(x, y, 7))
    // Błyski nad stosem
    for (const [x, y, r] of [
      [12, 24, 9],
      [88, 18, 7],
      [80, 34, 4.5],
    ])
      pen.cut(
        `M${x} ${y - r}q${r * 0.14} ${r * 0.86} ${r} ${r}q${-r * 0.86} ${r * 0.14} ${-r} ${r}q${-r * 0.14} ${-r * 0.86} ${-r} ${-r}q${r * 0.86} ${-r * 0.14} ${r} ${-r}z`,
      )
  },
  house: ({ cut, keep, line }) => {
    cut(
      'M50 5 3 46c-2.600 2.300-1 6 2.400 6H12v37c0 3.300 2.700 6 6 6h64c3.300 0 6-2.700 6-6V52h6.600c3.400 0 5-3.700 2.400-6L82 33V14c0-1.700-1.300-3-3-3h-7c-1.700 0-3 1.300-3 3v7.500z',
    )
    line('M9 50.500 50 15l41 35.500', 3)
    keep('M42 95V70c0-2.200 1.800-4 4-4h8c2.200 0 4 1.800 4 4v25z')
    keep('M22 60h11v11H22zM67 60h11v11H67zM44.500 41h11v11h-11z')
  },
  cards: ({ cut, keep, line }) => {
    for (const turn of [-21, 21, 0]) {
      const card = round(26, 8, 48, 70, 6, turn)
      // Najpierw margines folii wokół karty, potem sama karta, więc karty się nie zlewają.
      line(card, 7)
      keep(card)
      cut(card)
    }
    line(round(31, 13, 38, 60, 3), 1.6)
    keep(star(50, 43, 15))
  },
  cs: ({ cut }) => cut(from24(counterStrike)),
  penny: ({ cut, line, text }) => {
    cut(disc(50, 50, 49))
    line(disc(50, 50, 40.5), 2.4)
    text('1', 50, 40, 47)
    text('GROSZ', 50, 71, 15.5)
  },
}

export function engrave(
  x: CanvasRenderingContext2D,
  name: IconName,
  word: string,
  left: number,
  top: number,
  size: number,
) {
  const path = (p: string | Path2D) => (typeof p === 'string' ? new Path2D(p) : p)
  const hole = '#f00'
  const foil = '#000'
  x.save()
  x.translate(left, top)
  x.scale(size / 100, size / 100)
  x.globalCompositeOperation = 'source-over'
  x.lineJoin = x.lineCap = 'round'
  icons[name](
    {
      cut(p) {
        x.fillStyle = hole
        x.fill(path(p), 'evenodd')
      },
      keep(p) {
        x.fillStyle = foil
        x.fill(path(p))
      },
      line(p, width) {
        x.strokeStyle = foil
        x.lineWidth = width
        x.stroke(path(p))
      },
      text(value, cx, cy, px) {
        x.fillStyle = foil
        x.textAlign = 'center'
        x.textBaseline = 'alphabetic'
        x.font = `400 ${px}px Anton, Impact, sans-serif`
        x.fillText(value, cx, cy + x.measureText(value).actualBoundingBoxAscent / 2)
      },
    },
    word,
  )
  x.restore()
}
