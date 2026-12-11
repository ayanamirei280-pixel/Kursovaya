export const SWISS_TARGET = 3

export type SwissTeam = { teamId: number; seed: number }
export type PlayedMatch = { team1Id: number; team2Id: number; winnerId: number | null }
export type Standing = {
  teamId: number
  seed: number
  wins: number
  losses: number
  buchholz: number
  status: 'ADVANCED' | 'ELIMINATED' | 'ACTIVE'
}

export function swissStandings(teams: SwissTeam[], matches: PlayedMatch[]): Standing[] {
  const rows = new Map(teams.map((t) => [t.teamId, { ...t, wins: 0, losses: 0, opponents: [] as number[] }]))

  for (const m of matches) {
    const a = rows.get(m.team1Id)
    const b = rows.get(m.team2Id)
    if (!a || !b) continue
    a.opponents.push(b.teamId)
    b.opponents.push(a.teamId)
    if (m.winnerId === a.teamId) {
      a.wins++
      b.losses++
    } else if (m.winnerId === b.teamId) {
      b.wins++
      a.losses++
    }
  }

  return [...rows.values()]
    .map(({ opponents, ...row }): Standing => ({
      ...row,
      // коэффициент Бухгольца: разница побед и поражений всех соперников
      buchholz: opponents.reduce((sum, id) => sum + rows.get(id)!.wins - rows.get(id)!.losses, 0),
      status: row.wins >= SWISS_TARGET ? 'ADVANCED' : row.losses >= SWISS_TARGET ? 'ELIMINATED' : 'ACTIVE',
    }))
    .sort((a, b) => b.wins - a.wins || a.losses - b.losses || b.buchholz - a.buchholz || a.seed - b.seed)
}

const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`)

/**
 * Пары следующего раунда: только внутри группы с одинаковым счётом (сильный против слабого).
 * Если в группе нечётное число команд, последняя переходит в следующую группу.
 * Повторная встреча допускается, только когда без неё группу не разбить на пары.
 */
export function pairSwiss(standings: Standing[], matches: PlayedMatch[]): [number, number][] {
  const active = standings.filter((s) => s.status === 'ACTIVE')
  if (active.length % 2 !== 0) throw new Error('Нечётное число активных команд')
  const played = new Set(matches.map((m) => key(m.team1Id, m.team2Id)))

  const solve = (pool: Standing[], allowRematch: boolean): [number, number][] | null => {
    if (pool.length === 0) return []
    const [first, ...rest] = pool
    for (const team of [...rest].reverse()) {
      if (!allowRematch && played.has(key(first.teamId, team.teamId))) continue
      const tail = solve(rest.filter((t) => t !== team), allowRematch)
      if (tail) return [[first.teamId, team.teamId], ...tail]
    }
    return null
  }

  const groups = new Map<string, Standing[]>()
  for (const team of active) {
    const record = `${team.wins}:${team.losses}`
    groups.set(record, [...(groups.get(record) ?? []), team])
  }

  const pairs: [number, number][] = []
  let floating: Standing[] = []
  for (const group of groups.values()) {
    const pool = [...floating, ...group]
    floating = pool.length % 2 ? [pool.pop()!] : []
    pairs.push(...(solve(pool, false) ?? solve(pool, true)!))
  }
  return pairs
}
