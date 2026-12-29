import { program, shape, sheet, solid, texture } from './gl'
import {
  add,
  clamp,
  cross,
  lerp,
  look,
  model,
  perspective,
  project,
  scale,
  smooth,
  sub,
  times,
  unit,
  type Vec3,
} from './math'
import { INK, LAYOUT, LILAC, LIME, mesh, PAPER, PINK, type Art, type Color } from './mesh'
import { tr } from '../lang'

// Druga część animacji: sześć pojęć stoi na okręgu, a wokół środkowego rysuje się świetlna linia.
// Jednostką jest piksel kadru 1440 × 728, środek kadru to zero. Rozmiary i promienie pochodzą z pliku wzorcowego.
export const COUNT = 6
export const STEP = (2 * Math.PI) / COUNT
const GROUND = -266
const NIGHT: Color = [0.05, 0.038, 0.13]

export type Frame = {
  w: number
  h: number
  // Ile pikseli ekranu ma piksel kadru i gdzie kadr się zaczyna.
  ru: number
  ox: number
  oy: number
  small: boolean
}
export type State = {
  // Obrót całego okręgu.
  offset: number
  // Postęp zmiany przedmiotu od 0 do 1. W połowie drogi przedmioty stoją bokiem.
  turn: number
  // Jak nisko okrąg czeka pod kadrem, od 0 do 1.
  sunk: number
  light: number
  // Widoczny odcinek linii.
  lo: number
  hi: number
  time: number
}

const PHONE = new Path2D(
  'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z',
)
function prints() {
  const { canvas, g } = sheet(2048, 1024)
  const art: Record<string, Art> = {}
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const cell = (name: string, x: number, y: number, w: number, h: number, draw: () => void) => {
    g.save()
    g.beginPath()
    g.rect(x, y, w, h)
    g.clip()
    g.translate(x + w / 2, y + h / 2)
    draw()
    g.restore()
    art[name] = [x / 2048, y / 1024, (x + w) / 2048, (y + h) / 1024]
  }
  const word = (text: string, size: number, color = '#101015', x = 0, y = 0) => {
    g.fillStyle = color
    g.font = `400 ${size}px Anton`
    // Wersaliki Antona siedzą wyżej niż środek linii.
    g.fillText(text, x, y + size * 0.06)
  }
  cell('cfd', 0, 0, 640, 640, () => {
    g.strokeStyle = '#101015'
    g.lineWidth = 7
    for (const r of [292, 218]) {
      g.beginPath()
      g.arc(0, 0, r, 0, 7)
      g.stroke()
    }
    word('CFD', 214)
    g.font = '400 47px Anton'
    const around = tr('KONTRAKT NA RÓŻNICĘ KURSU  ✦  ')
    for (let i = 0; i < around.length * 2; i++) {
      g.save()
      g.rotate((i / (around.length * 2)) * 2 * Math.PI)
      g.fillText(around[i % around.length], 0, -252)
      g.restore()
    }
  })
  cell('long', 660, 0, 150, 420, () => {
    g.rotate(-Math.PI / 2)
    word('LONG', 142)
  })
  cell('short', 830, 0, 150, 420, () => {
    g.rotate(Math.PI / 2)
    word('SHORT', 142)
  })
  cell('times', 1000, 0, 420, 420, () => word('×100', 214))
  cell('deposit', 1000, 440, 480, 120, () => word(tr('DEPOZYT'), 94))
  for (const n of [1, 2, 3]) cell(`place${n}`, 200 * (n - 1), 700, 180, 260, () => word('' + n, 200))
  cell('call', 1500, 0, 500, 990, () => {
    g.fillStyle = '#17131f'
    g.fillRect(-250, -495, 500, 990)
    g.fillStyle = '#ffa1d6'
    g.beginPath()
    g.arc(0, -300, 78, 0, 7)
    g.fill()
    // Awatar brokera: świeca, która leci w dół.
    g.fillStyle = '#17131f'
    g.fillRect(-4, -352, 8, 104)
    g.fillRect(-22, -330, 44, 60)
    word('MARGIN', 142, '#ffa1d6', 0, -120)
    word('CALL', 142, '#ffa1d6', 0, 40)
    g.fillStyle = '#d9d5ea'
    g.font = '600 42px "Manrope Variable"'
    g.fillText(tr('Dzwoni broker'), 0, 168)
    for (const [x, color, turn] of [
      [-112, '#ffa1d6', 2.36],
      [112, '#d0ff63', 0],
    ] as const) {
      g.fillStyle = color
      g.beginPath()
      g.arc(x, 330, 70, 0, 7)
      g.fill()
      g.save()
      g.translate(x, 330)
      g.rotate(turn)
      g.scale(2.7, 2.7)
      g.translate(-12, -12)
      g.fillStyle = '#17131f'
      g.fill(PHONE)
      g.restore()
    }
  })
  return { canvas, art }
}

