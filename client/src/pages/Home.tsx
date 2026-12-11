import { Link } from 'react-router-dom'
import { useData, useList } from '../api/client'
import type { Match, News, Tournament } from '../api/types'
import { Countdown, NewsCard, TournamentCard, initials } from '../components/cards'
import { MatchRow, MatchTicker } from '../components/matches'
import { Empty, Load, Section } from '../components/ui'
import { money, range, statusName } from '../lib/format'

export default function Home() {
  const live = useList<Tournament>('/tournaments', { status: 'LIVE', limit: 3 })
  const upcoming = useList<Tournament>('/tournaments', { status: 'UPCOMING', limit: 3 })
  const past = useList<Tournament>('/tournaments', { status: 'FINISHED', order: 'desc', limit: 4 })
  const next = useList<Match>('/matches', { status: 'SCHEDULED,LIVE', limit: 8 })
  const done = useList<Match>('/matches', { status: 'FINISHED', order: 'desc', limit: 6 })
  const news = useData<News[]>('/news', { limit: 8 })

  const featured = live.data?.data[0] ?? upcoming.data?.data[0] ?? past.data?.data[0]
  const ticker = [...(done.data?.data ?? [])].reverse().concat(next.data?.data ?? [])
  const pick = next.data?.data.find((m) => m.team1 && m.team2 && new Date(m.scheduledAt) > new Date())

  return (
    <>
      <div className="columns">
        <div className="stack">
          {featured ? (
            <section className="card hero">
              <div className="hero-logo">
                {featured.logoUrl ? <img src={featured.logoUrl} alt="" /> : initials(featured.name)}
              </div>
              <div>
                <span className={`badge${featured.status === 'LIVE' ? ' live' : ''}`}>{statusName[featured.status]}</span>
                <h1>{featured.name}</h1>
                <p className="muted">
                  {range(featured.startDate, featured.endDate)} • {money(featured.prizePool)} • {featured.location ?? 'Онлайн'}
                </p>
                <Link className="btn primary" to={`/tournaments/${featured.slug}`}>Перейти к турниру</Link>
              </div>
            </section>
          ) : (
            <section className="card"><Load query={live}>{() => <Empty>Турниров пока нет</Empty>}</Load></section>
          )}
          {ticker.length > 0 && <MatchTicker matches={ticker} />}
        </div>

        <div className="stack">
          {pick && (
            <Section title="Pick'em" more={['/pickem', 'Все матчи']}>
              <div className="stack">
                <div className="compact"><MatchRow match={pick} /></div>
                <Countdown to={pick.scheduledAt} />
                <Link className="btn primary" to={`/matches/${pick.id}`}>Выбрать победителя</Link>
              </div>
            </Section>
          )}
          <Section title="Идут сейчас" more={['/tournaments', 'Все']}>
            <div className="stack">
              {live.data?.data.length
                ? live.data.data.map((t) => <TournamentCard key={t.id} t={t} compact />)
                : <Empty>Сейчас турниров нет</Empty>}
            </div>
          </Section>
        </div>
      </div>

      <div className="columns">
        <Section title="Последние новости" more={['/news', 'Все новости']}>
          <Load query={news}>
            {(items) => items.length ? <div className="grid-2">{items.map((n) => <NewsCard key={n.id} item={n} />)}</div> : <Empty>Новостей пока нет</Empty>}
          </Load>
        </Section>
        <Section title="Прошедшие турниры">
          <div className="stack">
            {past.data?.data.map((t) => <TournamentCard key={t.id} t={t} compact />)}
          </div>
        </Section>
      </div>
    </>
  )
}
