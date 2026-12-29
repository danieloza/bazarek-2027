import { tr } from '../../lang'
// Małe wykresy 3D w tle intro: świece, słupki i znak Bazarka.
const ACID = [0.816, 1, 0.388],
  PINK = [1, 0.5, 0.8],
  LILAC = [0.7, 0.62, 1],
  INK = [0.07, 0.07, 0.095]

// Bryła jako lista trójkątów: położenie, kierunek ściany i kolor każdego wierzchołka.
function solid() {
  const data = []
  // Ściana zwrócona na zewnątrz względem środka bryły.
  const face = (points, color, middle) => {
    const [a, b, c] = points,
      u = b.map((v, i) => v - a[i]),
      w = c.map((v, i) => v - a[i])
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
    const out = n.reduce((sum, v, i) => sum + v * (a[i] - middle[i]), 0) < 0 ? -1 : 1,
      size = Math.hypot(...n) * out
    n = n.map((v) => v / size)
    for (let i = 1; i < points.length - 1; i++)
      for (const p of [points[0], points[i], points[i + 1]]) data.push(...p, ...n, ...color)
  }
  return {
    data,
    // Ścięte krawędzie łapią światło i dopiero wtedy widać, że to bryła.
    box(middle, sizes, color, cut = 0.18) {
      const half = sizes.map((v) => v / 2),
        edge = Math.min(...sizes) * cut
      const corner = (side, flat) =>
        middle.map((v, i) => v + side[i] * (i === flat ? half[i] : half[i] - edge))
      const sides = [-1, 1]
      for (let a = 0; a < 3; a++) {
        const b = (a + 1) % 3,
          c = (a + 2) % 3
        const at = (x, y, z) => {
          const side = [0, 0, 0]
          side[a] = x
          side[b] = y
          side[c] = z
          return side
        }
        for (const x of sides)
          face(
            [at(x, -1, -1), at(x, 1, -1), at(x, 1, 1), at(x, -1, 1)].map((s) => corner(s, a)),
            color,
            middle,
          )
        if (edge)
          for (const y of sides)
            for (const z of sides)
              face(
                [
                  corner(at(-1, y, z), b),
                  corner(at(1, y, z), b),
                  corner(at(1, y, z), c),
                  corner(at(-1, y, z), c),
                ],
                color,
                middle,
              )
      }
      if (edge)
        for (const x of sides)
          for (const y of sides)
            for (const z of sides)
              face(
                [0, 1, 2].map((flat) => corner([x, y, z], flat)),
                color,
                middle,
              )
    },
    // Gruba linia z okrągłymi złączami. Przód i tył mają inny kolor niż boki.
    line(points, radius, depth, front, side) {
      const z = depth / 2
      const slab = (outline, middle) => {
        for (const d of [z, -z])
          face(
            outline.map((p) => [...p, d]),
            front,
            middle,
          )
        outline.forEach((p, i) => {
          const q = outline[(i + 1) % outline.length]
          face(
            [
              [...p, z],
              [...q, z],
              [...q, -z],
              [...p, -z],
            ],
            side,
            middle,
          )
        })
      }
      points.forEach(([x, y], i) => {
        slab(
          Array.from({ length: 18 }, (_, k) => {
            const turn = (k / 18) * 2 * Math.PI
            return [x + radius * Math.cos(turn), y + radius * Math.sin(turn)]
          }),
          [x, y, 0],
        )
        if (!i) return
        const [px, py] = points[i - 1],
          length = Math.hypot(x - px, y - py),
          nx = (-(y - py) / length) * radius,
          ny = ((x - px) / length) * radius
        slab(
          [
            [px + nx, py + ny],
            [x + nx, y + ny],
            [x - nx, y - ny],
            [px - nx, py - ny],
          ],
          [(x + px) / 2, (y + py) / 2, 0],
        )
      })
    },
  }
}
// Świeca: otwarcie, zamknięcie, najniższa i najwyższa cena. Wzrost jest limonkowy, spadek różowy.
function candles(list) {
  const s = solid()
  list.forEach(([open, close, low, high], i) => {
    const x = (i - (list.length - 1) / 2) * 0.43
    s.box([x, (low + high) / 2, 0], [0.075, high - low, 0.075], INK, 0)
    s.box([x, (open + close) / 2, 0], [0.33, Math.abs(close - open), 0.33], close > open ? ACID : PINK)
  })
  return s.data
}
function candle(height, color) {
  const s = solid()
  s.box([0, 0, 0], [0.09, 1.6, 0.09], INK, 0)
  s.box([0, 0, 0], [0.45, height, 0.45], color, 0.14)
  return s.data
}
function bars() {
  const s = solid()
  const list = [
    [0.55, PINK],
    [0.95, LILAC],
    [0.75, LILAC],
    [1.35, ACID],
    [1.8, ACID],
  ]
  list.forEach(([h, color], i) => s.box([(i - 2) * 0.42, h / 2 - 0.85, 0], [0.32, h, 0.32], color))
  s.box([0, -0.93, 0], [2.1, 0.11, 0.5], INK)
  return s.data
}
// Te same punkty co w logo w nagłówku.
function sign(front, side) {
  const s = solid()
  const at = (points) => points.map(([x, y]) => [(x - 21) / 18.5, (15.2 - y) / 18.5])
  for (const points of [
    [
      [4, 26],
      [16, 11],
      [24, 21],
      [38, 4],
    ],
    [
      [25, 5],
      [38, 4],
      [37.5, 17],
    ],
  ])
    s.line(at(points), 2.8 / 18.5, 0.42, front, side)
  return s.data
}
const RISE = [
  [-0.75, -0.3, -0.95, -0.12],
  [-0.3, -0.55, -0.75, -0.1],
  [-0.55, 0.15, -0.7, 0.35],
  [0.12, -0.12, -0.32, 0.4],
  [-0.1, 0.75, -0.3, 1],
]
const DIP = [
  [0.55, 0.1, -0.05, 0.75],
  [0.1, -0.5, -0.7, 0.25],
  [-0.5, -0.2, -0.85, -0.05],
  [-0.2, 0.3, -0.35, 0.45],
  [0.3, 0.8, 0.15, 1],
]
// x: miejsce w poziomie od -1 do 1, y: start w pionie od 0 do 1, near: bliskość od 0 do 1.
// Telefon pokazuje tylko pierwsze pięć.
export const CHARTS = [
  { make: () => candles(RISE), x: -0.72, y: 0.16, near: 0.85, phase: 0.3 },
  { make: () => sign(INK, ACID), x: 0.74, y: 0.12, near: 1, phase: 1.9 },
  { make: bars, x: 0.86, y: 0.42, near: 0.65, phase: 5.2 },
  { make: () => candles(DIP), x: -0.81, y: 0.6, near: 0.45, phase: 4.4 },
  { make: () => candle(0.92, ACID), x: 0.46, y: 0.9, near: 0.4, phase: 3.1 },
  { make: () => sign(ACID, INK), x: -0.5, y: 0.9, near: 0.3, phase: 0.9 },
  { make: () => candle(0.76, PINK), x: 0.52, y: 0.2, near: 0.15, phase: 2.6 },
]
const PHONE = 5
// Narożniki obróconej bryły wystają poza jej połowę szerokości.
const REACH = 1.25
const PAD = 8

