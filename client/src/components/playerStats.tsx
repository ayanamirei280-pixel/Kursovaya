import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Crosshair, Crown } from 'lucide-react'
import { useData } from '../api/client'
import type { FormPlayer, FormTeam, Match, MatchStats, StatLine } from '../api/types'
import { roleName } from '../lib/format'
import { Crest, Empty, Load, Section, Tabs, TeamName } from './ui'

const signed = (value: number) => (value > 0 ? `+${value}` : String(value))
const ratingClass = (rating: number) => (rating >= 1.1 ? 'good' : rating < 0.9 ? 'bad' : '')

function Scoreboard({ team, lines }: { team: NonNullable<Match['team1']>; lines: StatLine[] }) {
  return (
    <div className="table-wrap">
      <table className="stats">
        <thead>
          <tr>
            <th><TeamName team={team} size={20} /></th>
            <th title="Убийства — смерти">K–D</th>
            <th title="Ассисты">A</th>
            <th title="Разница убийств и смертей">+/−</th>
            <th title="Отношение убийств к смертям">K/D</th>
            <th title="Средний урон за раунд">ADR</th>
            <th title="Раунды с убийством, ассистом, выживанием или разменом">KAST</th>
            <th title="Доля убийств в голову">HS%</th>
            <th title="Первые убийства — первые смерти">FK–FD</th>
            <th>Рейтинг</th>
          </tr>
        </thead>
        <tbody>
          {lines.map(({ player, stats: s }) => (
            <tr key={player.id}>
              <td><Link to={`/players/${player.id}`}><b>{player.nickname}</b></Link></td>
              <td>{s.kills}–{s.deaths}</td>
              <td>{s.assists}</td>
              <td className={s.kills > s.deaths ? 'good' : s.kills < s.deaths ? 'bad' : ''}>{signed(s.kills - s.deaths)}</td>
              <td>{s.kd.toFixed(2)}</td>
              <td>{s.adr.toFixed(1)}</td>
              <td>{s.kast.toFixed(1)}%</td>
              <td>{s.hsPercent.toFixed(0)}%</td>
              <td>{s.firstKills}–{s.firstDeaths}</td>
              <td className={ratingClass(s.rating)}><b>{s.rating.toFixed(2)}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Статистика сыгранного матча: за все карты или по отдельности. */
export function MatchStatistics({ match }: { match: Match }) {
  const query = useData<MatchStats>(`/matches/${match.id}/stats`)
  const [tab, setTab] = useState('all')

  return (
    <Section title="Статистика игроков">
      <Load query={query}>
        {(data) => {
          if (!data.total.length) return <Empty>Статистика этого матча ещё не внесена</Empty>
          const map = data.maps.find((m) => String(m.id) === tab)
          const lines = map ? map.players : data.total
          return (
            <div className="stack">
              <Tabs
                items={[['all', 'Все карты'], ...data.maps.map((m): [string, string] => [String(m.id), `${m.mapName} ${m.score1}:${m.score2}`])]}
                value={tab}
                onChange={setTab}
              />
              {lines.length ? (
                [match.team1, match.team2].map(
                  (team) => team && <Scoreboard key={team.id} team={team} lines={lines.filter((l) => l.teamId === team.id)} />,
                )
              ) : (
                <Empty>Для этой карты статистика не внесена</Empty>
              )}
            </div>
          )
        }}
      </Load>
    </Section>
  )
}

const compared: { label: string; key: keyof FormPlayer['stats']; digits: number; suffix?: string; lower?: boolean; signed?: boolean }[] = [
  { label: 'Рейтинг', key: 'rating', digits: 2 },
  { label: 'Убийства за раунд', key: 'kpr', digits: 2 },
  { label: 'Смерти за раунд', key: 'dpr', digits: 2, lower: true },
  { label: 'KAST', key: 'kast', digits: 1, suffix: '%' },
  { label: 'Раунды с мульти-киллом', key: 'multiKillPercent', digits: 1, suffix: '%' },
  { label: 'Разница первых убийств на 100 раундов', key: 'openingDiff', digits: 1, signed: true },
  { label: 'Урон за раунд (ADR)', key: 'adr', digits: 1 },
  { label: 'Убийства в голову', key: 'hsPercent', digits: 1, suffix: '%' },
]

function Portrait({ player }: { player: FormPlayer }) {
  return player.photoUrl
    ? <img className="portrait" src={player.photoUrl} alt="" />
    : <span className="portrait">{player.nickname.slice(0, 2).toUpperCase()}</span>
}

function Lineup({ team, selected, onSelect }: { team: FormTeam; selected: number; onSelect: (id: number) => void }) {
  return (
    <div className="lineup">
      <div className="row between lineup-head">
        <Link to={`/teams/${team.slug}`} className="team"><Crest team={team} size={28} /> {team.name}</Link>
        {team.ranking && <span className="badge">#{team.ranking} в рейтинге</span>}
      </div>
      <div className="lineup-players">
        {team.players.map((p) => (
          <button key={p.id} type="button" aria-pressed={p.id === selected} onClick={() => onSelect(p.id)}>
            {p.role === 'IGL' && <span className="role-icon" title={roleName.IGL}><Crown size={13} /></span>}
            {p.role === 'AWPER' && <span className="role-icon" title={roleName.AWPER}><Crosshair size={13} /></span>}
            <Portrait player={p} />
            <span>{p.nickname}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function Side({ player }: { player: FormPlayer }) {
  return (
    <div className="compare-side">
      <Portrait player={player} />
      <h3>{player.nickname}</h3>
      <span className="muted small">{player.stats.maps ? `Карт: ${player.stats.maps}` : 'Нет сыгранных карт'}</span>
      <Link className="btn mini" to={`/players/${player.id}`}>Профиль</Link>
    </div>
  )
}

/** Сравнение любого игрока первой команды с любым игроком второй. */
export function PlayerComparison({ matchId }: { matchId: number }) {
  const query = useData<{ days: number; teams: (FormTeam | null)[] }>(`/matches/${matchId}/form`)
  const [picked, setPicked] = useState<(number | null)[]>([null, null])

  return (
    <Section title="Составы и сравнение игроков">
      <Load query={query}>
        {({ days, teams }) => {
          const [first, second] = teams
          if (!first?.players.length || !second?.players.length) return <Empty>Составы ещё не определены</Empty>
          // по умолчанию — лучшие по рейтингу
          const best = (team: FormTeam) => team.players.reduce((a, b) => (b.stats.rating > a.stats.rating ? b : a))
          const [left, right] = [first, second].map((team, i) => team.players.find((p) => p.id === picked[i]) ?? best(team))

          return (
            <div className="stack">
              <Lineup team={first} selected={left.id} onSelect={(id) => setPicked([id, picked[1]])} />
              <div className="compare">
                <Side player={left} />
                <div className="compare-stats">
                  <h3>Ключевые показатели</h3>
                  <div className="muted small">За последние {days} дней</div>
                  {compared.map((row) => {
                    const values = [left, right].map((p) => (p.stats.maps ? (p.stats[row.key] as number) : null))
                    const [a, b] = values
                    const winner = a === null || b === null || a === b ? -1 : (a > b) !== !!row.lower ? 0 : 1
                    const show = (v: number | null) =>
                      v === null ? '–' : `${row.signed && v > 0 ? '+' : ''}${v.toFixed(row.digits)}${row.suffix ?? ''}`
                    return (
                      <div className="compare-row" key={row.key}>
                        <span className={winner === 0 ? 'best' : ''}>{show(a)}</span>
                        <small>{row.label}</small>
                        <span className={winner === 1 ? 'best' : ''}>{show(b)}</span>
                      </div>
                    )
                  })}
                </div>
                <Side player={right} />
              </div>
              <Lineup team={second} selected={right.id} onSelect={(id) => setPicked([picked[0], id])} />
            </div>
          )
        }}
      </Load>
    </Section>
  )
}
