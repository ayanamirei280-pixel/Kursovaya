import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useData } from '../api/client'
import type { TournamentDetails } from '../api/types'
import { NewsCard, initials } from '../components/cards'
import { MatchList } from '../components/matches'
import { PrizeDistribution } from '../components/prizes'
import { PlayoffBracket, SwissStage } from '../components/stages'
import { Empty, Load, Section, Tabs, TeamName } from '../components/ui'
import { money, placeName, range, statusName, tierName } from '../lib/format'

type Tab = 'overview' | 'matches' | 'results' | 'teams'

export default function TournamentPage() {
  const { slug } = useParams()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'overview'
  const query = useData<TournamentDetails>(`/tournaments/${slug}`)

  return (
    <Load query={query}>
      {(t) => {
        const matches = t.stages.flatMap((s) => s.matches).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
        const open = matches.filter((m) => m.status !== 'FINISHED' && m.team1 && m.team2)
        const finished = matches.filter((m) => m.status === 'FINISHED').reverse()
        return (
          <>
            <section className="card hero">
              <div className="hero-logo">{t.logoUrl ? <img src={t.logoUrl} alt="" /> : initials(t.name)}</div>
              <div>
                <div className="row">
                  <span className={`badge${t.status === 'LIVE' ? ' live' : ''}`}>{statusName[t.status]}</span>
                  <span className="badge">{tierName[t.tier]}</span>
                </div>
                <h1>{t.name}</h1>
                <p className="muted">
                  {range(t.startDate, t.endDate)} • {money(t.prizePool)} • {t.teams.length} команд • {t.location ?? 'Онлайн'}
                </p>
                <p>{t.description}</p>
                {t.streamUrl && <a className="btn primary" href={t.streamUrl} target="_blank" rel="noreferrer">Смотреть трансляцию</a>}
              </div>
            </section>

            <Tabs<Tab>
              items={[['overview', 'Обзор'], ['matches', 'Матчи'], ['results', 'Результаты'], ['teams', 'Команды']]}
              value={tab}
              onChange={(v) => setParams({ tab: v }, { replace: true })}
            />

            {tab === 'overview' && (
              <>
                {open.length > 0 && (
                  <Section title="Ближайшие матчи"><MatchList matches={open.slice(0, 4)} /></Section>
                )}
                {[...t.stages].reverse().map((stage) => (
                  <Section key={stage.id} title={stage.name}>
                    {stage.format === 'SWISS' ? <SwissStage stage={stage} /> : <PlayoffBracket stage={stage} />}
                  </Section>
                ))}
                {!t.stages.length && <Empty>Стадии турнира ещё не объявлены</Empty>}
                <PrizeDistribution pool={t.prizePool} slots={t.prizes} />
                {t.news.length > 0 && (
                  <Section title="Новости турнира"><div className="grid-2">{t.news.map((n) => <NewsCard key={n.id} item={n} />)}</div></Section>
                )}
              </>
            )}
            {tab === 'matches' && <Section title="Предстоящие матчи"><MatchList matches={open} empty="Все матчи сыграны" /></Section>}
            {tab === 'results' && <Section title="Результаты"><MatchList matches={finished} empty="Результатов пока нет" /></Section>}
            {tab === 'teams' && (
              <Section title="Участники">
                {t.teams.length ? (
                  <div className="grid-cards">
                    {t.teams.map((row) => (
                      <Link className="tile" key={row.teamId} to={`/teams/${row.team.slug}`}>
                        <div>
                          <TeamName team={row.team} size={36} />
                          <div className="muted small">
                            {row.placement ? placeName(row.placement, row.placementTo) : row.seed ? `Посев #${row.seed}` : ''}
                            {row.prize ? ` · ${money(row.prize)}` : ''}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : <Empty>Участники ещё не объявлены</Empty>}
              </Section>
            )}
          </>
        )
      }}
    </Load>
  )
}
