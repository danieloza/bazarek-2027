import { getCatalog } from './catalog'
import { sheetUrl } from './Mark'
import { type Entry, percent } from './model'
import { months } from './simulation'
import { studioMark } from './Powered'
import { sample } from './stage'
import { teamPhoto, teamTone, mysteryPath } from './Teams'
import { tr } from './lang'
import { wildLabel } from './wild'

// Zmień na false, jeśli fotografie nie mogą trafić na udostępniane karty.
export const SHARE_PHOTOS = true
export type Result = { month: number; rank: number; value: number }
// Przed startem sezonu wyniku jeszcze nie ma, jest sam skład.
export type CardData = { entry: Entry; result?: Result }

async function picture(src: string) {
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}
export function imageName(nick: string) {
  const safe = nick
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70)
  return `bazarek-2027-${safe || 'gracz'}.png`
}
async function loadAssets(entry: Entry) {
  const src = SHARE_PHOTOS && teamPhoto(entry.team)
  const [catalog, photo, anton, body] = await Promise.all([
    getCatalog(),
    src ? picture(src) : null,
    document.fonts.load('400 120px Anton', 'BAZAREK ŁÓDŹ ' + entry.nick),
    document.fonts.load('750 40px "Manrope Variable"', `Zażółć ${entry.team}` + entry.wild),
  ])
  await document.fonts.ready
  if (!anton.length || !body.length) throw Error('Brak kroju pisma')
  const sheets = new Map<string, Promise<HTMLImageElement>>()
  const marks = await Promise.all(
    entry.picks.map(async (stock) => {
      if (!stock.symbol) return null
      const icon = catalog.icons.get(stock.country + ':' + stock.symbol)
      const url = icon === undefined ? undefined : sheetUrl(Math.floor(icon / 16))
      if (icon === undefined || !url) throw Error('Brak logo')
      if (!sheets.has(url)) sheets.set(url, picture(url))
      return { img: (await sheets.get(url))!, icon }
    }),
  )
  return { photo, marks }
}
const ink = '#101015',
  white = '#faf9ff'
