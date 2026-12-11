import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../api/client'
import type { HistoryTeam, MapStat, TeamHistoryData } from '../api/types'
import { day, plural } from '../lib/format'
import { Crest, Empty, Load, Section, Tabs } from './ui'

type Metric = 'win' | 'pick' | 'ban'

/** Цвета двух команд на диаграмме; проверены на различимость на тёмном фоне. */
const SERIES = ['#e8561f', '#1b9fd0']

const rate = (stat: MapStat, metric: Metric) => ({ win: stat.winRate, pick: stat.pickRate, ban: stat.banRate })[metric]
const detail = (stat: MapStat, metric: Metric) => {
  if (metric === 'win') return `${stat.played} ${plural(stat.played, 'карта', 'карты', 'карт')}`
  const n = metric === 'pick' ? stat.picks : stat.bans
  return `${n} ${plural(n, 'раз', 'раза', 'раз')}`
}
const percent = (value: number | null) => (value === null ? '–' : `${value}%`)

function Radar({ teams, metric, active, onActive }: {
  teams: HistoryTeam[]
  metric: Metric
  active: number | null
  onActive: (index: number | null) => void
}) {
  const names = teams[0].maps.map((m) => m.mapName)
  // доли выбора и бана обычно невелики — шкала подстраивается под них
  const values = teams.flatMap((t) => t.maps.map((m) => rate(m, metric) ?? 0))
  const max = metric === 'win' ? 100 : Math.max(25, Math.ceil(Math.max(...values) / 25) * 25)
  const [cx, cy, radius] = [190, 160, 112]
  const point = (index: number, r: number): [number, number] => {
    const angle = (index / names.length) * 2 * Math.PI - Math.PI / 2
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)]
  }
  const ring = (r: number) => names.map((_, i) => point(i, r).join(',')).join(' ')

  return (
    <figure className="radar">
      <svg viewBox="0 0 380 320" role="img" aria-label="Диаграмма по картам; те же числа — в таблице рядом">
        {[0.25, 0.5, 0.75, 1].map((step) => <polygon key={step} className="radar-grid" points={ring(radius * step)} />)}
        {names.map((name, i) => {
          const [x, y] = point(i, radius)
          const [lx, ly] = point(i, radius + 18)
          const anchor = Math.abs(lx - cx) < 10 ? 'middle' : lx > cx ? 'start' : 'end'
          return (
            <g key={name} onMouseEnter={() => onActive(i)} onMouseLeave={() => onActive(null)}>
              <line className={i === active ? 'radar-axis on' : 'radar-axis'} x1={cx} y1={cy} x2={x} y2={y} />
              <line className="radar-hit" x1={cx} y1={cy} x2={lx} y2={ly} />
              <text className={i === active ? 'on' : ''} x={lx} y={ly + 4} textAnchor={anchor}>{name}</text>
            </g>
          )
        })}
        <text className="radar-scale" x={cx + 4} y={cy - radius + 12}>{max}%</text>
        <text className="radar-scale" x={cx + 4} y={cy - radius / 2 + 12}>{max / 2}%</text>
        {teams.map((team, side) => {
          // карта без достаточных данных не получает точку
          const points = team.maps.flatMap((m, i) => {
            const value = rate(m, metric)
            return value === null ? [] : [{ i, xy: point(i, (radius * value) / max) }]
          })
          return (
            <g key={team.id} pointerEvents="none">
              <polygon points={points.map((p) => p.xy.join(',')).join(' ')} fill={SERIES[side]} fillOpacity={0.14} stroke={SERIES[side]} strokeWidth={2} strokeLinejoin="round" />
              {points.map(({ i, xy }) => (
                <circle key={i} className="radar-dot" cx={xy[0]} cy={xy[1]} r={i === active ? 6 : 4} fill={SERIES[side]} />
              ))}
            </g>
          )
        })}
      </svg>
      <figcaption>
        {active === null ? (
          teams.map((team, side) => <span key={team.id}><i style={{ background: SERIES[side] }} />{team.name}</span>)
        ) : (
          <>
            <b>{names[active]}</b>
            {teams.map((team, side) => (
              <span key={team.id}>
                <i style={{ background: SERIES[side] }} />{team.tag}: {percent(rate(team.maps[active], metric))} ({detail(team.maps[active], metric)})
              </span>
            ))}
          </>
        )}
      </figcaption>
    </figure>
  )
}

