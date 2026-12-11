import { Router } from 'express'
import { z } from 'zod'
import { StageFormat, Tier, TournamentStatus } from '@prisma/client'
import { prisma, serializable } from '../lib/prisma'
import { syncPrizes, tournamentPrizes } from '../services/prizes'
import { badRequest, notFound } from '../lib/errors'
import { pageQuery, paged, paginate, parseId, text, uniqueSlug, url } from '../lib/utils'
import { requireAdmin } from '../middleware/auth'
import { matchInclude, teamBrief, withVotes } from '../services/matchView'
import { stageStandings } from '../services/stages'

export const tournamentsRouter = Router()

tournamentsRouter.get('/', async (req, res) => {
  const query = z
    .object({
      ...pageQuery,
      status: z.enum(TournamentStatus).optional(),
      tier: z.enum(Tier).optional(),
      order: z.enum(['asc', 'desc']).default('asc'),
      q: z.string().optional(),
    })
    .parse(req.query)
  const where = {
    status: query.status,
    tier: query.tier,
    name: query.q ? { contains: query.q, mode: 'insensitive' as const } : undefined,
  }
  const [data, total] = await Promise.all([
    prisma.tournament.findMany({
      where,
      include: { _count: { select: { teams: true } } },
      orderBy: { startDate: query.order },
      ...paginate(query),
    }),
    prisma.tournament.count({ where }),
  ])
  res.json(paged(data, total, query))
})

tournamentsRouter.get('/:slug', async (req, res) => {
  const tournament = await prisma.tournament.findUnique({
    where: { slug: req.params.slug },
    include: {
      teams: {
        include: { team: { select: teamBrief } },
        orderBy: [{ placement: { sort: 'asc', nulls: 'last' } }, { seed: { sort: 'asc', nulls: 'last' } }],
      },
      stages: { orderBy: { order: 'asc' } },
      news: { orderBy: { publishedAt: 'desc' }, take: 4 },
    },
  })
  if (!tournament) throw notFound('Турнир')

  const matches = await prisma.match.findMany({
    where: { stage: { tournamentId: tournament.id } },
    include: matchInclude,
    orderBy: [{ round: 'asc' }, { bracketPosition: 'asc' }],
  })
  const voted = await withVotes(matches, req.user?.id)
  const stages = await Promise.all(
    tournament.stages.map(async (stage) => ({
      ...stage,
      matches: voted.filter((m) => m.stageId === stage.id),
      standings: await stageStandings(stage.id),
    })),
  )
  const prizes = (await tournamentPrizes(prisma, tournament.id)).map(({ teamId, ...slot }) => ({
    ...slot,
    team: tournament.teams.find((row) => row.teamId === teamId)?.team ?? null,
  }))
  res.json({ data: { ...tournament, stages, prizes } })
})

const base = z.object({
  name: z.string().trim().min(3).max(120),
  description: z.string().max(4000).optional(),
  organizer: text(80),
  location: text(80),
  prizePool: z.number().int().min(0).max(100_000_000).optional(),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  status: z.enum(TournamentStatus).optional(),
  tier: z.enum(Tier).optional(),
  logoUrl: url,
  bannerUrl: url,
  streamUrl: url,
})

const checkDates = (start: Date, end: Date) => {
  if (end < start) throw badRequest('Дата окончания раньше даты начала')
}

tournamentsRouter.post('/', requireAdmin, async (req, res) => {
  const body = base.parse(req.body)
  checkDates(body.startDate, body.endDate)
  const slug = await uniqueSlug(
    body.name,
    async (s) => !!(await prisma.tournament.findUnique({ where: { slug: s } })),
  )
  res.status(201).json({ data: await prisma.tournament.create({ data: { ...body, slug } }) })
})

tournamentsRouter.patch('/:id', requireAdmin, async (req, res) => {
  const tournamentId = parseId(req.params.id)
  const data = base.partial().parse(req.body)
  const current = await prisma.tournament.findUnique({ where: { id: tournamentId } })
  if (!current) throw notFound('Турнир')
  checkDates(data.startDate ?? current.startDate, data.endDate ?? current.endDate)
  const updated = await prisma.tournament.update({ where: { id: tournamentId }, data })
  if (data.prizePool !== undefined) await serializable((db) => syncPrizes(db, tournamentId))
  res.json({ data: updated })
})

tournamentsRouter.delete('/:id', requireAdmin, async (req, res) => {
  await prisma.tournament.delete({ where: { id: parseId(req.params.id) } })
  res.status(204).end()
})

const participant = z.object({
  teamId: z.number().int().positive(),
  seed: z.number().int().positive().nullish(),
})

tournamentsRouter.post('/:id/teams', requireAdmin, async (req, res) => {
  const tournamentId = parseId(req.params.id)
  const { teamId, ...data } = participant.parse(req.body)
  const row = await prisma.tournamentTeam.upsert({
    where: { tournamentId_teamId: { tournamentId, teamId } },
    create: { tournamentId, teamId, ...data },
    update: data,
  })
  // от числа участников зависит распределение фонда
  await serializable((db) => syncPrizes(db, tournamentId))
  res.status(201).json({ data: row })
})

tournamentsRouter.delete('/:id/teams/:teamId', requireAdmin, async (req, res) => {
  const tournamentId = parseId(req.params.id)
  const teamId = parseId(req.params.teamId)
  await prisma.tournamentTeam.delete({ where: { tournamentId_teamId: { tournamentId, teamId } } })
  await serializable((db) => syncPrizes(db, tournamentId))
  res.status(204).end()
})

tournamentsRouter.get('/:id/stages', async (req, res) => {
  const stages = await prisma.stage.findMany({
    where: { tournamentId: parseId(req.params.id) },
    orderBy: { order: 'asc' },
  })
  res.json({ data: stages })
})

const stageSchema = z.object({
  name: z.string().trim().min(1).max(60),
  order: z.number().int().min(1).optional(),
  format: z.enum(StageFormat),
  bestOf: z.union([z.literal(1), z.literal(3), z.literal(5)]).optional(),
})

tournamentsRouter.post('/:id/stages', requireAdmin, async (req, res) => {
  const tournamentId = parseId(req.params.id)
  const body = stageSchema.parse(req.body)
  const order = body.order ?? (await prisma.stage.count({ where: { tournamentId } })) + 1
  res.status(201).json({ data: await prisma.stage.create({ data: { ...body, order, tournamentId } }) })
})
