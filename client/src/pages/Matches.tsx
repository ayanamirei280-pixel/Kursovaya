import { useState } from 'react'
import { useList } from '../api/client'
import type { Match } from '../api/types'
import { MatchList } from '../components/matches'
import { Load, Pager, Section, Tabs } from '../components/ui'

type Filter = 'SCHEDULED,LIVE' | 'LIVE' | 'FINISHED'

export default function Matches() {
  const [status, setStatus] = useState<Filter>('SCHEDULED,LIVE')
  const [page, setPage] = useState(1)
  const query = useList<Match>('/matches', { status, order: status === 'FINISHED' ? 'desc' : 'asc', page })

  return (
    <>
      <h1>Матчи</h1>
      <Tabs<Filter>
        items={[['SCHEDULED,LIVE', 'Предстоящие'], ['LIVE', 'Идут'], ['FINISHED', 'Результаты']]}
        value={status}
        onChange={(v) => { setStatus(v); setPage(1) }}
      />
      <Load query={query}>
        {({ data, meta }) => (
          <Section title={`Всего: ${meta.total}`}>
            <MatchList matches={data} />
            <Pager page={meta.page} pages={meta.pages} onChange={setPage} />
          </Section>
        )}
      </Load>
    </>
  )
}