// Obrót na płaszczyźnie ekranu wokół punktu (x, y). Bryły w środku liczą swoje położenie od niego.
const lean =
  (angle: number, x: number, y: number) =>
  (p: Vec3): Vec3 => [
    x + p[0] * Math.cos(angle) - p[1] * Math.sin(angle),
    y + p[0] * Math.sin(angle) + p[1] * Math.cos(angle),
    p[2],
  ]
type Mesh = ReturnType<typeof mesh>
const objects: ((m: Mesh, art: Record<string, Art>) => void)[] = [
  // Moneta z nazwą i rozwinięciem skrótu.
  (m, { cfd }) => {
    m.box([0, 20, 0], [250, 40, 150], INK, { cut: 0.22 })
    m.coin([0, 236, 0], 204, 54, LIME, { stands: true, art: cfd, sides: 84 })
  },
  // Strzałki long i short.
  (m, { long, short }) => {
    m.box([0, 12, 0], [350, 24, 150], INK, { cut: 0.3 })
    const arrow = (color: Color, art: Art) => {
      m.box([0, 118, 0], [92, 236, 92], color, { cut: 0.08 })
      m.prism(
        [
          [-102, 232],
          [102, 232],
          [0, 420],
        ],
        92,
        color,
      )
      return art
    }
    m.place(
      ([x, y, z]) => [x - 80, y + 24, z],
      () => {
        arrow(LIME, long)
        m.box([0, 122, 46.4], [78, 218, 1], LIME, { cut: 0, art: long })
      },
    )
    m.place(
      ([x, y, z]) => [x + 80, 448 - y, z],
      () => void arrow(PINK, short),
    )
    m.box([80, 326, 46.4], [78, 218, 1], PINK, { cut: 0, art: short })
  },
  // Prawdziwa dźwignia: dwie monety podnoszą sześcian ×100.
  (m, { times: load }) => {
    m.place(
      ([x, y, z]) => [x + 20, y, z],
      () =>
        m.prism(
          [
            [-88, 0],
            [88, 0],
            [0, 158],
          ],
          140,
          INK,
        ),
    )
    m.place(lean(0.21, 20, 158), () => {
      m.box([-32, 14, 0], [430, 28, 130], LILAC, { cut: 0.2 })
      m.box([82, 122, 0], [188, 188, 170], LIME, { cut: 0.07, art: load })
      for (const i of [0, 1]) m.coin([-192 + i * 5, 39 + i * 23, 0], 48, 22, PINK, { sides: 40 })
    })
  },
  // Sejf na depozyt.
  (m, { deposit }) => {
    for (const x of [-112, 112]) m.box([x, 14, 0], [70, 28, 190], INK)
    m.box([0, 196, 0], [344, 336, 236], NIGHT, { cut: 0.06 })
    m.box([0, 196, 121], [286, 278, 18], LILAC, { cut: 0.3 })
    for (const y of [282, 110]) m.box([-152, y, 122], [22, 56, 26], INK, { cut: 0.2 })
    m.coin([0, 226, 142], 72, 30, PAPER, { stands: true, sides: 40 })
    for (const i of [0, 1, 2]) {
      m.place(lean((i * 2 * Math.PI) / 3 + 0.3, 0, 226), () =>
        m.box([0, 44, 166], [15, 104, 15], INK, { cut: 0.25 }),
      )
    }
    m.coin([0, 226, 166], 20, 26, INK, { stands: true, sides: 24 })
    m.box([0, 100, 130.4], [196, 49, 1], LILAC, { cut: 0, art: deposit })
    for (const i of [0, 1, 2]) m.coin([74 + (i % 2) * 7, 376 + i * 25, 10], 62, 24, LIME, { sides: 44 })
  },
  // Telefon, na który dzwoni margin call.
  (m, { call }) => {
    m.box([0, 14, 0], [230, 28, 150], INK, { cut: 0.3 })
    m.place(lean(-0.09, 0, 24), () => {
      m.box([0, 218, 0], [232, 436, 34], NIGHT, { cut: 0.42 })
      m.box([0, 218, 17.6], [208, 412, 1], INK, { cut: 0, art: call })
      for (const side of [-1, 1])
        for (const i of [0, 1, 2]) {
          const tall = [62, 98, 62][i]
          m.box([side * (152 + (i === 1 ? 14 : 0)), 330 - i * 92, 0], [15, tall, 20], PINK, { cut: 0.3 })
        }
    })
  },
  // Podium ze świec.
  (m, { place1, place2, place3 }) => {
    const step = (x: number, tall: number, color: Color, art: Art) => {
      m.box([x, tall / 2, 0], [124, tall, 150], color, { cut: 0.08 })
      m.box([x, Math.min(tall - 76, 232), 75.4], [72, 104, 1], color, { cut: 0, art })
    }
    step(-128, 226, LILAC, place2)
    step(0, 322, LIME, place1)
    step(128, 160, PINK, place3)
    for (const [x, y] of [
      [-128, 250],
      [128, 184],
    ])
      m.box([x, y, 0], [11, 56, 11], INK, { cut: 0 })
    // Korona.
    m.box([0, 336, 0], [112, 28, 70], PAPER, { cut: 0.1 })
    for (const [x, tall] of [
      [-38, 58],
      [0, 80],
      [38, 58],
    ])
      m.place(
        ([a, b, c]) => [a + x, b + 348, c],
        () =>
          m.prism(
            [
              [-20, 0],
              [20, 0],
              [x * 0.45, tall],
            ],
            60,
            PAPER,
          ),
      )
  },
]

