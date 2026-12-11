import { useData, useList } from '../api/client'
import type { Match } from '../api/types'
import { MatchList } from '../components/matches'
import { Empty, Load, Section } from '../components/ui'
import { predictionsOpen } from '../lib/format'

type Leader = { rank: number; user: { id: number; username: string }; correct: number; resolved: number; points: number }

export default function Pickem() {
  const matches = useList<Match>('/matches', { status: 'SCHEDULED', limit: 50 })
  const board = useData<Leader[]>('/pickem/leaderboard')

  return (
    <>
      <div>
        <h1>Pick'em</h1>
        <p className="muted">Угадывайте победителей матчей: 10 очков за верный прогноз.</p>
      </div>
      <div className="columns">
        <Section title="Открыты для прогнозов">
          <Load query={matches}>
            {({ data }) => <MatchList matches={data.filter(predictionsOpen)} empty="Сейчас нет открытых матчей" />}
          </Load>
        </Section>
        <Section title="Лидеры">
          <Load query={board}>
            {(rows) => rows.length ? (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>#</th><th>Игрок</th><th>Верно</th><th>Очки</th></tr></thead>
                  <tbody>
                    {rows.slice(0, 20).map((r) => (
                      <tr key={r.user.id}>
                        <td>{r.rank}</td>
                        <td>{r.user.username}</td>
                        <td>{r.correct}/{r.resolved}</td>
                        <td><b>{r.points}</b></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <Empty>Пока никто не набрал очков</Empty>}
          </Load>
        </Section>
      </div>
    </>
  )
}
