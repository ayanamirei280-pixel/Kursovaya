import { Link } from 'react-router-dom'
import type { Match, Stage } from '../api/types'
import { day, roundName } from '../lib/format'
import { Crest, Empty, TeamName } from './ui'

/** Swiss по раундам: матчи сгруппированы по счёту команд перед раундом (0:0, 1:0, 0:1 …). */
export function SwissStage({ stage }: { stage: Stage }) {
  if (!stage.matches.length) return <Empty>Пары ещё не сформированы</Empty>

  const record = (teamId: number | null, round: number) => {
    const played = stage.matches.filter(
      (m) => m.round < round && m.status === 'FINISHED' && (m.team1Id === teamId || m.team2Id === teamId),
    )
    const wins = played.filter((m) => m.winnerId === teamId).length
    return `${wins}:${played.length - wins}`
  }

  const rounds = [...new Set(stage.matches.map((m) => m.round))]
  const result = (status: 'ADVANCED' | 'ELIMINATED', title: string, badge: string) => {
    const teams = stage.standings.filter((s) => s.status === status)
    return teams.length ? (
      <div className="swiss-group">
        <span className={`badge ${badge}`} style={{ justifySelf: 'center' }}>{title}</span>
        <div className="swiss-final">
          {teams.map((s) => (
            <Link key={s.teamId} to={`/teams/${s.team.slug}`}><Crest team={s.team} size={34} /></Link>
          ))}
        </div>
      </div>
    ) : null
  }

  return (
    <div className="stack">
      <div className="swiss">
        {rounds.map((round) => {
          const groups = new Map<string, Match[]>()
          for (const m of stage.matches.filter((x) => x.round === round)) {
            const key = record(m.team1Id, round)
            groups.set(key, [...(groups.get(key) ?? []), m])
          }
          return (
            <div className="stack" key={round}>
              {[...groups].sort(([a], [b]) => b.localeCompare(a)).map(([key, matches]) => (
                <div className="swiss-group" key={key}>
                  <header>
                    <span>{day(matches[0].scheduledAt)}</span>
                    <b>{key}</b>
                    <span>BO{matches[0].bestOf}</span>
                  </header>
                  {matches.map((m) => (
                    <Link className="swiss-match" key={m.id} to={`/matches/${m.id}`}>
                      <Crest team={m.team1} />
                      <b>{m.status === 'SCHEDULED' ? '–' : `${m.score1}:${m.score2}`}</b>
                      <Crest team={m.team2} />
                    </Link>
                  ))}
                </div>
              ))}
            </div>
          )
        })}
        <div className="stack">
          {result('ADVANCED', 'Прошли', 'win')}
          {result('ELIMINATED', 'Выбыли', 'loss')}
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>#</th><th>Команда</th><th>В</th><th>П</th><th>Бухгольц</th><th>Статус</th></tr></thead>
          <tbody>
            {stage.standings.map((s, i) => (
              <tr key={s.teamId}>
                <td>{i + 1}</td>
                <td><Link to={`/teams/${s.team.slug}`}><TeamName team={s.team} /></Link></td>
                <td>{s.wins}</td>
                <td>{s.losses}</td>
                <td>{s.buchholz}</td>
                <td>
                  {s.status === 'ADVANCED' && <span className="badge win">Прошла</span>}
                  {s.status === 'ELIMINATED' && <span className="badge loss">Выбыла</span>}
                  {s.status === 'ACTIVE' && <span className="badge">В игре</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function PlayoffBracket({ stage }: { stage: Stage }) {
  if (!stage.matches.length) return <Empty>Сетка ещё не сформирована</Empty>
  const total = Math.max(...stage.matches.map((m) => m.round))

  return (
    <div className="bracket">
      {Array.from({ length: total }, (_, i) => i + 1).map((round) => (
        <div className="bracket-round" key={round}>
          <h3 style={{ marginBottom: 12 }}>{roundName(round, total)}</h3>
          <div className="bracket-matches">
            {stage.matches.filter((m) => m.round === round).map((m) => (
              <div key={m.id}>
                <div className="muted small">{day(m.scheduledAt)}</div>
                <Link to={`/matches/${m.id}`} style={{ display: 'block' }}>
                  <div className="bracket-match">
                    {([[m.team1, m.score1, m.team1Id], [m.team2, m.score2, m.team2Id]] as const).map(([team, score, id], side) => (
                      <div key={side}>
                        <TeamName team={team} size={20} lost={m.status === 'FINISHED' && m.winnerId !== id} />
                        <b>{m.status === 'SCHEDULED' ? '–' : score}</b>
                      </div>
                    ))}
                  </div>
                </Link>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
