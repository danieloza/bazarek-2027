import { useState } from 'react'
import { ChevronDown, ChevronUp, Crown } from 'lucide-react'
import { percent } from '../../model'
import { profileLink } from '../../profile'
import type { Standing } from '../../rank'
import type { Player } from '../../simulation'
import { useSeason } from '../../stage'
import { CrewLink, TeamFace } from '../../Teams'

// The supplied LeaderboardCard adapted to the game's standings and shared period.
type LeaderboardCardProps = {
  title: string
  rankings: Standing[]
  onPick: (player: Player) => void
}

const waiting = ['czeka na lidera', 'czeka na wicelidera', 'czeka na trzecią osobę']
export function LeaderboardCard({ title, rankings, onPick }: LeaderboardCardProps) {
  const [all, setAll] = useState(false)
  const { stage, month } = useSeason()
  // Dopóki nie ma wyników, wszyscy mają zero i podium stoi puste.
  if (!month)
    return (
      <section className="leaders" aria-label={title}>
        <div className="leaders-title">
          <h3>{title}</h3>
          <span>4 sty – 31 gru 2027</span>
        </div>
        <div className="podium">
          {waiting.map((what, i) => (
            <div className="podium-card free" key={what} data-rank={i + 1}>
              <span className="podium-place">
                {!i && <Crown size={18} />}0{i + 1}
              </span>
              <span className="podium-user">
                <b>Wolne miejsce</b>
                <small>{what}</small>
              </span>
              <strong>{percent(0)}</strong>
            </div>
          ))}
        </div>
      </section>
    )
  const leaders = rankings.filter(({ rank }) => rank <= 3)
  const visible = all ? leaders : leaders.slice(0, 3)
  return (
    <section className="leaders" aria-label={title}>
      <div className="leaders-title">
        <h3>{title}</h3>
        <span>{stage === 'during' ? 'od 4 stycznia do dziś' : '4 sty – 31 gru 2027'}</span>
      </div>
      <div className="podium">
        {visible.map(({ player, rank, score, tied }) => (
          <div className="podium-card" key={player.nick} data-rank={rank}>
            <span className="podium-place">
              {rank === 1 && <Crown size={18} />}0{rank}
            </span>
            <span className="podium-user">
              <b>
                <a className="person-link" href={profileLink(player.nick)}>
                  {player.nick}
                  {player.self ? ' · Ty' : ''}
                </a>
              </b>
              {player.streamer ? (
                <small className="crew">
                  <TeamFace team={player.team} />
                  <span>Streamer</span>
                </small>
              ) : (
                <small>
                  <CrewLink team={player.team} />
                </small>
              )}
            </span>
            <strong>{percent(score)}</strong>
            <button
              className="row-open"
              onClick={() => onPick(player)}
              title={'Pokaż skład gracza ' + player.nick}
              aria-label={
                'Pokaż skład gracza ' + player.nick + ', miejsce ' + rank + (tied > 1 ? ' ex aequo' : '')
              }
            />
          </div>
        ))}
      </div>
      {leaders.some(({ tied }) => tied > 1) && (
        <div className="podium-ties">
          <span>{leaders[0].tied === leaders.length ? 'Pierwsze miejsce ex aequo' : 'Remis na podium'}</span>
          {leaders.length > 3 && (
            <button type="button" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? 'Zwiń' : 'Pokaż wszystkich (' + leaders.length + ')'}
              {all ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
