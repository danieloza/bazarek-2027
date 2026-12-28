import type { Candle } from './market'

const sampled = new Set(['EURUSD', 'GBPUSD', 'AUDUSD', 'NZDUSD'])
// Wyłącznie dla wykresu. Jedna próbka na minutę nie mówi, co działo się między próbkami.
export function chartMinutes(id: string, step: number, rows: Candle[]) {
  if (step !== 60000 || !sampled.has(id)) return rows
  return rows.map((row, i) => {
    const prior = rows[i - 1]
    if (!prior || row.t - prior.t !== step || row.o !== row.c || row.h !== row.c || row.l !== row.c)
      return row
    const o = prior.c
    return { ...row, o, h: Math.max(o, row.c), l: Math.min(o, row.c) }
  })
}
