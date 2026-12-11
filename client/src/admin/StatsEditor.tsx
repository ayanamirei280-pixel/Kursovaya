import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, errorText, useData } from '../api/client'
import type { Match, MatchStats, StatLine, TeamBrief } from '../api/types'
import { Crest, Load } from '../components/ui'
import { Choice } from './controls'

const columns = [
  ['kills', 'Убийства', 'Убийства'],
  ['deaths', 'Смерти', 'Смерти'],
  ['assists', 'Ассисты', 'Ассисты'],
  ['headshots', 'В голову', 'Убийства в голову'],
  ['adr', 'ADR', 'Средний урон за раунд'],
  ['kast', 'KAST %', 'KAST в процентах'],
  ['firstKills', '1-е убийства', 'Первые убийства раунда'],
  ['firstDeaths', '1-е смерти', 'Первые смерти раунда'],
  ['multiKillRounds', 'Мульти', 'Раунды с 2+ убийствами'],
  ['tradeKills', 'Размены', 'Убийства в размен (необязательно)'],
  ['clutchesWon', 'Клатчи', 'Выигранные клатчи (необязательно)'],
  ['awpKills', 'AWP', 'Убийства из AWP (необязательно)'],
  ['utilityDamage', 'Гранаты', 'Урон гранатами за карту (необязательно)'],
] as const

/** пустое значение этих полей означает «не внесено», а не ноль */
const OPTIONAL = new Set<string>(['tradeKills', 'clutchesWon', 'awpKills', 'utilityDamage'])
const REQUIRED = ['kills', 'deaths', 'adr', 'kast']

type Values = Record<string, string>
type Roster = { playerId: number; teamId: number; nickname: string; photoUrl?: string | null }

function MapForm({ match, mapId, saved, roster }: { match: Match; mapId: number; saved: StatLine[]; roster: Roster[] }) {
  const queries = useQueryClient()
  const [values, setValues] = useState<Record<number, Values>>(() =>
    Object.fromEntries(
      saved.map((line) => {
        const source: Record<string, number | null> = { ...line.stats, ...line.extra, multiKillRounds: line.multiKillRounds }
        return [line.player.id, Object.fromEntries(columns.map(([key]) => [key, String(source[key] ?? '')]))]
      }),
    ),
  )
  // уже сохранённые игроки остаются в форме, даже если ушли из команды
  const rows: Roster[] = [
    ...saved.map((l) => ({ playerId: l.player.id, teamId: l.teamId, nickname: l.player.nickname, photoUrl: l.player.photoUrl })),
    ...roster.filter((r) => !saved.some((l) => l.player.id === r.playerId)),
  ].sort((a, b) => a.playerId - b.playerId)

  // строки без заполненных K, D, ADR и KAST считаются «не играл»
  const filled = (r: Roster) => REQUIRED.some((key) => values[r.playerId]?.[key])

  const save = useMutation({
    mutationFn: () =>
      api.put(`/matches/${match.id}/maps/${mapId}/stats`, {
        players: rows.filter(filled).map((r) => ({
          playerId: r.playerId,
          teamId: r.teamId,
          ...Object.fromEntries(
            columns.map(([key]) => {
              const value = values[r.playerId]?.[key] ?? ''
              return [key, value === '' && OPTIONAL.has(key) ? null : Number(value || 0)]
            }),
          ),
        })),
      }),
    onSuccess: () => queries.invalidateQueries(),
  })

  const teams = [match.team1, match.team2].filter((t): t is TeamBrief => !!t)

  return (
    <div className="stack">
      {teams.map((team) => {
        const own = rows.filter((r) => r.teamId === team.id)
        const done = own.filter(filled).length
        return (
          <div key={team.id} className="stats-team">
            <div className="row between">
              <span className="team"><Crest team={team} size={28} /> {team.name}</span>
              <span className={`badge${done >= 5 ? ' win' : ''}`}>Заполнено {done} из {Math.min(own.length, 5)}</span>
            </div>
            <div className="table-wrap">
              <table className="stats-input">
                <thead>
                  <tr>
                    <th>Игрок</th>
                    {columns.map(([key, label, title]) => <th key={key} title={title} className={OPTIONAL.has(key) ? 'optional' : ''}>{label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {own.map((r) => (
                    <tr key={r.playerId}>
                      <td>
                        <span className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                          {r.photoUrl ? <img className="portrait mini" src={r.photoUrl} alt="" /> : <span className="portrait mini">{r.nickname.slice(0, 2).toUpperCase()}</span>}
                          <b>{r.nickname}</b>
                        </span>
                      </td>
                      {columns.map(([key, , title]) => (
                        <td key={key}>
                          <input
                            aria-label={`${r.nickname}: ${title}`}
                            type="number"
                            min={0}
                            step={key === 'adr' || key === 'kast' ? 0.1 : 1}
                            value={values[r.playerId]?.[key] ?? ''}
                            onChange={(e) =>
                              setValues((all) => ({ ...all, [r.playerId]: { ...all[r.playerId], [key]: e.target.value } }))
                            }
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      })}
      <div className="row">
        <button type="button" className="btn primary" disabled={save.isPending} onClick={() => save.mutate()}>
          Сохранить статистику карты
        </button>
        {save.error && <span className="error">{errorText(save.error)}</span>}
        {save.isSuccess && <span className="small good">✓ Сохранено</span>}
      </div>
    </div>
  )
}

/** Ввод статистики игроков для сыгранных карт матча. */
export function StatsEditor({ match }: { match: Match }) {
  const stats = useData<MatchStats>(`/matches/${match.id}/stats`)
  const detail = useData<Match>(`/matches/${match.id}`)
  const [picked, setPicked] = useState('')

  return (
    <Load query={stats}>
      {({ maps }) => (
        <Load query={detail}>
          {(full) => {
            if (!maps.length) return <div className="muted small">Сначала внесите результат по картам.</div>
            const map = maps.find((m) => String(m.id) === picked) ?? maps[0]
            const roster = [full.team1, full.team2].flatMap((team) =>
              (team?.players ?? [])
                .filter((p) => p.role !== 'COACH')
                .map((p) => ({ playerId: p.id, teamId: team!.id, nickname: p.nickname, photoUrl: p.photoUrl })),
            )
            return (
              <div className="stack">
                <Choice
                  label="Карта"
                  options={maps.map((m): [string, string] => [String(m.id), `${m.players.length ? '✓ ' : ''}${m.mapName} ${m.score1}:${m.score2}`])}
                  value={String(map.id)}
                  onChange={setPicked}
                />
                <MapForm key={map.id} match={match} mapId={map.id} saved={map.players} roster={roster} />
              </div>
            )
          }}
        </Load>
      )}
    </Load>
  )
}
