import type { Player } from './simulation'

export type Standing = { player: Player; score: number; rank: number; tied: number }
const names = new Intl.Collator('pl', { numeric: true })

// Remis rozstrzygamy na poziomie precyzji wyświetlanej w tabeli i CSV.
// Nick porządkuje wyłącznie wiersze z tym samym miejscem.
// month: stan na koniec miesiąca. Bez niego liczy się ostatni, dla którego są wyniki.
export function rankPlayers(players: Player[], wild = false, month?: number): Standing[] {
  const rows = players
    .filter((player) => !wild || player.wild)
    .map((player) => {
      const series = wild ? player.bonus : player.series
      return { player, score: Number(series[month ?? series.length - 1].toFixed(2)), rank: 0, tied: 0 }
    })
    .sort((a, b) => b.score - a.score || names.compare(a.player.nick, b.player.nick))
  for (let first = 0; first < rows.length;) {
    let next = first + 1
    while (next < rows.length && rows[next].score === rows[first].score) next++
    for (let i = first; i < next; i++) {
      rows[i].rank = first + 1
      rows[i].tied = next - first
    }
    first = next
  }
  return rows
}
