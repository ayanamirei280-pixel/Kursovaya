/** Показатели игрока на одной карте вместе с числом сыгранных раундов. */
export type MapLine = {
  rounds: number
  kills: number
  deaths: number
  assists: number
  headshots: number
  adr: number
  kast: number
  firstKills: number
  firstDeaths: number
  multiKillRounds: number
}

export type Summary = ReturnType<typeof summarize>

const round = (value: number, digits = 2) => Number(value.toFixed(digits))

/**
 * Сводка по любому набору карт. Доли (ADR, KAST) взвешиваются по раундам.
 * Рейтинг — открытая аппроксимация HLTV 2.0, а не официальное значение.
 */
export function summarize(lines: MapLine[]) {
  const sum = (key: keyof MapLine) => lines.reduce((total, line) => total + line[key], 0)
  const rounds = sum('rounds')
  const kills = sum('kills')
  const deaths = sum('deaths')
  const assists = sum('assists')
  const perRound = (value: number) => (rounds ? value / rounds : 0)
  const weighted = (key: 'adr' | 'kast') => perRound(lines.reduce((total, l) => total + l[key] * l.rounds, 0))

  const kpr = perRound(kills)
  const dpr = perRound(deaths)
  const adr = weighted('adr')
  const kast = weighted('kast')
  const impact = 2.13 * kpr + 0.42 * perRound(assists) - 0.41
  const rating = rounds
    ? 0.0073 * kast + 0.3591 * kpr - 0.5329 * dpr + 0.2372 * impact + 0.0032 * adr + 0.1587
    : 0

  return {
    maps: lines.length,
    rounds,
    kills,
    deaths,
    assists,
    headshots: sum('headshots'),
    firstKills: sum('firstKills'),
    firstDeaths: sum('firstDeaths'),
    kd: round(deaths ? kills / deaths : kills),
    hsPercent: round(kills ? (sum('headshots') / kills) * 100 : 0, 1),
    kpr: round(kpr),
    dpr: round(dpr),
    adr: round(adr, 1),
    kast: round(kast, 1),
    /** доля раундов с двумя и более убийствами */
    multiKillPercent: round(perRound(sum('multiKillRounds')) * 100, 1),
    /** (первые убийства − первые смерти) на 100 раундов */
    openingDiff: round(perRound(sum('firstKills') - sum('firstDeaths')) * 100, 1),
    rating: round(rating),
  }
}
