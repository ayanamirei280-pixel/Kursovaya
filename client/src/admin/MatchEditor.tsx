import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Ban, BarChart3, Check, ChevronDown, Clock, Minus, Plus, Swords } from 'lucide-react'
import { api, errorText, useData } from '../api/client'
import type { Match, TeamBrief } from '../api/types'
import { Crest, Load } from '../components/ui'
import { dateTime } from '../lib/format'
import { Choice } from './controls'
import { toLocalInput } from './ResourceAdmin'
import { StatsEditor } from './StatsEditor'

const MAPS = ['Mirage', 'Inferno', 'Nuke', 'Ancient', 'Anubis', 'Dust II', 'Train', 'Overpass']
const statusText = { SCHEDULED: 'Запланирован', LIVE: 'Идёт', FINISHED: 'Завершён' }

function useAction() {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: (request: () => Promise<unknown>) => request(),
    onSuccess: () => queries.invalidateQueries(),
  })
}

const Feedback = ({ run }: { run: ReturnType<typeof useAction> }) => (
  <>
    {run.error && <span className="error">{errorText(run.error)}</span>}
    {run.isSuccess && <span className="small good">✓ Сохранено</span>}
  </>
)

function Stepper({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const step = (delta: number) => onChange(String(Math.max(0, Number(value || 0) + delta)))
  return (
    <span className="stepper">
      <button type="button" onClick={() => step(-1)} aria-label={`${label}: меньше`}><Minus size={14} /></button>
      <input type="number" min={0} inputMode="numeric" aria-label={label} placeholder="0" value={value} onChange={(e) => onChange(e.target.value)} />
      <button type="button" onClick={() => step(1)} aria-label={`${label}: больше`}><Plus size={14} /></button>
    </span>
  )
}

function Schedule({ match: m }: { match: Match }) {
  const run = useAction()
  const [when, setWhen] = useState(toLocalInput(m.scheduledAt))
  const [status, setStatus] = useState<string>(m.status === 'LIVE' ? 'LIVE' : 'SCHEDULED')
  const [live, setLive] = useState([String(m.score1), String(m.score2)])

  const save = () =>
    run.mutate(() =>
      api.patch(`/matches/${m.id}`, {
        scheduledAt: new Date(when).toISOString(),
        ...(m.status === 'FINISHED' ? {} : { status, score1: Number(live[0]), score2: Number(live[1]) }),
      }),
    )

  return (
    <div className="stack">
      <label style={{ maxWidth: 260 }}>Время начала<input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
      {m.status !== 'FINISHED' && (
        <>
          <Choice
            label="Статус матча"
            options={[['SCHEDULED', <><Clock size={14} /> Запланирован</>], ['LIVE', <><Swords size={14} /> Идёт (LIVE)</>]]}
            value={status}
            onChange={setStatus}
          />
          {status === 'LIVE' && (
            <div className="row">
              <span className="muted small">Счёт по картам сейчас:</span>
              {[m.team1, m.team2].map((team, i) => (
                <span key={i} className="row" style={{ gap: 6 }}>
                  <Crest team={team} size={24} />
                  <Stepper label={`Счёт ${team?.name ?? 'TBD'}`} value={live[i]} onChange={(v) => setLive(live.map((x, j) => (j === i ? v : x)))} />
                </span>
              ))}
            </div>
          )}
        </>
      )}
      <div className="row">
        <button type="button" className="btn mini primary" disabled={run.isPending || !when} onClick={save}>Сохранить расписание</button>
        <Feedback run={run} />
      </div>
    </div>
  )
}

type Played = { mapName: string; score1: string; score2: string; pickedById: number | null }

function ResultForm({ match: m }: { match: Match }) {
  const run = useAction()
  const teams = [m.team1!, m.team2!] as TeamBrief[]
  const [played, setPlayed] = useState<Played[]>(() =>
    (m.maps ?? []).map((x) => ({ mapName: x.mapName, score1: String(x.score1), score2: String(x.score2), pickedById: x.pickedById })),
  )
  const [bans, setBans] = useState<Record<string, number>>(() => Object.fromEntries((m.bans ?? []).map((b) => [b.mapName, b.teamId])))
  const pool = [...new Set([...MAPS, ...played.map((p) => p.mapName), ...Object.keys(bans)])]

  const update = (index: number, patch: Partial<Played>) => setPlayed(played.map((x, i) => (i === index ? { ...x, ...patch } : x)))
  const move = (index: number, delta: number) => {
    const next = [...played]
    ;[next[index], next[index + delta]] = [next[index + delta], next[index]]
    setPlayed(next)
  }
  const unban = (name: string) => setBans(({ [name]: _, ...rest }) => rest)
  const ban = (name: string, teamId: number) => {
    if (bans[name] === teamId) return unban(name)
    setPlayed(played.filter((p) => p.mapName !== name))
    setBans({ ...bans, [name]: teamId })
  }
  const togglePlayed = (name: string) => {
    if (played.some((p) => p.mapName === name)) return setPlayed(played.filter((p) => p.mapName !== name))
    if (played.length >= m.bestOf) return
    unban(name)
    setPlayed([...played, { mapName: name, score1: '', score2: '', pickedById: null }])
  }

  // те же правила серии, что и на сервере, — чтобы подсказать до отправки
  const need = Math.ceil(m.bestOf / 2)
  const wins = [0, 0]
  let problem = ''
  for (const [i, map] of played.entries()) {
    if (map.score1 === '' || map.score2 === '') problem ||= `Впишите счёт карты ${map.mapName}`
    else if (Number(map.score1) === Number(map.score2)) problem ||= `На ${map.mapName} не может быть ничьей`
    else if (wins.includes(need)) problem ||= `Карта ${i + 1} лишняя: серия уже решена`
    else wins[Number(map.score1) > Number(map.score2) ? 0 : 1]++
  }
  const twice = played.find((map, i) => played.findIndex((x) => x.mapName === map.mapName) !== i)
  if (twice) problem = `${twice.mapName} указана дважды — поменяйте одну из карт`
  if (!problem && !wins.includes(need)) problem = `Для BO${m.bestOf} нужно ${need} ${need === 1 ? 'победа' : 'победы'} одной команды`

  // статистика привязана к номеру карты: при замене карты на этом месте она удаляется
  const replaced = (m.maps ?? []).filter((old, i) => played[i]?.mapName !== old.mapName).map((old) => old.mapName)

  const save = () =>
    run.mutate(() =>
      api.patch(`/matches/${m.id}/result`, {
        maps: played.map((x) => ({ ...x, score1: Number(x.score1), score2: Number(x.score2) })),
        bans: Object.entries(bans).map(([mapName, teamId]) => ({ mapName, teamId })),
      }),
    )

  return (
    <div className="stack">
      <div className="series">
        {teams.map((team, i) => (
          <div key={team.id} style={{ order: i * 2 }} className={wins[i] === need ? 'winner' : ''}>
            <Crest team={team} size={48} />
            <b>{team.name}</b>
          </div>
        ))}
        <div style={{ order: 1 }}>
          <h1>{wins[0]} : {wins[1]}</h1>
          <span className="muted small">BO{m.bestOf}</span>
        </div>
      </div>

      <div>
        <h3>1. Отметьте карты</h3>
        <p className="muted small">Кто убрал карту — кнопка с тегом команды. Сыгранные — «Играли», в порядке игры.</p>
        <div className="veto">
          {pool.map((name) => {
            const order = played.findIndex((p) => p.mapName === name)
            const state = order >= 0 ? 'played' : bans[name] ? 'banned' : ''
            return (
              <div key={name} className={`veto-map ${state}`}>
                <b>{name}</b>
                <span className="small">
                  {order >= 0 ? `Карта ${order + 1}` : bans[name] ? `Убрала ${teams.find((t) => t.id === bans[name])?.tag}` : 'Не отмечена'}
                </span>
                <button type="button" className="play" aria-pressed={order >= 0} disabled={order < 0 && played.length >= m.bestOf} onClick={() => togglePlayed(name)}>
                  <Check size={14} /> Играли
                </button>
                <span className="veto-bans">
                  {teams.map((team) => (
                    <button key={team.id} type="button" aria-pressed={bans[name] === team.id} aria-label={`${team.name} убрала ${name}`} onClick={() => ban(name, team.id)}>
                      <Ban size={12} /> {team.tag}
                    </button>
                  ))}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      <div className="stack" style={{ gap: 8 }}>
        <h3>2. Впишите счёт по раундам</h3>
        {!played.length && <div className="muted small">Сначала отметьте сыгранные карты.</div>}
        {played.map((map, i) => (
          <div className="played-map" key={i}>
            <div className="row between">
              <span className="row" style={{ gap: 8 }}>
                <b>{i + 1}.</b>
                <select
                  className="map-select"
                  aria-label={`Карта ${i + 1}`}
                  value={map.mapName}
                  onChange={(e) => { unban(e.target.value); update(i, { mapName: e.target.value }) }}
                >
                  {pool.filter((name) => name === map.mapName || !played.some((p) => p.mapName === name)).map((name) => <option key={name}>{name}</option>)}
                </select>
              </span>
              <span className="row" style={{ gap: 4 }}>
                <button type="button" className="btn mini" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`${map.mapName}: раньше`}><ArrowUp size={13} /></button>
                <button type="button" className="btn mini" disabled={i === played.length - 1} onClick={() => move(i, 1)} aria-label={`${map.mapName}: позже`}><ArrowDown size={13} /></button>
              </span>
            </div>
            <div className="played-score">
              {teams.map((team, side) => {
                const own = side === 0 ? map.score1 : map.score2
                const other = side === 0 ? map.score2 : map.score1
                const won = own !== '' && other !== '' && Number(own) > Number(other)
                return (
                  <span key={team.id} className={won ? 'won' : ''}>
                    <Crest team={team} size={26} />
                    <Stepper
                      label={`${map.mapName}, ${team.name}`}
                      value={own}
                      onChange={(v) => update(i, side === 0 ? { score1: v } : { score2: v })}
                    />
                  </span>
                )
              })}
            </div>
            <div className="row">
              <span className="muted small">Кто выбрал:</span>
              <Choice
                label={`Кто выбрал ${map.mapName}`}
                options={[...teams.map((t): [string, string] => [String(t.id), t.tag]), ['', 'Решающая']]}
                value={String(map.pickedById ?? '')}
                onChange={(v) => update(i, { pickedById: v ? Number(v) : null })}
              />
            </div>
          </div>
        ))}
      </div>

      {replaced.length > 0 && (
        <div className="notice">Вы убрали или переставили карты ({replaced.join(', ')}) — статистика игроков на этих местах удалится.</div>
      )}
      <div className="row">
        <button type="button" className="btn primary" disabled={run.isPending || !!problem} onClick={save}>
          {m.status === 'FINISHED' ? 'Исправить результат' : 'Внести результат'}
        </button>
        {problem ? <span className="muted small">{problem}</span> : <Feedback run={run} />}
      </div>
    </div>
  )
}

function Result({ id }: { id: number }) {
  const detail = useData<Match>(`/matches/${id}`)
  return <Load query={detail}>{(match) => <ResultForm match={match} />}</Load>
}

type Panel = 'schedule' | 'result' | 'stats'

/** Карточка матча с раскрывающимся редактором: расписание, результат по картам и статистика. */
export function MatchEditor({ match: m }: { match: Match }) {
  const [open, setOpen] = useState(false)
  const ready = !!m.team1 && !!m.team2
  const [panel, setPanel] = useState<Panel>(ready && m.status !== 'SCHEDULED' ? 'result' : 'schedule')

  const panels: [Panel, React.ReactNode][] = [
    ['schedule', <><Clock size={14} /> Расписание и LIVE</>],
    ...(ready ? [['result', <><Swords size={14} /> Результат и карты</>] as [Panel, React.ReactNode]] : []),
    ...(m.status === 'FINISHED' ? [['stats', <><BarChart3 size={14} /> Статистика игроков</>] as [Panel, React.ReactNode]] : []),
  ]

  return (
    <article className={`match-edit${open ? ' open' : ''}`}>
      <button type="button" className="match-edit-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="muted small">
          <b>{dateTime(m.scheduledAt)}</b>
          <br />
          {m.stage.tournament.name} · {m.stage.name}, раунд {m.round}
        </span>
        <span className="team right"><span className="name">{m.team1?.name ?? 'TBD'}</span><Crest team={m.team1} size={32} /></span>
        <span className="score">{m.status === 'SCHEDULED' ? 'VS' : `${m.score1} : ${m.score2}`}</span>
        <span className="team"><Crest team={m.team2} size={32} /><span className="name">{m.team2?.name ?? 'TBD'}</span></span>
        <span className={`badge${m.status === 'LIVE' ? ' live' : m.status === 'FINISHED' ? ' win' : ''}`}>{statusText[m.status]}</span>
        <ChevronDown className="chevron" size={18} />
      </button>

      {open && (
        <div className="match-edit-body">
          <Choice label="Раздел редактора" options={panels} value={panel} onChange={(v) => setPanel(v as Panel)} />
          {panel === 'schedule' && <Schedule match={m} />}
          {panel === 'result' && ready && <Result id={m.id} />}
          {panel === 'stats' && m.status === 'FINISHED' && <StatsEditor match={m} />}
        </div>
      )}
    </article>
  )
}