const step = (a, b, x) => {
  x = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return x * x * (3 - 2 * x)
}
const fract = (x) => x - Math.floor(x)

// Napisy i przyciski, na które wykres nie może wejść, w pikselach sceny.
export function zones(stage) {
  const frame = stage.getBoundingClientRect()
  const panel = stage.classList.contains('end1')
    ? '.left-panel > *'
    : stage.classList.contains('end2')
      ? '.right-panel > *'
      : '.hero-caption p'
  return [
    ...stage.querySelectorAll(panel + tr(', .hero-caption button, .scene-steps, .hero-tools, .scroll-next')),
  ]
    .flatMap((el) => {
      if (!el.matches('p, h2')) return el.getBoundingClientRect()
      // Akapit bywa szerszy niż jego tekst, więc liczą się same wiersze.
      const text = document.createRange()
      text.selectNodeContents(el)
      return [...text.getClientRects()]
    })
    .filter((r) => r.width && r.height)
    .map((r) => [r.left - frame.left, r.top - frame.top, r.right - frame.left, r.bottom - frame.top])
}
// Środek wykresu i połowa jego szerokości w pikselach sceny. sec to czas, go to droga przewinięta w intro.
export function place(i, sec, go, w, h, taken, mx = 0, my = 0) {
  const { x, y, near, phase } = CHARTS[i],
    phone = w / h < 0.68
  if (phone && i >= PHONE) return { x: 0, y: 0, half: 0 }
  // Na telefonie środek zajmuje byk, więc wykresy trzymają się boków i przewijanie unosi je wyżej.
  const way = fract(y + sec * 0.007 * (0.4 + near) + (phone ? go * 0.05 * (0.4 + near) : 0))
  const side = phone
    ? Math.sign(x) * (0.64 + 0.2 * Math.abs(x))
    : fract((x + 1.25) / 2.5 - go * (0.02 + 0.05 * near)) * 2.5 - 1.25
  // Na telefonie przyciski zajmują całą szerokość, więc wykresy wyrastają dopiero nad nimi.
  const floor = phone ? 1.48 : 1.74
  const cx = (side + 0.015 * Math.sin(sec * 0.2 + phase) + mx * 0.02 * near + 1) * 0.5 * w,
    cy = (floor - way * (floor - 0.24) - 0.015 * Math.sin(sec * 0.6 + phase) - my * 0.015 * near) * 0.5 * h
  // Wyrastają nad dolnym paskiem i znikają pod nagłówkiem.
  const full =
    (21 + 25 * near) *
    Math.min(1.25, Math.max(0.8, h / 800)) *
    (phone ? 0.66 : 1) *
    step(0, 0.07, way) *
    (1 - step(0.93, 1, way))
  // Przy napisie wykres maleje dokładnie tyle, żeby go nie dotknąć. Za mały znika.
  const room = taken.reduce(
    (min, [x0, y0, x1, y1]) =>
      Math.min(min, Math.hypot(Math.max(x0 - cx, 0, cx - x1), Math.max(y0 - cy, 0, cy - y1)) - PAD),
    Infinity,
  )
  const half = Math.min(full, Math.max(0, room) / REACH)
  return { x: cx, y: cy, half: half < 9 ? 0 : half }
}