export async function cardImage({ entry, result }: CardData, tall: boolean) {
  const { photo, marks } = await loadAssets(entry)
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  const h = (canvas.height = tall ? 1920 : 1350)
  const c = canvas.getContext('2d')!
  const color = teamTone(entry.team)
  const panel = h - 460
  function box(x: number, y: number, w: number, h: number, r: number, fill: string) {
    c.fillStyle = fill
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fill()
  }
  function text(
    s: string,
    x: number,
    y: number,
    size: number,
    width: number,
    fill = ink,
    display = false,
    center = false,
  ) {
    c.fillStyle = fill
    c.textAlign = center ? 'center' : 'left'
    c.textBaseline = 'middle'
    const font = (n: number) => (display ? `400 ${n}px Anton` : `750 ${n}px "Manrope Variable"`)
    c.font = font(size)
    const measured = c.measureText(s).width
    if (measured > width) c.font = font(Math.max(20, Math.floor((size * width) / measured)))
    c.fillText(s, x, y, width)
  }
  box(0, 0, 1080, h, 0, ink)
  const sheen = c.createLinearGradient(0, 0, 1080, panel)
  sheen.addColorStop(0, white)
  sheen.addColorStop(0.33, color)
  sheen.addColorStop(0.78, color)
  sheen.addColorStop(1, '#faf9ff')
  c.fillStyle = sheen
  c.fillRect(0, 0, 1080, panel)
  c.save()
  c.globalAlpha = 0.16
  for (const [i, n] of [245, 330, 170, 260, 480, 610, 440, 550, 760, 580, 480, 650, 840].entries()) {
    const x = i * 93 - 28,
      y = panel - n * (tall ? 1.32 : 0.78)
    box(x, y, 58, panel - y + 14, 12, white)
    box(x + 25, y - 77, 8, 90, 4, white)
  }
  c.restore()
  // Znak Bazarka i numer edycji.
  c.save()
  c.translate(62, 56)
  c.scale(1.46, 1.46)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.lineWidth = 5.6
  c.strokeStyle = ink
  c.stroke(new Path2D('M4 26 16 11l8 10L38 4m-13 1 13-1-.5 13'))
  c.restore()
  text(tr('Bazarek'), 139, 80, 54, 300)
  text('2027', 971, 80, 48, 150, ink, true, true)
  box(60, 137, 960, 3, 1, ink)
  text(entry.nick, 57, tall ? 283 : 256, tall ? 184 : 148, 965, ink, true)
  // Popiersie zawsze zachowuje proporcje.
  if (photo) {
    const scale = Math.min(
      (tall ? 1000 : 838) / photo.naturalWidth,
      (tall ? 1030 : 555) / photo.naturalHeight,
    )
    const w = photo.naturalWidth * scale,
      ph = photo.naturalHeight * scale
    const cx = tall ? 735 : 794
    c.drawImage(photo, cx - w / 2, panel - ph, w, ph)
  } else {
    c.save()
    c.translate(tall ? 370 : 513, panel - (tall ? 725 : 530))
    c.scale(tall ? 7.3 : 5.35, tall ? 7.3 : 5.35)
    c.fillStyle = ink
    c.fill(new Path2D(mysteryPath))
    text('?', 50, 34, 40, 40, color, true, true)
    c.restore()
  }
  const band = tall ? 437 : 376
  const team = entry.streamer ? tr('Kapitan ekipy') : tr`Team ${entry.team}`
  box(60, band, 463, 69, 34, ink)
  text(team, 292, band + 34, 32, 418, white, false, true)
  const y = panel - (tall ? 532 : 319)
  if (result) {
    box(0, y - 58, 528, tall ? 455 : 326, 28, ink)
    box(0, y - 58, 89, tall ? 455 : 326, 0, ink)
    text(months[result.month - 1] + ' 2027', 58, y + 4, 38, 426, white)
    text(percent(result.value), 55, y + (tall ? 151 : 107), tall ? 146 : 123, 427, color, true)
    text(tr`Miejsce #${result.rank}`, 58, y + (tall ? 299 : 212), 47, 421, white)
  } else {
    text(tr('MÓJ'), 55, y + (tall ? 40 : 32), tall ? 174 : 150, 397, ink, true)
    text(tr('SKŁAD'), 55, y + (tall ? 237 : 189), tall ? 176 : 150, 443, ink, true)
  }
  box(0, panel, 1080, 460, 0, ink)
  for (const [i, mark] of marks.entries()) {
    const x = 180 + i * 240
    text(i < 2 ? 'GPW' : tr('ŚWIAT'), x, panel + 47, 25, 200, '#c7c6d6', false, true)
    if (mark) {
      box(x - 56, h - 374, 112, 112, 28, white)
      const { img, icon } = mark,
        w = img.naturalWidth / 4,
        hh = img.naturalHeight / 4
      c.save()
      c.beginPath()
      c.roundRect(x - 56, h - 374, 112, 112, 28)
      c.clip()
      c.drawImage(img, (icon % 4) * w, (Math.floor(icon / 4) % 4) * hh, w, hh, x - 56, h - 374, 112, 112)
      c.restore()
    } else {
      c.save()
      c.strokeStyle = '#7d7a8c'
      c.lineWidth = 4
      c.setLineDash([13, 11])
      c.beginPath()
      c.roundRect(x - 54, h - 372, 108, 108, 26)
      c.stroke()
      c.restore()
    }
    text(entry.picks[i].symbol || tr('Puste'), x, h - 204, 46, 213, white, true, true)
  }
  box(60, h - 152, 960, 2, 1, '#54545f')
  text(
    entry.wild ? tr`Dzika karta · ${wildLabel(entry.wild)}` : tr('Bez dzikiej karty'),
    60,
    h - 78,
    34,
    result && sample ? 650 : 610,
    color,
  )
  if (result && sample) {
    box(756, h - 116, 264, 75, 37, color)
    text(tr('Symulacja'), 888, h - 79, 39, 236, ink, false, true)
  } else {
    text('powered by', 716, h - 78, 23, 128, '#c7c6d6')
    c.save()
    c.translate(849, h - 93)
    c.scale(0.93, 0.93)
    c.fillStyle = '#bd94ff'
    c.fill(new Path2D(studioMark))
    c.restore()
    text('DANIELOZA', 896, h - 78, 33, 124, white, true)
  }
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('PNG'))), 'image/png'),
  )
  return new File([blob], imageName(entry.nick), { type: 'image/png' })
}
