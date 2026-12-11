import { serializable } from '../lib/prisma'
import { badRequest, conflict, notFound } from '../lib/errors'
import { resolveSeries, type MapScore } from './series'
import { syncPrizes } from './prizes'

export type ResultInput = {
  score1?: number
  score2?: number
  maps?: (MapScore & { mapName: string; pickedById?: number | null })[]
  bans?: { teamId: number; mapName: string }[]
}

/** Фиксирует результат: счёт, карты, продвижение победителя по сетке и проверка прогнозов. */
export function applyResult(matchId: number, input: ResultInput) {
  return serializable(async (db) => {
    const match = await db.match.findUnique({ where: { id: matchId }, include: { stage: true, nextMatch: true } })
    if (!match) throw notFound('Матч')
    const { team1Id, team2Id } = match
    if (!team1Id || !team2Id) throw conflict('Участники матча ещё не определены')

    const { score1, score2, winnerSide } = resolveSeries(match.bestOf, input)
    const winnerId = winnerSide === 1 ? team1Id : team2Id

    if (match.status === 'FINISHED' && match.winnerId !== winnerId) {
      if (match.nextMatch && match.nextMatch.status !== 'SCHEDULED') {
        throw conflict('Следующий матч сетки уже начался — победителя изменить нельзя')
      }
      if (
        match.stage.format === 'SWISS' &&
        (await db.match.count({ where: { stageId: match.stageId, round: { gt: match.round } } }))
      ) {
        throw conflict('Следующий раунд уже создан — победителя изменить нельзя')
      }
    }

    if (input.maps?.some((m) => m.pickedById && m.pickedById !== team1Id && m.pickedById !== team2Id)) {
      throw badRequest('Карту может выбрать только участник матча')
    }

    if (input.maps && new Set(input.maps.map((m) => m.mapName)).size !== input.maps.length) {
      throw badRequest('Одну карту нельзя сыграть дважды за матч')
    }

    await db.match.update({ where: { id: matchId }, data: { score1, score2, winnerId, status: 'FINISHED' } })

    if (input.bans) {
      if (input.bans.some((b) => b.teamId !== team1Id && b.teamId !== team2Id)) {
        throw badRequest('Убрать карту может только участник матча')
      }
      const names = input.bans.map((b) => b.mapName)
      const playedNames = input.maps ?? (await db.matchMap.findMany({ where: { matchId } }))
      if (new Set(names).size !== names.length || playedNames.some((m) => names.includes(m.mapName))) {
        throw badRequest('Карту нельзя убрать дважды или убрать сыгранную')
      }
      await db.mapBan.deleteMany({ where: { matchId } })
      await db.mapBan.createMany({ data: input.bans.map((b) => ({ ...b, matchId })) })
    } else if (input.maps) {
      // если карту всё же сыграли, прежний бан на неё был ошибкой
      await db.mapBan.deleteMany({ where: { matchId, mapName: { in: input.maps.map((m) => m.mapName) } } })
    }

    if (input.maps) {
      // карты обновляются на месте, чтобы исправление счёта не стирало статистику игроков
      await db.matchMap.deleteMany({ where: { matchId, order: { gt: input.maps.length } } })
      for (const [i, map] of input.maps.entries()) {
        const key = { matchId_order: { matchId, order: i + 1 } }
        const old = await db.matchMap.findUnique({ where: key })
        // другая карта на этом месте — прежняя статистика к ней не относится
        if (old && old.mapName !== map.mapName) await db.playerMapStats.deleteMany({ where: { matchMapId: old.id } })
        await db.matchMap.upsert({ where: key, create: { ...map, matchId, order: i + 1 }, update: map })
      }
    }

    if (match.nextMatch) {
      const slot = match.nextMatchSlot === 1 ? 'team1Id' : 'team2Id'
      const previous = match.nextMatch[slot]
      if (previous !== winnerId) {
        // соперник в следующем матче изменился — старые прогнозы на него недействительны
        if (previous) await db.prediction.deleteMany({ where: { matchId: match.nextMatch.id } })
        await db.match.update({ where: { id: match.nextMatch.id }, data: { [slot]: winnerId } })
      }
    }

    await db.prediction.updateMany({ where: { matchId, predictedWinnerId: winnerId }, data: { isCorrect: true } })
    await db.prediction.updateMany({
      where: { matchId, predictedWinnerId: { not: winnerId } },
      data: { isCorrect: false },
    })

    await syncPrizes(db, match.stage.tournamentId)
  })
}
