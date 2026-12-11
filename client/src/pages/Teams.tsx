import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import { api, useData, useList } from '../api/client'
import type { Match, Team, TeamBrief, Tournament } from '../api/types'
import { useAuth } from '../auth'
import { MatchList } from '../components/matches'
import { Crest, Empty, Load, Pager, Section, TeamName } from '../components/ui'
import { money, placeName, roleName } from '../lib/format'

export function Teams() {
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const query = useList<Team>('/teams', { q: q || undefined, page, limit: 24 })
  return (
    <>
      <div className="row between">
        <h1>Команды</h1>
        <input style={{ width: 260 }} placeholder="Найти команду" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
      </div>
      <Load query={query}>
        {({ data, meta }) => data.length ? (
          <>
            <div className="grid-cards">
              {data.map((t) => (
                <Link className="card" key={t.id} to={`/teams/${t.slug}`}>
                  <TeamName team={t} size={44} />
                  <div className="muted small" style={{ marginTop: 8 }}>
                    {t.ranking ? `#${t.ranking} в рейтинге · ` : ''}{t.country}
                  </div>
                  <div className="small">{t.players.map((p) => p.nickname).join(' · ')}</div>
                </Link>
              ))}
            </div>
            <Pager page={meta.page} pages={meta.pages} onChange={setPage} />
          </>
        ) : <Empty>Команд не найдено</Empty>}
      </Load>
    </>
  )
}

type TeamDetails = Team & { matches: Match[]; tournaments: { tournament: Tournament; placement: number | null; placementTo: number | null; prize: number | null }[] }

export function TeamPage() {
  const { slug } = useParams()
  const { user } = useAuth()
  const queries = useQueryClient()
  const query = useData<TeamDetails>(`/teams/${slug}`)
  const me = useData<{ favorites: TeamBrief[] }>('/users/me', undefined, !!user)
  const toggle = useMutation({
    mutationFn: ({ id, on }: { id: number; on: boolean }) =>
      api.request({ method: on ? 'delete' : 'post', url: `/users/me/favorites/${id}` }),
    onSuccess: () => queries.invalidateQueries({ queryKey: ['/users/me'] }),
  })

  return (
    <Load query={query}>
      {(t) => {
        const favorite = !!me.data?.favorites.some((f) => f.id === t.id)
        return (
          <>
            <section className="card row between">
              <div className="row">
                <Crest team={t} size={80} />
                <div>
                  <h1>{t.name}</h1>
                  <div className="muted">{t.tag} · {t.country}{t.ranking ? ` · #${t.ranking} в рейтинге` : ''}</div>
                </div>
              </div>
              {user && (
                <button className={`btn${favorite ? ' primary' : ''}`} disabled={toggle.isPending} onClick={() => toggle.mutate({ id: t.id, on: favorite })}>
                  <Star size={16} /> {favorite ? 'В избранном' : 'Следить'}
                </button>
              )}
            </section>
            <Section title="Состав">
              <div className="grid-cards">
                {t.players.map((p) => (
                  <Link className="tile" key={p.id} to={`/players/${p.id}`}>
                    <div><b>{p.nickname}</b><div className="muted small">{roleName[p.role]}</div></div>
                  </Link>
                ))}
              </div>
              {!t.players.length && <Empty>Состав не заполнен</Empty>}
            </Section>
            <Section title="Последние матчи"><MatchList matches={t.matches} /></Section>
            <Section title="Турниры">
              <div className="stack" style={{ gap: 8 }}>
                {t.tournaments.map((row) => (
                  <Link className="tile" key={row.tournament.id} to={`/tournaments/${row.tournament.slug}`}>
                    <b>{row.tournament.name}</b>
                    <span className="muted small">
                      {row.placement ? placeName(row.placement, row.placementTo) : 'участник'}{row.prize ? ` · ${money(row.prize)}` : ''}
                    </span>
                  </Link>
                ))}
              </div>
            </Section>
          </>
        )
      }}
    </Load>
  )
}
