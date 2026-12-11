import { Router } from 'express'
import { z } from 'zod'
import type { Player, PlayerMapStats } from '@prisma/client'
import { prisma, serializable } from '../lib/prisma'
import { badRequest, notFound } from '../lib/errors'
import { parseId } from '../lib/utils'
import { requireAdmin } from '../middleware/auth'
import { summarize, type MapLine } from '../services/playerStats'
import { teamBrief } from '../services/matchView'
import { checkLine, lineSchema } from '../services/statRules'
import { MAP_POOL, MIN_MAPS, mapStats, winStreak } from '../services/teamHistory'

export const matchStatsRouter = Router()

const FORM_DAYS = 90
const EXTRA = ['tradeKills', 'clutchesWon', 'awpKills', 'utilityDamage'] as const

type Row = PlayerMapStats & { player: Player; matchMap: { score1: number; score2: number } }

const toLine = (row: Row): MapLine => ({ ...row, rounds: row.matchMap.score1 + row.matchMap.score2 })

const brief = (p: Player) => ({
  id: p.id,
  nickname: p.nickname,
  country: p.country,
  photoUrl: p.photoUrl,
  role: p.role,
})

/** Строки по игрокам для набора карт, лучшие по рейтингу — первыми. */
function scoreboard(rows: Row[]) {
  const byPlayer = Map.groupBy(rows, (r) => r.playerId)
  return [...byPlayer.values()]
    .map((own) => ({
      teamId: own[0].teamId,
      player: brief(own[0].player),
      // сырые значения нужны форме редактирования одной карты
      multiKillRounds: own.reduce((n, r) => n + r.multiKillRounds, 0),
      extra: Object.fromEntries(
        EXTRA.map((key) => {
          const known = own.filter((r) => r[key] !== null)
          return [key, known.length ? known.reduce((n, r) => n + r[key]!, 0) : null]
        }),
      ),
      stats: summarize(own.map(toLine)),
    }))
    .sort((a, b) => b.stats.rating - a.stats.rating)
}

matchStatsRouter.get('/:id/stats', async (req, res) => {
  const match = await prisma.match.findUnique({
    where: { id: parseId(req.params.id) },
    include: {
      maps: {
        orderBy: { order: 'asc' },
        include: {
          stats: { include: { player: true, matchMap: { select: { score1: true, score2: true } } } },
        },
      },
    },
  })
  if (!match) throw notFound('Матч')

  res.json({
    data: {
      total: scoreboard(match.maps.flatMap((m) => m.stats)),
      maps: match.maps.map(({ stats, ...map }) => ({ ...map, players: scoreboard(stats) })),
    },
  })
})

/** Условие «сыгранные за 90 дней до этого матча»; для будущего матча — к текущему моменту. */
function playedBefore(match: { id: number; scheduledAt: Date }) {
  const until = new Date(Math.min(match.scheduledAt.getTime(), Date.now()))
  const since = new Date(until.getTime() - FORM_DAYS * 86_400_000)
  return { id: { not: match.id }, status: 'FINISHED' as const, scheduledAt: { gte: since, lte: until } }
}

/** История обеих команд: последние матчи, серия побед и статистика по картам. */
matchStatsRouter.get('/:id/history', async (req, res) => {
  const match = await prisma.match.findUnique({
    where: { id: parseId(req.params.id) },
    include: { team1: { select: teamBrief }, team2: { select: teamBrief } },
  })
  if (!match) throw notFound('Матч')

  const teams = [match.team1, match.team2]
  const ids = teams.flatMap((t) => (t ? [t.id] : []))
  const played = await prisma.match.findMany({
    where: { ...playedBefore(match), OR: [{ team1Id: { in: ids } }, { team2Id: { in: ids } }] },
    include: {
      maps: true,
      bans: true,
      team1: { select: teamBrief },
      team2: { select: teamBrief },
      stage: { select: { tournament: { select: { name: true } } } },
    },
    orderBy: { scheduledAt: 'desc' },
  })
  const used = played.flatMap((m) => [...m.maps, ...m.bans].map((x) => x.mapName))
  const pool = [...new Set([...MAP_POOL, ...used])]

  res.json({
    data: {
      days: FORM_DAYS,
      minMaps: MIN_MAPS,
      teams: teams.map((team) => {
        if (!team) return null
        const own = played.filter((m) => m.team1Id === team.id || m.team2Id === team.id)
        return {
          ...team,
          streak: winStreak(team.id, own),
          maps: mapStats(team.id, own, pool),
          matches: own.map((m) => {
            const home = m.team1Id === team.id
            return {
              id: m.id,
              scheduledAt: m.scheduledAt,
              bestOf: m.bestOf,
              tournament: m.stage.tournament.name,
              opponent: home ? m.team2 : m.team1,
              score: home ? m.score1 : m.score2,
              opponentScore: home ? m.score2 : m.score1,
              won: m.winnerId === team.id,
            }
          }),
        }
      }),
    },
  })
})