export function charts(gl, program) {
  const { p, u } = program(
    `layout(location=0) in vec3 a;layout(location=1) in vec3 b;layout(location=2) in vec3 c;
  uniform vec4 C;uniform vec3 R;uniform float Z;out vec3 n;out vec3 k;
  void main(){
    vec3 s=sin(R),o=cos(R);
    mat3 m=mat3(o.z,s.z,0,-s.z,o.z,0,0,0,1)*mat3(1,0,0,0,o.x,s.x,0,-s.x,o.x)*mat3(o.y,0,-s.y,0,1,0,s.y,0,o.y);
    vec3 q=m*a;n=m*b;k=c;
    float w=1.-q.z*.16;
    gl_Position=vec4(C.xy*w+q.xy*C.zw,(.5-Z*.4-q.z*.04)*w,w);
  }`,
    `in vec3 n;in vec3 k;uniform float F;out vec4 O;void main(){
    vec3 N=normalize(n),L=normalize(vec3(-.38,.62,.72)),r=reflect(vec3(0,0,-1),N);
    vec3 sky=mix(vec3(1.,.68,.9),vec3(.8,.9,1.),smoothstep(-.6,.7,r.y));
    vec3 c=k*mix(vec3(.72,.68,.84),vec3(1.1),smoothstep(0.,.75,dot(N,L)));
    c+=sky*(.03+.4*pow(1.-max(N.z,0.),3.))+.5*pow(max(dot(r,L),0.),26.);
    O=vec4(min(mix(c,vec3(.83,.82,.98),F),1.),1.);}`,
    ['C', 'R', 'Z', 'F'],
  )
  const models = CHARTS.map(({ make }) => {
    const data = new Float32Array(make()),
      vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    for (let j = 0; j < 3; j++) {
      gl.enableVertexAttribArray(j)
      gl.vertexAttribPointer(j, 3, gl.FLOAT, false, 36, j * 12)
    }
    return { vao, count: data.length / 9, half: 0 }
  })
  let before = -1
  return (sec, go, w, h, taken, mx, my) => {
    // Zmiana napisu płynnie zmniejsza wykres. Przy zatrzymanej animacji od razu.
    const pace = before < 0 || sec === before ? 1 : 1 - Math.exp((before - sec) * 7)
    before = sec
    gl.useProgram(p)
    gl.disable(gl.BLEND)
    gl.enable(gl.DEPTH_TEST)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    models.forEach((model, i) => {
      const { near, phase } = CHARTS[i],
        at = place(i, sec, go, w, h, taken, mx, my)
      model.half += (at.half - model.half) * pace
      if (model.half < 1) return
      gl.uniform4f(u.C, (at.x / w) * 2 - 1, 1 - (at.y / h) * 2, (model.half * 2) / w, (model.half * 2) / h)
      // Kołyszą się zamiast koziołkować, więc w każdej chwili widać, że to wykres.
      gl.uniform3f(
        u.R,
        0.3 + 0.16 * Math.sin(sec * 0.5 + phase),
        0.62 * Math.sin(sec * 0.42 + phase * 1.7) - 0.12,
        0.13 * Math.sin(sec * 0.35 + phase * 2.3),
      )
      gl.uniform1f(u.Z, near)
      gl.uniform1f(u.F, 0.36 * (1 - near))
      gl.bindVertexArray(model.vao)
      gl.drawArrays(gl.TRIANGLES, 0, model.count)
    })
    gl.disable(gl.DEPTH_TEST)
    gl.enable(gl.BLEND)
  }
}
