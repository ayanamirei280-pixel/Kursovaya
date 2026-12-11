import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { GitFork, Plus, Shuffle, Trash2, X } from 'lucide-react'
import { api, errorText, useData, useList } from '../api/client'
import type { Team, TournamentDetails } from '../api/types'
import { Crest, Empty, Load, Section } from '../components/ui'
import { Choice } from './controls'
import { MatchEditor } from './MatchEditor'

export function TournamentManage() {
  const { slug } = useParams()
  const queries = useQueryClient()
  const query = useData<TournamentDetails>(`/tournaments/${slug}`)
  const teams = useList<Team>('/teams', { limit: 100 })
  const [stage, setStage] = useState({ name: '', format: 'SWISS', bestOf: '3' })
  const [startAt, setStartAt] = useState('')

  const run = useMutation({
    mutationFn: (request: () => Promise<unknown>) => request(),
    onSuccess: () => queries.invalidateQueries(),
  })

  return (
    <Load query={query}>
      {(t) => {
        const available = teams.data?.data.filter((x) => !t.teams.some((row) => row.teamId === x.id)) ?? []
        const addStage = (e: FormEvent) => {
          e.preventDefault()
          run.mutate(() => api.post(`/tournaments/${t.id}/stages`, { ...stage, bestOf: Number(stage.bestOf) }))
          setStage({ ...stage, name: '' })
        }
        return (
          <div className="stack">
            <div className="row between">
              <h2>{t.name}</h2>
              <Link className="link" to={`/tournaments/${t.slug}`}>Открыть на сайте →</Link>
            </div>
            {run.error && <div className="card error">{errorText(run.error)}</div>}

            <Section title={`1. Участники (${t.teams.length})`}>
              <div className="stack">
                {t.teams.length ? (
                  <div className="picker">
                    {t.teams.map((row) => (
                      <button
                        key={row.teamId}
                        type="button"
                        className="removable"
                        title={`Убрать ${row.team.name}`}
                        onClick={() => confirm(`Убрать ${row.team.name} из турнира?`) && run.mutate(() => api.delete(`/tournaments/${t.id}/teams/${row.teamId}`))}
                      >
                        <X className="corner" size={14} />
                        <Crest team={row.team} size={40} />
                        {row.team.name}
                      </button>
                    ))}
                  </div>
                ) : <Empty>Участников пока нет — добавьте команды ниже</Empty>}

                {available.length > 0 && (
                  <details open={!t.teams.length}>
                    <summary className="btn mini"><Plus size={14} /> Добавить команды ({available.length})</summary>
                    <div className="picker" style={{ marginTop: 10 }}>
                      {available.map((team) => (
                        <button
                          key={team.id}
                          type="button"
                          disabled={run.isPending}
                          onClick={() => run.mutate(() => api.post(`/tournaments/${t.id}/teams`, { teamId: team.id, seed: t.teams.length + 1 }))}
                        >
                          <Crest team={team} size={40} />
                          {team.name}
                        </button>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            </Section>

            <Section title="2. Новая стадия">
              <form className="stack" onSubmit={addStage}>
                <label style={{ maxWidth: 360 }}>Название<input required placeholder="Например, Групповой этап" value={stage.name} onChange={(e) => setStage({ ...stage, name: e.target.value })} /></label>
                <div className="row">
                  <Choice
                    label="Формат"
                    options={[['SWISS', <><Shuffle size={14} /> Swiss (8, 16, 32 команды)</>], ['SINGLE_ELIM', <><GitFork size={14} /> Плей-офф на выбывание</>]]}
                    value={stage.format}
                    onChange={(format) => setStage({ ...stage, format })}
                  />
                  <Choice label="Серия" options={[['1', 'BO1'], ['3', 'BO3'], ['5', 'BO5']]} value={stage.bestOf} onChange={(bestOf) => setStage({ ...stage, bestOf })} />
                </div>
                <div><button className="btn">Создать стадию</button></div>
              </form>
            </Section>

            <h2>3. Матчи</h2>
            <label style={{ maxWidth: 320 }}>
              Начало первого матча при генерации (по умолчанию — через сутки)
              <input type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
            </label>

            {!t.stages.length && <Empty>Сначала создайте стадию</Empty>}
            {t.stages.map((s) => (
              <Section key={s.id} title={`${s.name} · ${s.format === 'SWISS' ? 'Swiss' : 'Плей-офф'} · BO${s.bestOf}`}>
                <div className="stack">
                  <div className="row">
                    <button
                      className="btn primary"
                      disabled={run.isPending}
                      onClick={() => run.mutate(() => api.post(`/stages/${s.id}/generate`, startAt ? { startAt: new Date(startAt).toISOString() } : {}))}
                    >
                      {s.format === 'SWISS' ? <><Shuffle size={15} /> Сгенерировать раунд</> : <><GitFork size={15} /> Сгенерировать сетку</>}
                    </button>
                    <button className="btn danger" onClick={() => confirm('Удалить стадию вместе с матчами и прогнозами?') && run.mutate(() => api.delete(`/stages/${s.id}`))}>
                      <Trash2 size={15} /> Удалить стадию
                    </button>
                  </div>
                  {s.matches.map((m) => <MatchEditor key={m.id} match={m} />)}
                  {!s.matches.length && <Empty>Матчей ещё нет</Empty>}
                </div>
              </Section>
            ))}
          </div>
        )
      }}
    </Load>
  )
}