/** Форма игроков обеих команд за 90 дней до матча — для сравнения. */
matchStatsRouter.get('/:id/form', async (req, res) => {
  const match = await prisma.match.findUnique({
    where: { id: parseId(req.params.id) },
    include: {
      team1: { include: { players: { orderBy: { id: 'asc' } } } },
      team2: { include: { players: { orderBy: { id: 'asc' } } } },
    },
  })
  if (!match) throw notFound('Матч')

  const teams = [match.team1, match.team2]
  const playerIds = teams.flatMap((t) => t?.players.map((p) => p.id) ?? [])
  const rows = await prisma.playerMapStats.findMany({
    where: {
      playerId: { in: playerIds },
      matchMap: { match: playedBefore(match) },
    },
    include: { player: true, matchMap: { select: { score1: true, score2: true } } },
  })

  res.json({
    data: {
      days: FORM_DAYS,
      teams: teams.map((team) =>
        team
          ? {
              id: team.id,
              name: team.name,
              slug: team.slug,
              tag: team.tag,
              logoUrl: team.logoUrl,
              ranking: team.ranking,
              players: team.players
                .filter((p) => p.role !== 'COACH')
                .map((p) => ({ ...brief(p), stats: summarize(rows.filter((r) => r.playerId === p.id).map(toLine)) })),
            }
          : null,
      ),
    },
  })
})

const statsSchema = z.object({
  players: z
    .array(lineSchema.extend({ playerId: z.number().int().positive(), teamId: z.number().int().positive() }))
    .max(20),
})

/** Заменяет статистику карты целиком (пустой список — удалить). */
matchStatsRouter.put('/:id/maps/:mapId/stats', requireAdmin, async (req, res) => {
  const matchId = parseId(req.params.id)
  const matchMapId = parseId(req.params.mapId)
  const { players } = statsSchema.parse(req.body)

  await serializable(async (db) => {
    const map = await db.matchMap.findFirst({
      where: { id: matchMapId, matchId },
      include: { match: true, stats: true },
    })
    if (!map) throw notFound('Карта')
    const teamIds = [map.match.team1Id, map.match.team2Id]
    const rounds = map.score1 + map.score2

    if (new Set(players.map((p) => p.playerId)).size !== players.length) throw badRequest('Игрок указан дважды')
    const known = await db.player.findMany({ where: { id: { in: players.map((p) => p.playerId) } } })
    for (const row of players) {
      const player = known.find((p) => p.id === row.playerId)
      if (!player) throw badRequest(`Игрок #${row.playerId} не найден`)
      const name = player.nickname
      // игрок из текущего состава или уже записанный на эту карту (после трансфера)
      const played = map.stats.some((s) => s.playerId === row.playerId && s.teamId === row.teamId)
      if (!teamIds.includes(row.teamId) || (player.teamId !== row.teamId && !played)) {
        throw badRequest(`${name}: игрок не из команды этого матча`)
      }
      checkLine(name, row, rounds)
    }
    const sum = (key: 'firstKills' | 'firstDeaths') => players.reduce((n, p) => n + p[key], 0)
    if (sum('firstKills') > rounds || sum('firstDeaths') > rounds) {
      throw badRequest('Первых убийств и смертей не может быть больше, чем раундов')
    }

    await db.playerMapStats.deleteMany({ where: { matchMapId } })
    await db.playerMapStats.createMany({ data: players.map((p) => ({ ...p, matchMapId })) })
  })
  res.status(204).end()
})
