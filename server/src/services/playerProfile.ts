/** Строка статистики на одной карте вместе с числом раундов. */
export type SkillLine = {
  rounds: number
  kills: number
  adr: number
  firstKills: number
  firstDeaths: number
  tradeKills: number | null
  clutchesWon: number | null
  awpKills: number | null
  utilityDamage: number | null
}

type Measure = (lines: SkillLine[]) => number | null

const total = (lines: SkillLine[], value: (l: SkillLine) => number) => lines.reduce((n, l) => n + value(l), 0)
const perRound = (lines: SkillLine[], value: (l: SkillLine) => number) => {
  const rounds = total(lines, (l) => l.rounds)
  return rounds ? total(lines, value) / rounds : null
}
/** Для необязательных показателей учитываются только карты, где они внесены. */
const optional =
  (key: 'tradeKills' | 'clutchesWon' | 'awpKills' | 'utilityDamage'): Measure =>
  (lines) =>
    perRound(lines.filter((l) => l[key] !== null), (l) => l[key]!)

export const SKILLS: { key: string; label: string; hint: string; measures: Measure[] }[] = [
  {
    key: 'firepower',
    label: 'Огневая мощь',
    hint: 'Убийства и урон за раунд',
    measures: [(l) => perRound(l, (x) => x.kills), (l) => perRound(l, (x) => x.adr * x.rounds)],
  },
  {
    key: 'entry',
    label: 'Вход на точку',
    hint: 'Как часто участвует в первой дуэли раунда',
    measures: [(l) => perRound(l, (x) => x.firstKills + x.firstDeaths)],
  },
  { key: 'trading', label: 'Размены', hint: 'Убийства в размен за раунд', measures: [optional('tradeKills')] },
  {
    key: 'opening',
    label: 'Опенинги',
    hint: 'Первые убийства за раунд и доля выигранных первых дуэлей',
    measures: [
      (l) => perRound(l, (x) => x.firstKills),
      (l) => {
        const duels = total(l, (x) => x.firstKills + x.firstDeaths)
        return duels ? total(l, (x) => x.firstKills) / duels : null
      },
    ],
  },
  { key: 'closing', label: 'Клатчи', hint: 'Выигранные клатчи за раунд', measures: [optional('clutchesWon')] },
  { key: 'sniping', label: 'Снайпинг', hint: 'Убийства из AWP за раунд', measures: [optional('awpKills')] },
  { key: 'utility', label: 'Гранаты', hint: 'Урон гранатами за раунд', measures: [optional('utilityDamage')] },
]

/** Доля остальных игроков, которых обходит значение, по шкале 0–100. */
export function percentile(value: number, all: number[]) {
  if (all.length < 2) return null
  const below = all.filter((v) => v < value).length
  const equal = all.filter((v) => v === value).length - 1
  return Math.round(((below + Math.max(equal, 0) / 2) / (all.length - 1)) * 100)
}

/** Оценки игрока относительно всех игроков с достаточным числом карт. */
export function skillScores(playerId: number, pool: Map<number, SkillLine[]>) {
  const own = pool.get(playerId)
  return SKILLS.map(({ key, label, hint, measures }) => {
    const scores = measures.flatMap((measure) => {
      const value = own ? measure(own) : null
      if (value === null) return []
      const all = [...pool.values()].map(measure).filter((v) => v !== null)
      const score = percentile(value, all)
      return score === null ? [] : [score]
    })
    return { key, label, hint, score: scores.length ? Math.round(scores.reduce((a, b) => a + b) / scores.length) : null }
  })
}