function MapStats({ teams, days, minMaps }: { teams: HistoryTeam[]; days: number; minMaps: number }) {
  const [metric, setMetric] = useState<Metric>('win')
  const [active, setActive] = useState<number | null>(null)

  return (
    <Section title="Статистика по картам">
      <div className="stack">
        <Tabs<Metric> items={[['win', '% побед'], ['pick', '% выбора'], ['ban', '% бана']]} value={metric} onChange={setMetric} />
        <div className="map-stats">
          <Radar teams={teams} metric={metric} active={active} onActive={setActive} />
          <div>
            <div className="map-row map-head">
              {teams.map((team, side) => (
                <Link key={team.id} to={`/teams/${team.slug}`} className="team" style={{ order: side * 2, borderBottomColor: SERIES[side] }}>
                  <Crest team={team} size={24} /> <span className="name">{team.name}</span>
                </Link>
              ))}
              <span style={{ order: 1 }} className="muted small">Карта</span>
            </div>
            {teams[0].maps.map((first, i) => {
              const values = teams.map((t) => rate(t.maps[i], metric))
              const [a, b] = values
              const better = a === b ? -1 : (a ?? -1) > (b ?? -1) ? 0 : 1
              return (
                <div key={first.mapName} className={`map-row${i === active ? ' on' : ''}`} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}>
                  {teams.map((team, side) => (
                    <div key={team.id} style={{ order: side * 2 }} className={side === better ? 'map-value best' : 'map-value'}>
                      <b>{percent(values[side])}</b>
                      <small>{detail(team.maps[i], metric)}</small>
                    </div>
                  ))}
                  <span style={{ order: 1 }} className="map-name">{first.mapName}</span>
                </div>
              )
            })}
          </div>
        </div>
        <div className="muted small">
          Матчи за последние {days} дней.{' '}
          {metric === 'win'
            ? `Процент побед считается от ${minMaps} сыгранных карт, иначе «–».`
            : `Доля матчей, в которых команда ${metric === 'pick' ? 'выбрала' : 'убрала'} карту.`}
        </div>
      </div>
    </Section>
  )
}

function Recent({ team }: { team: HistoryTeam }) {
  return (
    <div className="recent">
      <div className="row between recent-head">
        <Link to={`/teams/${team.slug}`} className="team"><Crest team={team} size={28} /> {team.name}</Link>
        {team.streak > 1 && <span className="badge win">Побед подряд: {team.streak}</span>}
      </div>
      {team.matches.length ? (
        <div className="recent-list">
          {team.matches.map((m) => (
            <Link key={m.id} to={`/matches/${m.id}`} className="recent-row" title={m.tournament}>
              <span className="muted small">{day(m.scheduledAt)}</span>
              <span className="team">
                <Crest team={m.opponent} size={20} /> <span className="name">{m.opponent?.name ?? 'TBD'}</span>
              </span>
              <span className="muted small">BO{m.bestOf}</span>
              <span className={`score-chip ${m.won ? 'won' : 'lost'}`} aria-label={`${m.won ? 'Победа' : 'Поражение'} ${m.score}:${m.opponentScore}`}>
                {m.score} : {m.opponentScore}
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <Empty>Сыгранных матчей нет</Empty>
      )}
    </div>
  )
}

/** История команд перед этим матчем: карты (пока матч не сыгран) и последние результаты. */
export function TeamHistory({ matchId, finished }: { matchId: number; finished: boolean }) {
  const query = useData<TeamHistoryData>(`/matches/${matchId}/history`)

  return (
    <Load query={query}>
      {(data) => {
        const teams = data.teams.filter((t): t is HistoryTeam => !!t)
        if (!teams.length) return null
        return (
          <>
            {!finished && teams.length === 2 && <MapStats teams={teams} days={data.days} minMaps={data.minMaps} />}
            <Section title={finished ? 'Матчи за 3 месяца до этой игры' : 'Матчи за последние 3 месяца'}>
              <div className="recent-grid">
                {teams.map((team) => <Recent key={team.id} team={team} />)}
              </div>
            </Section>
          </>
        )
      }}
    </Load>
  )
}
