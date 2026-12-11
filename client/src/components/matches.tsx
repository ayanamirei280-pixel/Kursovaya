import { Link } from 'react-router-dom'
import type { Match } from '../api/types'
import { dateTime, day, time } from '../lib/format'
import { Empty, TeamName } from './ui'

const lost = (m: Match, teamId: number | null) => m.status === 'FINISHED' && m.winnerId !== teamId

export function MatchRow({ match: m, label }: { match: Match; label?: string }) {
  const pct = (value: number | null, teamId: number | null) =>
    value !== null && <span className={`pct${m.myPrediction === teamId ? ' mine' : ''}`}>{value}%</span>
  return (
    <Link className="match-row" to={`/matches/${m.id}`}>
      <span className="label muted small">
        {label ?? m.stage.name} · BO{m.bestOf}
        <br />
        {dateTime(m.scheduledAt)}
      </span>
      <TeamName team={m.team1} lost={lost(m, m.team1Id)} right />
      <span className="match-mid">
        {pct(m.votes.percent1, m.team1Id)}
        <span className="score">
          {m.status === 'SCHEDULED' ? time(m.scheduledAt) : `${m.score1} : ${m.score2}`}
        </span>
        {pct(m.votes.percent2, m.team2Id)}
      </span>
      <TeamName team={m.team2} lost={lost(m, m.team2Id)} />
    </Link>
  )
}

export function MatchList({ matches, empty = 'Матчей пока нет' }: { matches: Match[]; empty?: string }) {
  if (!matches.length) return <Empty>{empty}</Empty>
  return (
    <div className="stack" style={{ gap: 8 }}>
      {matches.map((m) => <MatchRow key={m.id} match={m} />)}
    </div>
  )
}

/** Горизонтальная лента матчей на главной. */
export function MatchTicker({ matches }: { matches: Match[] }) {
  return (
    <div className="ticker" ref={(el) => {
      // начинаем с ближайшего несыгранного матча
      const next = el?.querySelector<HTMLElement>('[data-next]')
      if (el && next && !el.dataset.scrolled) {
        el.dataset.scrolled = '1'
        el.scrollLeft = next.offsetLeft - el.offsetLeft - 232
      }
    }}>
      {matches.map((m, i) => (
        <Link
          key={m.id}
          className="tile"
          to={`/matches/${m.id}`}
          data-next={m.status !== 'FINISHED' && matches[i - 1]?.status === 'FINISHED' ? true : undefined}
        >
          <div className="row between small muted">
            <span>{day(m.scheduledAt)} · {m.stage.name}</span>
            {m.status === 'LIVE' ? <span className="badge live">Live</span> : <b>{time(m.scheduledAt)}</b>}
          </div>
          {([[m.team1, m.score1, m.team1Id], [m.team2, m.score2, m.team2Id]] as const).map(([team, score, id], side) => (
            <div className="row between" key={side} style={{ flexWrap: 'nowrap' }}>
              <TeamName team={team} size={20} lost={lost(m, id)} />
              <b>{m.status === 'SCHEDULED' ? '–' : score}</b>
            </div>
          ))}
        </Link>
      ))}
    </div>
  )
}
