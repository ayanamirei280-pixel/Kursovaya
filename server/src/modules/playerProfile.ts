import { Router } from 'express'
import { prisma } from '../lib/prisma'
import { notFound } from '../lib/errors'
import { parseId } from '../lib/utils'
import { teamBrief } from '../services/matchView'
import { summarize } from '../services/playerStats'
import { skillScores } from '../services/playerProfile'
import { MIN_MAPS } from '../services/teamHistory'

export const playerProfileRouter = Router()

const DAYS = 90
const SQUAD = 5

const tournamentBrief = { id: true, name: true, slug: true, logoUrl: true, status: true, endDate: true }
const matchShape = {
  team1: { select: teamBrief },
  team2: { select: teamBrief },
  stage: { select: { tournament: { select: tournamentBrief } } },
}
const statShape = { matchMap: { select: { score1: true, score2: true, matchId: true } } }

const withRounds = <T extends { matchMap: { score1: number; score2: number } }>(row: T) => ({
  ...row,
  rounds: row.matchMap.score1 + row.matchMap.score2,
})

/** Лучший по рейтингу игрок каждого завершённого турнира. */
async function tournamentMvps(tournamentIds: number[]) {
  const winners = new Map<number, number>()
  for (const id of tournamentIds) {
    const rows = await prisma.playerMapStats.findMany({
      where: { matchMap: { match: { status: 'FINISHED', stage: { tournamentId: id } } } },
      include: statShape,
    })
    const ranked = [...Map.groupBy(rows.map(withRounds), (r) => r.playerId)]
      .filter(([, own]) => own.length >= MIN_MAPS)
      .map(([playerId, own]) => ({ playerId, rating: summarize(own).rating }))
      .sort((a, b) => b.rating - a.rating)
    if (ranked.length) winners.set(id, ranked[0].playerId)
  }
  return winners
}

/** Всё для страницы игрока: показатели за 90 дней, достижения и матчи. */
playerProfileRouter.get('/:id/profile', async (req, res) => {
  const player = await prisma.player.findUnique({
    where: { id: parseId(req.params.id) },
    include: { team: { select: { ...teamBrief, ranking: true } } },
  })
  if (!player) throw notFound('Игрок')

  const now = new Date()
  const since = new Date(now.getTime() - DAYS * 86_400_000)
  const recentRows = await prisma.playerMapStats.findMany({
    where: { matchMap: { match: { status: 'FINISHED', scheduledAt: { gte: since, lte: now } } } },
    include: statShape,
  })
  const byPlayer = Map.groupBy(recentRows.map(withRounds), (r) => r.playerId)
  const own = byPlayer.get(player.id) ?? []
  const pool = new Map([...byPlayer].filter(([, rows]) => rows.length >= MIN_MAPS))
  const ranking = [...pool]
    .map(([playerId, rows]) => ({ playerId, rating: summarize(rows).rating }))
    .sort((a, b) => b.rating - a.rating)
  const position = ranking.findIndex((r) => r.playerId === player.id) + 1

  // за какую команду игрок играл каждый матч — после трансфера это не меняется
  const career = await prisma.playerMapStats.findMany({
    where: { playerId: player.id },
    select: { teamId: true, matchMap: { select: { matchId: true, match: { select: { stage: { select: { tournamentId: true } } } } } } },
  })
  const sideByMatch = new Map(career.map((r) => [r.matchMap.matchId, r.teamId]))
  const entries = new Map(career.map((r) => [`${r.matchMap.match.stage.tournamentId}:${r.teamId}`, { tournamentId: r.matchMap.match.stage.tournamentId, teamId: r.teamId }]))

  const placements = entries.size
    ? await prisma.tournamentTeam.findMany({
        where: { OR: [...entries.values()], placement: { not: null } },
        include: { tournament: { select: tournamentBrief } },
      })
    : []
  const played = await prisma.tournament.findMany({
    where: { id: { in: [...entries.values()].map((e) => e.tournamentId) }, status: 'FINISHED' },
    select: tournamentBrief,
  })
  const mvps = await tournamentMvps(played.map((t) => t.id))

  const involved = [
    { id: { in: [...sideByMatch.keys()] } },
    ...(player.teamId ? [{ team1Id: player.teamId }, { team2Id: player.teamId }] : []),
  ]
  const [upcoming, finished] = await Promise.all([
    player.teamId
      ? prisma.match.findMany({
          where: { status: { in: ['SCHEDULED', 'LIVE'] }, OR: [{ team1Id: player.teamId }, { team2Id: player.teamId }] },
          include: matchShape,
          orderBy: { scheduledAt: 'asc' },
          take: 3,
        })
      : [],
    prisma.match.findMany({
      where: { status: 'FINISHED', OR: involved },
      include: matchShape,
      orderBy: { scheduledAt: 'desc' },
      take: 8,
    }),
  ])

  const matches = [...upcoming.reverse(), ...finished].map((m) => {
    const side = sideByMatch.get(m.id) ?? player.teamId
    const home = m.team1Id === side
    return {
      id: m.id,
      status: m.status,
      scheduledAt: m.scheduledAt,
      tournament: m.stage.tournament.name,
      opponent: home ? m.team2 : m.team1,
      score: home ? m.score1 : m.score2,
      opponentScore: home ? m.score2 : m.score1,
      won: m.status === 'FINISHED' ? m.winnerId === side : null,
    }
  })

  const trophies = placements
    .filter((p) => p.tournament.status === 'FINISHED')
    .sort((a, b) => b.tournament.endDate.getTime() - a.tournament.endDate.getTime())

  res.json({
    data: {
      player,
      days: DAYS,
      minMaps: MIN_MAPS,
      stats: summarize(own),
      skills: skillScores(player.id, pool),
      rank: position ? { position, total: ranking.length } : null,
      // состав из пяти человек делит командные призовые поровну
      prizeMoney: Math.round(trophies.reduce((n, t) => n + (t.prize ?? 0), 0) / SQUAD),
      // на полку трофеев попадают только первые четыре места
      trophies: trophies.filter((t) => t.placement! <= 4).map((t) => ({ tournament: t.tournament, placement: t.placement! })),
      mvps: played.filter((t) => mvps.get(t.id) === player.id),
      matches,
    },
  })
})
