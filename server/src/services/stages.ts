import type { Prisma, Stage } from '@prisma/client'
import { prisma, serializable } from '../lib/prisma'
import { badRequest, conflict, notFound } from '../lib/errors'
import { pairSwiss, swissStandings, type PlayedMatch, type SwissTeam } from './swiss'
import { buildBracket, isPowerOfTwo } from './bracket'

type Db = Prisma.TransactionClient

const MATCH_GAP_MS = 3 * 60 * 60 * 1000

async function tournamentSeeds(db: Db, tournamentId: number): Promise<SwissTeam[]> {
  const rows = await db.tournamentTeam.findMany({
    where: { tournamentId },
    orderBy: [{ seed: { sort: 'asc', nulls: 'last' } }, { teamId: 'asc' }],
  })
  return rows.map((r, i) => ({ teamId: r.teamId, seed: r.seed ?? i + 1 }))
}

async function swissData(db: Db, stage: Stage) {
  const matches = await db.match.findMany({ where: { stageId: stage.id } })
  const played = matches.filter((m): m is typeof m & PlayedMatch => m.team1Id !== null && m.team2Id !== null)
  // участники — те, кто играл в первом раунде; до генерации это все команды турнира
  const first = new Set(played.filter((m) => m.round === 1).flatMap((m) => [m.team1Id, m.team2Id]))
  const seeds = (await tournamentSeeds(db, stage.tournamentId)).filter((t) => !first.size || first.has(t.teamId))
  return { matches, played, seeds, standings: swissStandings(seeds, played) }
}

export async function stageStandings(stageId: number) {
  const stage = await prisma.stage.findUnique({ where: { id: stageId } })
  if (!stage) throw notFound('Стадия')
  if (stage.format !== 'SWISS') return []
  const { standings } = await swissData(prisma, stage)
  const teams = await prisma.team.findMany({
    where: { id: { in: standings.map((s) => s.teamId) } },
    select: { id: true, name: true, slug: true, tag: true, logoUrl: true },
  })
  return standings.map((s) => ({ ...s, team: teams.find((t) => t.id === s.teamId)! }))
}

async function generateSwissRound(db: Db, stage: Stage, startAt: Date) {
  const { matches, played, seeds, standings } = await swissData(db, stage)
  if (matches.length === 0 && (seeds.length === 0 || seeds.length % 8 !== 0)) {
    throw badRequest('Для Swiss-стадии нужно 8, 16 или 32 команды в турнире')
  }
  if (matches.some((m) => m.status !== 'FINISHED')) throw conflict('Сначала внесите результаты текущего раунда')
  if (standings.every((s) => s.status !== 'ACTIVE')) throw conflict('Swiss-стадия уже завершена')

  const round = Math.max(0, ...matches.map((m) => m.round)) + 1
  const pairs = pairSwiss(standings, played)
  await db.match.createMany({
    data: pairs.map(([team1Id, team2Id], i) => ({
      stageId: stage.id,
      round,
      bracketPosition: i,
      team1Id,
      team2Id,
      bestOf: stage.bestOf,
      scheduledAt: new Date(startAt.getTime() + i * MATCH_GAP_MS),
    })),
  })
}

async function defaultPlayoffTeams(db: Db, stage: Stage) {
  const swiss = await db.stage.findFirst({
    where: { tournamentId: stage.tournamentId, format: 'SWISS', order: { lt: stage.order } },
    orderBy: { order: 'desc' },
  })
  if (!swiss) return (await tournamentSeeds(db, stage.tournamentId)).map((t) => t.teamId)
  const { matches, standings } = await swissData(db, swiss)
  if (matches.length === 0 || standings.some((s) => s.status === 'ACTIVE')) {
    throw conflict('Swiss-стадия ещё не завершена')
  }
  return standings.filter((s) => s.status === 'ADVANCED').map((s) => s.teamId)
}

async function generateBracket(db: Db, stage: Stage, startAt: Date, teamIds?: number[]) {
  if (await db.match.count({ where: { stageId: stage.id } })) throw conflict('Сетка уже создана')
  const ids = teamIds ?? (await defaultPlayoffTeams(db, stage))
  if (!isPowerOfTwo(ids.length) || new Set(ids).size !== ids.length) {
    throw badRequest('Для сетки нужно 2, 4, 8, 16… разных команд')
  }

  const slots = buildBracket(ids)
  const created = new Map<string, number>()
  // с финала к первому раунду, чтобы nextMatchId уже существовал
  for (const slot of [...slots].sort((a, b) => b.round - a.round || a.position - b.position)) {
    const index = slots.indexOf(slot)
    const match = await db.match.create({
      data: {
        stageId: stage.id,
        round: slot.round,
        bracketPosition: slot.position,
        team1Id: slot.team1Id,
        team2Id: slot.team2Id,
        bestOf: stage.bestOf,
        scheduledAt: new Date(startAt.getTime() + index * MATCH_GAP_MS),
        nextMatchId: slot.next ? created.get(`${slot.round + 1}:${slot.next.position}`)! : null,
        nextMatchSlot: slot.next?.slot ?? null,
      },
    })
    created.set(`${slot.round}:${slot.position}`, match.id)
  }
}

export function generateStage(stageId: number, options: { startAt?: Date; teamIds?: number[] }) {
  const startAt = options.startAt ?? new Date(Date.now() + 24 * 60 * 60 * 1000)
  return serializable(async (db) => {
    const stage = await db.stage.findUnique({ where: { id: stageId } })
    if (!stage) throw notFound('Стадия')
    if (stage.format === 'SWISS') await generateSwissRound(db, stage, startAt)
    else await generateBracket(db, stage, startAt, options.teamIds)
    return db.match.findMany({ where: { stageId }, orderBy: [{ round: 'asc' }, { bracketPosition: 'asc' }] })
  })
}
