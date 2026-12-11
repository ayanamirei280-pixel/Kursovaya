import { Router } from 'express'
import { z } from 'zod'
import { MatchStatus } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { badRequest, conflict, notFound } from '../lib/errors'
import { id, pageQuery, paged, paginate, parseId } from '../lib/utils'
import { requireAdmin, requireAuth } from '../middleware/auth'
import { matchInclude, teamBrief, withVotes } from '../services/matchView'
import { applyResult } from '../services/results'
import { winsNeeded } from '../services/series'

export const matchesRouter = Router()

matchesRouter.get('/', async (req, res) => {
  const query = z
    .object({
      ...pageQuery,
      status: z
        .string()
        .transform((s) => s.toUpperCase().split(','))
        .pipe(z.array(z.enum(MatchStatus)))
        .optional(),
      tournament: z.string().optional(),
      teamId: id.optional(),
      date: z.iso.date().optional(),
      order: z.enum(['asc', 'desc']).default('asc'),
    })
    .parse(req.query)

  const day = query.date ? new Date(`${query.date}T00:00:00Z`) : null
  const where = {
    status: query.status ? { in: query.status } : undefined,
    stage: query.tournament ? { tournament: { slug: query.tournament } } : undefined,
    OR: query.teamId ? [{ team1Id: query.teamId }, { team2Id: query.teamId }] : undefined,
    scheduledAt: day ? { gte: day, lt: new Date(day.getTime() + 86_400_000) } : undefined,
  }
  const [data, total] = await Promise.all([
    prisma.match.findMany({ where, include: matchInclude, orderBy: { scheduledAt: query.order }, ...paginate(query) }),
    prisma.match.count({ where }),
  ])
  res.json(paged(await withVotes(data, req.user?.id), total, query))
})

async function detail(matchId: number, userId?: number) {
  const players = { select: { ...teamBrief, players: { orderBy: { id: 'asc' as const } } } }
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { ...matchInclude, team1: players, team2: players, maps: { orderBy: { order: 'asc' } }, bans: true },
  })
  if (!match) throw notFound('Матч')
  return (await withVotes([match], userId))[0]
}

matchesRouter.get('/:id', async (req, res) => {
  res.json({ data: await detail(parseId(req.params.id), req.user?.id) })
})

const teamId = z.number().int().positive().nullish()
const bestOf = z.union([z.literal(1), z.literal(3), z.literal(5)])

const createSchema = z.object({
  stageId: z.number().int().positive(),
  round: z.number().int().min(1).optional(),
  team1Id: teamId,
  team2Id: teamId,
  bestOf: bestOf.optional(),
  scheduledAt: z.coerce.date(),
})

const differentTeams = (a?: number | null, b?: number | null) => {
  if (a && b && a === b) throw badRequest('Команда не может играть сама с собой')
}

matchesRouter.post('/', requireAdmin, async (req, res) => {
  const body = createSchema.parse(req.body)
  differentTeams(body.team1Id, body.team2Id)
  const match = await prisma.match.create({ data: body })
  res.status(201).json({ data: await detail(match.id) })
})

const updateSchema = z.object({
  team1Id: teamId,
  team2Id: teamId,
  bestOf: bestOf.optional(),
  scheduledAt: z.coerce.date().optional(),
  status: z.enum(['SCHEDULED', 'LIVE']).optional(),
  score1: z.number().int().min(0).optional(),
  score2: z.number().int().min(0).optional(),
})

matchesRouter.patch('/:id', requireAdmin, async (req, res) => {
  const matchId = parseId(req.params.id)
  const body = updateSchema.parse(req.body)
  const match = await prisma.match.findUnique({ where: { id: matchId } })
  if (!match) throw notFound('Матч')

  if (match.status === 'FINISHED' && Object.keys(body).some((k) => k !== 'scheduledAt')) {
    throw conflict('Матч завершён: изменить можно только результат или время')
  }
  const team1 = body.team1Id === undefined ? match.team1Id : body.team1Id
  const team2 = body.team2Id === undefined ? match.team2Id : body.team2Id
  differentTeams(team1, team2)
  const limit = winsNeeded(body.bestOf ?? match.bestOf)
  if (Math.max(body.score1 ?? match.score1, body.score2 ?? match.score2) >= limit) {
    throw badRequest('Серия решена — внесите результат через /result')
  }

  const teamsChanged = team1 !== match.team1Id || team2 !== match.team2Id
  await prisma.$transaction([
    prisma.match.update({ where: { id: matchId }, data: body }),
    ...(teamsChanged ? [prisma.prediction.deleteMany({ where: { matchId } })] : []),
  ])
  res.json({ data: await detail(matchId) })
})

const resultSchema = z.object({
  score1: z.number().int().min(0).optional(),
  score2: z.number().int().min(0).optional(),
  maps: z
    .array(
      z.object({
        mapName: z.string().trim().min(1).max(30),
        score1: z.number().int().min(0).max(99),
        score2: z.number().int().min(0).max(99),
        pickedById: z.number().int().positive().nullish(),
      }),
    )
    .max(5)
    .optional(),
  bans: z
    .array(z.object({ teamId: z.number().int().positive(), mapName: z.string().trim().min(1).max(30) }))
    .max(8)
    .optional(),
})

matchesRouter.patch('/:id/result', requireAdmin, async (req, res) => {
  const matchId = parseId(req.params.id)
  await applyResult(matchId, resultSchema.parse(req.body))
  res.json({ data: await detail(matchId) })
})

matchesRouter.delete('/:id', requireAdmin, async (req, res) => {
  await prisma.match.delete({ where: { id: parseId(req.params.id) } })
  res.status(204).end()
})

matchesRouter.post('/:id/predict', requireAuth, async (req, res) => {
  const matchId = parseId(req.params.id)
  const { teamId: picked } = z.object({ teamId: z.number().int().positive() }).parse(req.body)
  const match = await prisma.match.findUnique({ where: { id: matchId } })
  if (!match) throw notFound('Матч')
  if (match.status !== 'SCHEDULED' || match.scheduledAt <= new Date()) {
    throw conflict('Прогнозы на этот матч уже закрыты')
  }
  if (!match.team1Id || !match.team2Id) throw conflict('Участники матча ещё не определены')
  if (picked !== match.team1Id && picked !== match.team2Id) throw badRequest('Эта команда не играет в матче')

  await prisma.prediction.upsert({
    where: { userId_matchId: { userId: req.user!.id, matchId } },
    create: { userId: req.user!.id, matchId, predictedWinnerId: picked },
    update: { predictedWinnerId: picked },
  })
  res.json({ data: await detail(matchId, req.user!.id) })
})

matchesRouter.get('/:id/predictions', async (req, res) => {
  const match = await detail(parseId(req.params.id), req.user?.id)
  res.json({ data: { ...match.votes, myPrediction: match.myPrediction } })
})
