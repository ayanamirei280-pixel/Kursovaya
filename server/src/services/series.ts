import { badRequest } from '../lib/errors'

export type MapScore = { score1: number; score2: number }

export const winsNeeded = (bestOf: number) => Math.floor(bestOf / 2) + 1

/** Проверяет итог серии BO1/BO3/BO5 и возвращает счёт по картам и победившую сторону. */
export function resolveSeries(bestOf: number, input: { maps?: MapScore[]; score1?: number; score2?: number }) {
  const need = winsNeeded(bestOf)
  let score1 = input.score1 ?? 0
  let score2 = input.score2 ?? 0

  if (input.maps?.length) {
    score1 = 0
    score2 = 0
    for (const map of input.maps) {
      if (map.score1 === map.score2) throw badRequest('На карте не может быть ничьей')
      if (score1 === need || score2 === need) throw badRequest('Лишняя карта: серия уже решена')
      if (map.score1 > map.score2) score1++
      else score2++
    }
  }

  if (Math.max(score1, score2) !== need || Math.min(score1, score2) >= need) {
    throw badRequest(`Для BO${bestOf} победитель должен выиграть ровно ${need} карт(ы)`)
  }
  return { score1, score2, winnerSide: score1 > score2 ? (1 as const) : (2 as const) }
}
