// Kafelki wokół wykresu. Na szerokim ekranie stoją w lewej kolumnie, w rzędzie pod wykresem albo w prawej kolumnie,
// a w układzie poziomym i na telefonie w jednej kolejce razem z wykresem.
export const tiles = ['assets', 'mine', 'rank', 'ticket', 'moves'] as const
export type Tile = (typeof tiles)[number]
export type Block = Tile | 'chart'
export const zones = ['left', 'low', 'right'] as const
export type Zone = (typeof zones)[number]
export type Seats = Record<Zone, Tile[]>

export const usualSeats: Seats = { left: ['assets'], low: ['mine', 'rank'], right: ['ticket', 'moves'] }
export const usualPile: Block[] = ['assets', 'chart', 'ticket', 'mine', 'rank', 'moves']

// Układ poziomy: instrumenty są paskiem na górze, a reszta stoi w jednym rzędzie pod wykresem.
export const inRow = (pile: Block[]) =>
  pile.filter((name): name is Tile => name !== 'assets' && name !== 'chart')

// Wstawia element tuż przed innym albo tuż za nim.
export function beside<T>(list: T[], item: T, other: T, after: boolean) {
  const next = list.filter((one) => one !== item)
  next.splice(next.indexOf(other) + +after, 0, item)
  return next
}
export const zoneOf = (seats: Seats, tile: Tile) => zones.find((zone) => seats[zone].includes(tile))!
const without = (seats: Seats, tile: Tile) =>
  Object.fromEntries(zones.map((zone) => [zone, seats[zone].filter((one) => one !== tile)])) as Seats
export function seatIn(seats: Seats, tile: Tile, zone: Zone, end: 'first' | 'last') {
  const next = without(seats, tile)
  next[zone] = end === 'first' ? [tile, ...next[zone]] : [...next[zone], tile]
  return next
}
export function seatBeside(seats: Seats, tile: Tile, other: Tile, after: boolean) {
  const next = without(seats, tile),
    zone = zoneOf(next, other)
  next[zone] = beside(next[zone], tile, other, after)
  return next
}
// Najbliższy widoczny sąsiad. Ukryty kafelek pamięta swoje miejsce, ale nie liczy się jako krok.
export const nextTo = <T>(list: T[], item: T, by: 1 | -1, seen: (item: T) => boolean) => {
  const line = by > 0 ? list.slice(list.indexOf(item) + 1) : list.slice(0, list.indexOf(item)).reverse()
  return line.find(seen)
}
// Krok po miejscach od lewej kolumny do prawej: najpierw w swojej, a z jej końca do następnej.
export function stepSeat(seats: Seats, tile: Tile, by: 1 | -1, seen: (tile: Tile) => boolean) {
  const zone = zoneOf(seats, tile),
    other = nextTo(seats[zone], tile, by, seen)
  if (other) return seatBeside(seats, tile, other, by > 0)
  const next = zones[zones.indexOf(zone) + by]
  return next && seatIn(seats, tile, next, by > 0 ? 'first' : 'last')
}

// Zapis z przeglądarki. Każdy kafelek stoi dokładnie raz, a czego brakuje, wraca na zwykłe miejsce.
export function readSeats(value: unknown): Seats {
  const kept = (value ?? {}) as Partial<Record<Zone, unknown>>,
    used = new Set<Tile>()
  const seats = Object.fromEntries(
    zones.map((zone) => [
      zone,
      (Array.isArray(kept[zone]) ? kept[zone] : []).filter(
        (tile: Tile) => tiles.includes(tile) && !used.has(tile) && used.add(tile),
      ),
    ]),
  ) as Seats
  for (const zone of zones)
    for (const tile of usualSeats[zone]) if (!used.has(tile)) seats[zone] = [...seats[zone], tile]
  return seats
}
export function readPile(value: unknown): Block[] {
  const kept = Array.isArray(value) ? value.filter((name) => usualPile.includes(name)) : []
  return [...new Set<Block>([...kept, ...usualPile])]
}
