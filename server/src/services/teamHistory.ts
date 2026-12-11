export const MAP_POOL = ['Mirage', 'Inferno', 'Nuke', 'Ancient', 'Anubis', 'Dust II', 'Train']

/** Процент побед показывается, только если карта сыграна хотя бы столько раз. */
export const MIN_MAPS = 3

export type HistoryMatch = {
  team1Id: number | null
  team2Id: number | null
  winnerId: number | null
  maps: { mapName: string; score1: number; score2: number; pickedById: number | null }[]
  bans: { teamId: number; mapName: string }[]
}

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : null)

/** Карты команды: победы, а также как часто она их выбирала и убирала. */
export function mapStats(teamId: number, matches: HistoryMatch[], pool: string[]) {
  // доли выбора и бана считаются только по матчам, где эти данные внесены
  const withPicks = matches.filter((m) => m.maps.some((map) => map.pickedById)).length
  const withBans = matches.filter((m) => m.bans.length).length

  return pool.map((mapName) => {
    let played = 0
    let wins = 0
    let picks = 0
    let bans = 0
    for (const match of matches) {
      const side = match.team1Id === teamId ? 1 : 2
      for (const map of match.maps.filter((m) => m.mapName === mapName)) {
        played++
        if ((side === 1) === map.score1 > map.score2) wins++
        if (map.pickedById === teamId) picks++
      }
      if (match.bans.some((b) => b.teamId === teamId && b.mapName === mapName)) bans++
    }
    return {
      mapName,
      played,
      wins,
      winRate: played >= MIN_MAPS ? percent(wins, played) : null,
      picks,
      pickRate: percent(picks, withPicks),
      bans,
      banRate: percent(bans, withBans),
    }
  })
}

/** Длина серии побед; matches — от новых к старым. */
export function winStreak(teamId: number, matches: HistoryMatch[]) {
  const firstLoss = matches.findIndex((m) => m.winnerId !== teamId)
  return firstLoss === -1 ? matches.length : firstLoss
}
