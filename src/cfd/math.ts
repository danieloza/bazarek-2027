// Małe narzędzia do scen 3D i osi czasu. Krzywe ruchu są te same co w pliku, z którego pochodzi animacja.
export type Vec3 = [number, number, number]
export type Mat4 = Float32Array

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
export const eio = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
export const eout = (t: number) => 1 - (1 - t) ** 3
export const smooth = (t: number) => t * t * (3 - 2 * t)

// Wartość między punktami [czas, wartość], po prostej.
export function knots(keys: readonly (readonly [number, number])[], t: number) {
  if (t <= keys[0][0]) return keys[0][1]
  for (let i = 1; i < keys.length; i++)
    if (t <= keys[i][0]) {
      const [a, from] = keys[i - 1],
        [b, to] = keys[i]
      return lerp(from, to, (t - a) / (b - a))
    }
  return keys[keys.length - 1][1]
}

// Tor kamery: gładka krzywa przez klatki kluczowe [czas, ...wartości], bez szarpnięć i bez przestrzelenia.
export function track(keys: readonly (readonly number[])[], t: number): number[] {
  const n = keys.length - 1
  if (t <= keys[0][0]) return keys[0].slice(1)
  if (t >= keys[n][0]) return keys[n].slice(1)
  let i = 0
  while (t > keys[i + 1][0]) i++
  const p = keys[i],
    q = keys[i + 1],
    before = keys[Math.max(0, i - 1)],
    after = keys[Math.min(n, i + 2)],
    span = q[0] - p[0],
    k = (t - p[0]) / span
  const slope = (a: readonly number[], b: readonly number[], c: readonly number[], j: number) =>
    (b[j] - a[j]) * (c[j] - b[j]) <= 0 ? 0 : ((c[j] - a[j]) / (c[0] - a[0])) * span
  return p.slice(1).map((v, index) => {
    const j = index + 1
    const from = i ? slope(before, p, q, j) : 0,
      to = i + 1 < n ? slope(p, q, after, j) : 0
    return (
      (2 * k ** 3 - 3 * k ** 2 + 1) * v +
      (k ** 3 - 2 * k ** 2 + k) * from +
      (-2 * k ** 3 + 3 * k ** 2) * q[j] +
      (k ** 3 - k ** 2) * to
    )
  })
}

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
export const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
]
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const unit = (a: Vec3): Vec3 => scale(a, 1 / (Math.hypot(...a) || 1))

// shift i rise przesuwają gotowy kadr, liczone w połówkach ekranu.
export function perspective(
  fov: number,
  aspect: number,
  near: number,
  far: number,
  { shift = 0, rise = 0, zoom = 1 } = {},
): Mat4 {
  const f = zoom / Math.tan((fov * Math.PI) / 360),
    d = near - far
  return new Float32Array([
    ...[f / aspect, 0, 0, 0],
    ...[0, f, 0, 0],
    ...[-shift, -rise, (far + near) / d, -1],
    ...[0, 0, (2 * far * near) / d, 0],
  ])
}
export function look(eye: Vec3, target: Vec3): Mat4 {
  const z = unit(sub(eye, target)),
    x = unit(cross([0, 1, 0], z)),
    y = cross(z, x)
  return new Float32Array([
    ...[x[0], y[0], z[0], 0],
    ...[x[1], y[1], z[1], 0],
    ...[x[2], y[2], z[2], 0],
    ...[-dot(x, eye), -dot(y, eye), -dot(z, eye), 1],
  ])
}
export function times(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16)
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]
  return out
}
// Ustawienie bryły: przechył (z), pochylenie (x), obrót (y), skala i miejsce.
export function model([x, y, z]: Vec3, yaw = 0, pitch = 0, roll = 0, size = 1): Mat4 {
  const sy = Math.sin(yaw),
    cy = Math.cos(yaw),
    sp = Math.sin(pitch),
    cp = Math.cos(pitch),
    sr = Math.sin(roll),
    cr = Math.cos(roll)
  return new Float32Array([
    ...[(cy * cr + sy * sp * sr) * size, cp * sr * size, (cy * sp * sr - sy * cr) * size, 0],
    ...[(sy * sp * cr - cy * sr) * size, cp * cr * size, (sy * sr + cy * sp * cr) * size, 0],
    ...[sy * cp * size, -sp * size, cy * cp * size, 0],
    ...[x, y, z, 1],
  ])
}
// Miejsce punktu na ekranie w zakresie od -1 do 1.
export function project(m: Mat4, [x, y, z]: Vec3): [number, number] {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15]
  return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w]
}

// Miejsce ostatniego elementu nie większego niż t. Lista rośnie, a -1 znaczy, że takiego nie ma.
export function lastUpTo(list: readonly number[], t: number) {
  let a = 0,
    b = list.length
  while (a < b) {
    const middle = (a + b) >> 1
    if (list[middle] <= t) a = middle + 1
    else b = middle
  }
  return a - 1
}

// Powtarzalne losowanie: to samo ziarno daje zawsze ten sam układ.
export function dice(seed: number) {
  let state = seed
  return () => (state = (state * 16807) % 2147483647) / 2147483647
}
