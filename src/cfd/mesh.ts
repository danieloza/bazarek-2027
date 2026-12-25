import { add, cross, dot, sub, unit, type Vec3 } from './math'

export type Color = readonly [number, number, number]
// Wycinek arkusza z obrazkami: lewo, góra, prawo, dół, od 0 do 1.
export type Art = readonly [number, number, number, number]
type Flat = readonly [number, number]

export const LIME: Color = [0.64, 1, 0.125],
  PINK: Color = [1, 0.36, 0.68],
  LILAC: Color = [0.65, 0.58, 1],
  PAPER: Color = [0.86, 0.84, 0.97],
  INK: Color = [0.012, 0.011, 0.02]

// Składa bryły z trójkątów: położenie, kierunek ściany, kolor i miejsce w arkuszu, razem 11 liczb na wierzchołek.
export const LAYOUT = [3, 3, 3, 2]
export function mesh() {
  const data: number[] = []
  let frame = (p: Vec3) => p
  const push = (p: Vec3, n: Vec3, color: Color, uv: Flat = [-1, -1]) => {
    const at = frame(p)
    data.push(...at, ...unit(sub(frame(add(p, n)), at)), ...color, ...uv)
  }
  // Ściana zwrócona na zewnątrz względem środka bryły.
  function face(points: Vec3[], color: Color, middle: Vec3, uv?: Flat[]) {
    const [a, b, c] = points
    let n = cross(sub(b, a), sub(c, a))
    if (dot(n, sub(a, middle)) < 0) n = [-n[0], -n[1], -n[2]]
    n = unit(n)
    for (let i = 1; i < points.length - 1; i++)
      for (const k of [0, i, i + 1]) push(points[k], n, color, uv?.[k])
  }
  return {
    data: () => new Float32Array(data),
    // Wszystko, co powstanie w środku, dostaje to samo ustawienie.
    place(at: (p: Vec3) => Vec3, build: () => void) {
      const before = frame
      frame = at
      build()
      frame = before
    },
    // Ścięte krawędzie łapią światło i dopiero wtedy widać, że to bryła. Obrazek trafia na przód.
    box(middle: Vec3, size: Vec3, color: Color, { cut = 0.16, art }: { cut?: number; art?: Art } = {}) {
      const edge = Math.min(...size) * cut
      const corner = (side: number[], flat: number) =>
        middle.map((v, i) => v + side[i] * (size[i] / 2 - (i === flat ? 0 : edge))) as Vec3
      const sides = [-1, 1]
      for (let a = 0; a < 3; a++) {
        const b = (a + 1) % 3,
          c = (a + 2) % 3
        const at = (x: number, y: number, z: number) => {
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
            a === 2 && x === 1 && art
              ? [
                  [art[0], art[3]],
                  [art[2], art[3]],
                  [art[2], art[1]],
                  [art[0], art[1]],
                ]
              : undefined,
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
    // Płaski kształt wyciągnięty w głąb. Boki mogą mieć inny kolor niż przód.
    prism(outline: Flat[], depth: number, color: Color, side = color) {
      const z = depth / 2
      const middle: Vec3 = [
        outline.reduce((sum, p) => sum + p[0], 0) / outline.length,
        outline.reduce((sum, p) => sum + p[1], 0) / outline.length,
        0,
      ]
      for (const d of [z, -z])
        face(
          outline.map(([x, y]) => [x, y, d]),
          color,
          middle,
        )
      outline.forEach(([x, y], i) => {
        const [u, v] = outline[(i + 1) % outline.length]
        face(
          [
            [x, y, z],
            [u, v, z],
            [u, v, -z],
            [x, y, -z],
          ],
          side,
          middle,
        )
      })
    },
    // Gruba łamana z zaokrąglonymi końcami, wyciągnięta w głąb.
    line(points: Flat[], radius: number, depth: number, color: Color, side = color) {
      points.forEach(([x, y], i) => {
        const round = Array.from({ length: 18 }, (_, k): Flat => {
          const t = (k / 18) * 2 * Math.PI
          return [x + radius * Math.cos(t), y + radius * Math.sin(t)]
        })
        this.prism(round, depth, color, side)
        if (!i) return
        const [u, v] = points[i - 1],
          k = radius / Math.hypot(x - u, y - v),
          [a, b] = [(v - y) * k, (x - u) * k]
        const slab: Flat[] = [
          [u + a, v + b],
          [x + a, y + b],
          [x - a, y - b],
          [u - a, v - b],
        ]
        this.prism(slab, depth, color, side)
      })
    },
    // Moneta z ząbkowanym rantem. Leży płasko albo stoi przodem do widza.
    coin(
      middle: Vec3,
      radius: number,
      height: number,
      color: Color,
      { stands = false, art, sides = 60 }: { stands?: boolean; art?: Art; sides?: number } = {},
    ) {
      const dark = color.map((v) => v * 0.6) as unknown as Color
      const turn = (x: number, y: number, up: number): Vec3 => (stands ? [x, y, up] : [x, up, y])
      const spot = (i: number, r: number, up: number) => {
        const t = (i / sides) * 2 * Math.PI
        return add(middle, turn(Math.cos(t) * r, Math.sin(t) * r, up))
      }
      const wall = (i: number) => {
        const t = (i / sides) * 2 * Math.PI
        return turn(Math.cos(t), Math.sin(t), 0)
      }
      const h = height / 2,
        rim = radius - height * 0.12
      for (let i = 0; i < sides; i++) {
        const tone = i % 2 ? color : dark
        for (const [k, up] of [
          [i, -h],
          [i + 1, -h],
          [i + 1, h],
          [i, -h],
          [i + 1, h],
          [i, h],
        ])
          push(spot(k, radius, up * 0.88), wall(k), tone)
        for (const side of [1, -1]) {
          face(
            [
              spot(i, radius, side * h * 0.88),
              spot(i + 1, radius, side * h * 0.88),
              spot(i + 1, rim, side * h),
              spot(i, rim, side * h),
            ],
            color,
            middle,
          )
          const n = turn(0, 0, side)
          for (const k of [-1, i, i + 1]) {
            const t = (k / sides) * 2 * Math.PI,
              r = k < 0 ? 0 : 1
            const uv: Flat | undefined =
              art && side > 0
                ? [
                    (art[0] + art[2]) / 2 + (Math.cos(t) * r * (art[2] - art[0])) / 2,
                    (art[1] + art[3]) / 2 + (Math.sin(t) * r * (art[3] - art[1]) * (stands ? -1 : 1)) / 2,
                  ]
                : undefined
            push(k < 0 ? add(middle, turn(0, 0, side * h)) : spot(k, rim, side * h), n, color, uv)
          }
        }
      }
    },
  }
}
