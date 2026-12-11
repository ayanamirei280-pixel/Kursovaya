import { useState } from 'react'
import { useList } from '../api/client'
import type { Tournament } from '../api/types'
import { TournamentCard } from '../components/cards'
import { Empty, Load, Pager, Tabs } from '../components/ui'
import { monthYear, tierName } from '../lib/format'

type Filter = '' | 'UPCOMING' | 'LIVE' | 'FINISHED'

export default function Tournaments() {
  const [status, setStatus] = useState<Filter>('')
  const [tier, setTier] = useState('')
  const [page, setPage] = useState(1)
  const query = useList<Tournament>('/tournaments', {
    status: status || undefined,
    tier: tier || undefined,
    order: status === 'UPCOMING' || status === 'LIVE' ? 'asc' : 'desc',
    page,
  })

  return (
    <>
      <div>
        <h1>Киберспортивные турниры</h1>
        <p className="muted">Расписание, сетки, результаты и участники.</p>
      </div>
      <div className="row between">
        <Tabs<Filter>
          items={[['', 'Все'], ['UPCOMING', 'Предстоящие'], ['LIVE', 'Идут'], ['FINISHED', 'Завершённые']]}
          value={status}
          onChange={(v) => { setStatus(v); setPage(1) }}
        />
        <select style={{ width: 200 }} aria-label="Тип турнира" value={tier} onChange={(e) => { setTier(e.target.value); setPage(1) }}>
          <option value="">Все типы</option>
          {Object.entries(tierName).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </div>
      <Load query={query}>
        {({ data, meta }) => {
          if (!data.length) return <Empty>Под эти фильтры турниров нет</Empty>
          const months = Map.groupBy(data, (t) => monthYear(t.startDate))
          return (
            <>
              {[...months].map(([month, items]) => (
                <section className="card" key={month}>
                  <h2 style={{ marginBottom: 12, textTransform: 'capitalize' }}>{month}</h2>
                  <div className="grid-2">{items.map((t) => <TournamentCard key={t.id} t={t} />)}</div>
                </section>
              ))}
              <Pager page={meta.page} pages={meta.pages} onChange={setPage} />
            </>
          )
        }}
      </Load>
    </>
  )
}
