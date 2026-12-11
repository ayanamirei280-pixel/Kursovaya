import { useState } from 'react'
import { useList } from '../api/client'
import type { Match } from '../api/types'
import { Empty, Load, Pager, Section, Tabs } from '../components/ui'
import { MatchEditor } from './MatchEditor'

type Filter = 'SCHEDULED,LIVE' | 'FINISHED'

export function MatchesAdmin() {
  const [status, setStatus] = useState<Filter>('SCHEDULED,LIVE')
  const [page, setPage] = useState(1)
  const query = useList<Match>('/matches', { status, order: status === 'FINISHED' ? 'desc' : 'asc', page })

  return (
    <Section title="Матчи">
      <div className="stack">
        <Tabs<Filter>
          items={[['SCHEDULED,LIVE', 'Предстоящие'], ['FINISHED', 'Сыгранные']]}
          value={status}
          onChange={(v) => { setStatus(v); setPage(1) }}
        />
        <Load query={query}>
          {({ data, meta }) => (
            <>
              {data.map((m) => <MatchEditor key={m.id} match={m} />)}
              {!data.length && <Empty>Матчей нет. Сгенерируйте раунд на странице турнира.</Empty>}
              <Pager page={meta.page} pages={meta.pages} onChange={setPage} />
            </>
          )}
        </Load>
      </div>
    </Section>
  )
}