// Linia wchodzi z lewej, chowa się za środkowym przedmiotem, obiega go z przodu i wychodzi w prawo.
// Z tyłu nigdzie nie zawraca, więc nie widać przerwy nawet za wąskim przedmiotem. Końce biegną za bocznymi
// przedmiotami, żeby nie przekreślały ich napisów.
function orbit() {
  const points: Vec3[] = [
    [-1400, 92, -1000],
    [-900, 86, -880],
    [-560, 78, -800],
    [-360, 64, -700],
  ]
  for (let i = 0; i <= 74; i++) {
    const a = Math.PI * lerp(-0.72, 1.6, i / 74)
    const x = 285 * Math.cos(a) * Math.cos(-0.2),
      y = 285 * Math.cos(a) * Math.sin(-0.2),
      z = 200 * Math.sin(a)
    points.push([
      x - 30,
      y * Math.cos(0.98) - z * Math.sin(0.98) - 112 + lerp(9, -9, i / 74),
      y * Math.sin(0.98) + z * Math.cos(0.98),
    ])
  }
  points.push([215, 14, -130], [370, -2, -700], [560, -34, -800], [900, -120, -880], [1400, -240, -1000])
  // Krzywa Catmulla-Roma w wersji dośrodkowej, bez pętelek przy gęstych punktach.
  const dense: Vec3[] = []
  const n = points.length - 1
  for (let i = 0; i < n; i++) {
    const b = points[i],
      c = points[i + 1],
      a = i ? points[i - 1] : sub(scale(b, 2), c),
      d = i < n - 1 ? points[i + 2] : sub(scale(c, 2), b)
    const gap = (p: Vec3, q: Vec3) => Math.sqrt(Math.hypot(...sub(p, q)))
    const [u, v, w] = [gap(a, b), gap(b, c), gap(c, d)]
    for (let k = 0; k < 24; k++) {
      const t = k / 24
      dense.push(
        [0, 1, 2].map((j) => {
          const from = ((b[j] - a[j]) / u - (c[j] - a[j]) / (u + v) + (c[j] - b[j]) / v) * v,
            to = ((c[j] - b[j]) / v - (d[j] - b[j]) / (v + w) + (d[j] - c[j]) / w) * v
          return (
            (2 * t ** 3 - 3 * t ** 2 + 1) * b[j] +
            (t ** 3 - 2 * t ** 2 + t) * from +
            (-2 * t ** 3 + 3 * t ** 2) * c[j] +
            (t ** 3 - t ** 2) * to
          )
        }) as Vec3,
      )
    }
  }
  dense.push(points[n])
  // Równe odstępy, żeby światło biegło ze stałą prędkością.
  const length = [0]
  for (let i = 1; i < dense.length; i++)
    length.push(length[i - 1] + Math.hypot(...sub(dense[i], dense[i - 1])))
  const total = length[length.length - 1]
  let at = 0
  return Array.from({ length: 701 }, (_, i) => {
    const goal = (i / 700) * total
    while (at < dense.length - 2 && length[at + 1] < goal) at++
    const k = clamp((goal - length[at]) / (length[at + 1] - length[at] || 1))
    return add(dense[at], scale(sub(dense[at + 1], dense[at]), k))
  })
}
function tube(path: Vec3[], sides = 10) {
  const out: number[] = []
  let side: Vec3 = [0, 1, 0]
  const rings = path.map((p, i) => {
    const ahead = unit(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(0, i - 1)]))
    const other = unit(cross(ahead, side))
    side = cross(other, ahead)
    return Array.from({ length: sides + 1 }, (_, k) => {
      const t = (k / sides) * 2 * Math.PI
      return [...p, ...add(scale(side, Math.cos(t)), scale(other, Math.sin(t))), i / (path.length - 1)]
    })
  })
  for (let i = 1; i < rings.length; i++)
    for (let k = 0; k < sides; k++) {
      const [a, b, c, d] = [rings[i - 1][k], rings[i - 1][k + 1], rings[i][k], rings[i][k + 1]]
      out.push(...a, ...b, ...c, ...b, ...d, ...c)
    }
  return new Float32Array(out)
}
// Trzy warstwy linii: grubość, kolor i krycie.
const GLOW = [
  [2.6, [1, 1, 0.94], 1],
  [6, [0.72, 0.98, 0.2], 0.55],
  [13, [0.62, 0.9, 0.1], 0.2],
] as const

