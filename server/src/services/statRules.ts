import { z } from 'zod'
import { badRequest } from '../lib/errors'

const count = z.number().int().min(0).max(200)

/** Показатели игрока на одной карте — общие для ввода по матчу и правки в профиле. */
export const lineSchema = z.object({
  kills: count,
  deaths: count,
  assists: count,
  headshots: count.default(0),
  adr: z.number().min(0).max(500),
  kast: z.number().min(0).max(100),
  firstKills: count.default(0),
  firstDeaths: count.default(0),
  multiKillRounds: count.default(0),
  tradeKills: count.nullish(),
  clutchesWon: count.nullish(),
  awpKills: count.nullish(),
  utilityDamage: z.number().int().min(0).max(20_000).nullish(),
})

export type Line = z.infer<typeof lineSchema>

/** Проверка правдоподобия: показатели не должны противоречить числу раундов карты. */
export function checkLine(name: string, row: Line, rounds: number) {
  if (row.deaths > rounds) throw badRequest(`${name}: смертей больше, чем раундов (${rounds})`)
  if (row.kills > rounds * 5) throw badRequest(`${name}: слишком много убийств для ${rounds} раундов`)
  if (row.headshots > row.kills) throw badRequest(`${name}: хедшотов больше, чем убийств`)
  if (row.multiKillRounds > Math.min(rounds, row.kills / 2)) throw badRequest(`${name}: проверьте мульти-киллы`)
  if ((row.tradeKills ?? 0) > row.kills || (row.awpKills ?? 0) > row.kills) {
    throw badRequest(`${name}: разменов и убийств из AWP не может быть больше, чем убийств`)
  }
  if ((row.clutchesWon ?? 0) > rounds) throw badRequest(`${name}: клатчей больше, чем раундов (${rounds})`)
  if (row.firstKills > rounds || row.firstDeaths > rounds) {
    throw badRequest(`${name}: первых убийств или смертей больше, чем раундов (${rounds})`)
  }
}
