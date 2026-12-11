import { Link, useParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, errorText, useData } from '../api/client'
import type { Match } from '../api/types'
import { useAuth } from '../auth'
import { Countdown } from '../components/cards'
import { MatchStatistics, PlayerComparison } from '../components/playerStats'
import { TeamHistory } from '../components/teamHistory'
import { Crest, Load, Section } from '../components/ui'
import { dateTime, predictionsOpen } from '../lib/format'

export default function MatchPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const queries = useQueryClient()
  const query = useData<Match>(`/matches/${id}`)
  const predict = useMutation({
    mutationFn: (teamId: number) => api.post(`/matches/${id}/predict`, { teamId }),
    onSuccess: () => queries.invalidateQueries(),
  })

  return (
    <Load query={query}>
      {(m) => {
        const open = predictionsOpen(m)
        const teams = [m.team1, m.team2]
        return (
          <>
            <section className="card stack" style={{ textAlign: 'center' }}>
              <div>
                <Link className="link" to={`/tournaments/${m.stage.tournament.slug}`}>{m.stage.tournament.name}</Link>
                <div className="muted">{m.stage.name} · BO{m.bestOf} · {dateTime(m.scheduledAt)}</div>
              </div>
              <div className="row versus" style={{ justifyContent: 'center', gap: 'clamp(8px, 3vw, 32px)', flexWrap: 'nowrap' }}>
                {teams.map((team, i) => (
                  <div key={i} style={{ order: i * 2, display: 'grid', justifyItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                    <Crest team={team} size={72} />
                    {team ? <Link to={`/teams/${team.slug}`}><h2>{team.name}</h2></Link> : <h2>TBD</h2>}
                  </div>
                ))}
                <div style={{ order: 1 }}>
                  <h1>{m.status === 'SCHEDULED' ? 'VS' : `${m.score1} : ${m.score2}`}</h1>
                  {m.status === 'LIVE' && <span className="badge live">Live</span>}
                  {m.status === 'FINISHED' && <span className="badge">Завершён</span>}
                </div>
              </div>
              {open && <Countdown to={m.scheduledAt} />}
            </section>

            {m.team1 && m.team2 && (
              <Section title="Pick'em: кто победит?">
                <div className="stack">
                  <div className="vote">
                    {teams.map((team, i) => (
                      <button
                        key={team!.id}
                        className="btn"
                        aria-pressed={m.myPrediction === team!.id}
                        disabled={!user || !open || predict.isPending}
                        onClick={() => predict.mutate(team!.id)}
                      >
                        <b>{team!.name}</b>
                        <span>{(i === 0 ? m.votes.percent1 : m.votes.percent2) ?? 0}%</span>
                      </button>
                    ))}
                  </div>
                  {m.votes.total > 0 && <div className="bar"><i style={{ width: `${m.votes.percent1}%` }} /></div>}
                  <div className="muted small">
                    Голосов: {m.votes.total}.{' '}
                    {!open ? 'Прогнозы закрыты.' : !user ? <Link className="link" to="/login">Войдите, чтобы голосовать</Link> : 'Выбор можно менять до начала матча.'}
                  </div>
                  {predict.error && <div className="error">{errorText(predict.error)}</div>}
                </div>
              </Section>
            )}

            {m.maps && m.maps.length > 0 && (
              <Section title="Карты">
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Карта</th><th>{m.team1?.tag}</th><th>{m.team2?.tag}</th><th>Выбор</th></tr></thead>
                    <tbody>
                      {m.maps.map((map) => (
                        <tr key={map.id}>
                          <td>{map.mapName}</td>
                          <td style={{ color: map.score1 > map.score2 ? 'var(--win)' : undefined }}>{map.score1}</td>
                          <td style={{ color: map.score2 > map.score1 ? 'var(--win)' : undefined }}>{map.score2}</td>
                          <td className="muted">{teams.find((t) => t?.id === map.pickedById)?.name ?? 'Решающая'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>
            )}

            {m.status === 'FINISHED'
              ? <MatchStatistics key={m.id} match={m} />
              : <PlayerComparison key={m.id} matchId={m.id} />}

            <TeamHistory key={`history-${m.id}`} matchId={m.id} finished={m.status === 'FINISHED'} />
          </>
        )
      }}
    </Load>
  )
}