const linear = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as Vec3
export const DIM = '#b3abd6'
export const BRIGHT = '#dcd8f4'

function camera({ w, h, ru, ox, oy }: Frame) {
  const far = h / ru / 2 / Math.tan((12 * Math.PI) / 180),
    x = (w / 2 - ox) / ru - 720,
    y = 364 - (h / 2 - oy) / ru,
    eye: Vec3 = [x, y + 40, far]
  return { eye, PV: times(perspective(24, w / h, 10, 20000), look(eye, [x, y, 0])) }
}
// Środek przedmiotu na wprost, w pikselach ekranu. Tu otwiera się koło.
export function middle(frame: Frame): [number, number] {
  const [x, y] = project(camera(frame).PV, [0, GROUND + 235, 0])
  return [(x * 0.5 + 0.5) * frame.w, (0.5 - y * 0.5) * frame.h]
}

export function ring(gl: WebGL2RenderingContext) {
  const { canvas, art } = prints()
  texture(gl, 0, canvas)
  const body = solid(gl)
  const items = objects.map((build) => {
    const m = mesh()
    build(m, art)
    return shape(gl, m.data(), LAYOUT)
  })
  // Drobiazgi przy bocznych przedmiotach: dwie monety z lewej, świeca z prawej.
  const small = [
    (m: Mesh) => {
      m.coin([50, 13, 330], 58, 26, LIME, { sides: 44 })
      m.coin([232, 13, 272], 58, 26, PINK, { sides: 44 })
      m.coin([226, 38, 266], 58, 24, PINK, { sides: 44 })
    },
    (m: Mesh) => {
      m.box([171, 62, 250], [9, 124, 9], INK, { cut: 0 })
      m.box([171, 58, 250], [46, 74, 46], LIME)
    },
  ].map((build) => {
    const m = mesh()
    build(m)
    return shape(gl, m.data(), LAYOUT)
  })
  // Drobiazgi w powietrzu: dwie świece i moneta tuż przed kamerą, która wychodzi nieostra.
  const flying = [
    (m: Mesh) => {
      m.box([0, 0, 0], [7, 108, 7], INK, { cut: 0 })
      m.box([0, 4, 0], [36, 60, 36], LIME)
    },
    (m: Mesh) => {
      m.box([0, 0, 0], [6, 88, 6], INK, { cut: 0 })
      m.box([0, -4, 0], [30, 48, 30], PINK)
    },
    (m: Mesh) => void m.coin([0, 0, 0], 46, 20, LIME, { stands: true, sides: 44 }),
  ].map((build) => {
    const m = mesh()
    build(m)
    return shape(gl, m.data(), LAYOUT)
  })
  const line = program(
    gl,
    `layout(location=0) in vec3 a;layout(location=1) in vec3 b;layout(location=2) in float c;
    uniform mat4 uPV;uniform float uR;out float U;void main(){U=c;gl_Position=uPV*vec4(a+b*uR,1.);}`,
    `in float U;uniform vec3 uColor,uPart;uniform float uOp;out vec4 O;
    void main(){
      float lo=uPart.x,hi=uPart.y;
      float vis=smoothstep(lo,lo+.02,U)*(1.-smoothstep(hi-.004,hi,U));
      float ends=smoothstep(0.,.07,U)*(1.-smoothstep(.9,1.,U));
      float flow=.62+.38*pow(.5+.5*sin((U*3.-uPart.z*.32)*6.2832),5.);
      float head=(hi>.002&&hi<.998)?exp(-pow((hi-U)*70.,2.))*step(U,hi+.01):0.;
      float A=clamp(uOp*(vis*ends*flow+head*1.6),0.,1.);
      O=vec4(min(uColor+head*.4,1.)*A,A);}`,
  )
  const wire = shape(gl, tube(orbit()), [3, 3, 1])
  const shade = program(
    gl,
    `layout(location=0) in vec2 a;uniform mat4 uPV;uniform vec4 uAt;out vec2 T;
    void main(){T=a;gl_Position=uPV*vec4(uAt.x+a.x*uAt.w,uAt.y,uAt.z+a.y*uAt.w*.62,1.);}`,
    `in vec2 T;uniform float uOp;out vec4 O;
    void main(){float A=pow(max(0.,1.-length(T)),1.6)*uOp;O=vec4(vec3(.09,.06,.2)*A,A);}`,
  )
  const floor = shape(gl, new Float32Array([-1, -1, 1, -1, -1, 1, 1, -1, 1, 1, -1, 1]), [2])

  return function draw(frame: Frame, { offset, turn, sunk, light, lo, hi, time }: State) {
    const { eye, PV } = camera(frame)
    const ground = GROUND - 560 * sunk
    const list = items.flatMap((item, k) => {
      const th = Math.atan2(Math.sin(k * STEP + offset), Math.cos(k * STEP + offset)),
        front = Math.cos(th),
        seen = smooth(clamp((front + 0.35) / 0.55))
      if (seen < 0.01) return []
      const near = 1 - smooth(clamp((Math.abs(th) - 0.35) / 0.5))
      const at: Vec3 = [(frame.small ? 520 : 720) * Math.sin(th), ground, 1190 * (front - 1)]
      let yaw = -th * 0.22
      if (Math.abs(th) < 1.2) yaw += (Math.sin(Math.PI * turn) * Math.PI * Math.sign(th || 1)) / 2
      // Przedmiot na wprost lekko się kołysze, a telefon dzwoni seriami.
      yaw += near * (k ? 0.07 : 0.2) * Math.sin(time * 0.9)
      const ringing = k === 4 ? near * 0.022 * Math.sin(time * 46) * (Math.sin(time * 2.6) > 0.1 ? 1 : 0) : 0
      return [{ item, at, yaw, ringing, seen, side: (1 - near) * Math.sign(th) }]
    })
    gl.enable(gl.DEPTH_TEST)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

    shade.use()
    shade.mat('uPV', PV)
    gl.depthMask(false)
    gl.bindVertexArray(floor.vao)
    for (const { at, seen } of list) {
      shade.set('uAt', at[0], at[1] + 1, at[2], 330)
      shade.set('uOp', 0.62 * seen)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
    }
    gl.depthMask(true)

    const [dim, bright] = [linear(DIM), linear(BRIGHT)]
    body.use()
    body.mat('uPV', PV)
    body.set('uEye', ...eye)
    body.set('uDive', 0)
    body.unit('uArt', 0)
    body.set('uBack', ...(dim.map((v, i) => lerp(v, bright[i], light)) as Vec3))
    const exposure = lerp(0.7, 1.2, light)
    const put = (part: (typeof items)[number], m: Float32Array, seen: number, alpha: number) => {
      body.set('uMood', exposure, seen, alpha)
      body.mat('uM', m)
      gl.bindVertexArray(part.vao)
      gl.drawArrays(gl.TRIANGLES, 0, part.count)
    }
    for (const { item, at, yaw, ringing, seen } of list) put(item, model(at, yaw, 0, ringing), seen, 1)
    for (const { at, seen, side } of list)
      if (Math.abs(side) * seen > 0.02) put(small[side < 0 ? 0 : 1], model(at), 1, Math.abs(side) * seen)
    const air = lerp(0.55, 1, light) * (1 - sunk)
    // Punkt kadru na wybranej głębokości.
    const reach = (x: number, y: number, z: number) =>
      add(eye, scale(sub([x - 720, 364 - y, 0], eye), 1 - z / eye[2]))
    // Drobiazgi w powietrzu. Na telefonie wchodziłyby na podpisy i na tekst.
    if (!frame.small) {
      for (const [i, x, y] of [
        [0, 474, 132],
        [1, 962, 170],
      ]) {
        const at = reach(x, y + 7 * Math.sin(time * 0.8 + i * 2), 0)
        put(flying[i], model(at, time * 0.4 + i, 0, i ? 0.32 : -0.38), 1, air)
      }
      // Moneta tuż przed obiektywem, przycięta dolną krawędzią. Nieostrość to ten sam przedmiot narysowany
      // wiele razy obok siebie, prawie przezroczysty.
      gl.depthMask(false)
      for (let i = 0; i < 28; i++) {
        const r = 14 * Math.sqrt((i + 0.5) / 28),
          y = 716 + 5 * Math.sin(time * 0.6)
        const at = reach(846 + r * Math.cos(i * 2.4), y + r * Math.sin(i * 2.4), 520)
        put(flying[2], model(at, 0.5 + 0.25 * Math.sin(time * 0.5), 0, 0.2), 1, 0.11 * air)
      }
      gl.depthMask(true)
    }

    line.use()
    line.mat('uPV', PV)
    line.set('uPart', lo, hi, time)
    gl.depthMask(false)
    gl.bindVertexArray(wire.vao)
    for (const [radius, color, op] of GLOW) {
      line.set('uR', radius)
      line.set('uColor', ...color)
      line.set('uOp', op * lerp(0.7, 1, light))
      gl.drawArrays(gl.TRIANGLES, 0, wire.count)
    }
    gl.depthMask(true)
  }
}
