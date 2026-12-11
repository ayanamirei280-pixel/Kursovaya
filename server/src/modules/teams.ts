import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { notFound } from '../lib/errors'
import { pageQuery, paged, paginate, parseId, text, uniqueSlug, url } from '../lib/utils'
import { requireAdmin } from '../middleware/auth'
import { matchInclude, withVotes } from '../services/matchView'

export const teamsRouter = Router()

teamsRouter.get('/', async (req, res) => {
  const query = z.object({ ...pageQuery, q: z.string().optional() }).parse(req.query)
  const where = query.q ? { name: { contains: query.q, mode: 'insensitive' as const } } : {}
  const [data, total] = await Promise.all([
    prisma.team.findMany({
      where,
      include: { players: true },
      orderBy: [{ ranking: { sort: 'asc', nulls: 'last' } }, { name: 'asc' }],
      ...paginate(query),
    }),
    prisma.team.count({ where }),
  ])
  res.json(paged(data, total, query))
})

teamsRouter.get('/:slug', async (req, res) => {
  const team = await prisma.team.findUnique({
    where: { slug: req.params.slug },
    include: {
      players: { orderBy: { id: 'asc' } },
      tournaments: { include: { tournament: true }, orderBy: { tournament: { startDate: 'desc' } } },
    },
  })
  if (!team) throw notFound('Команда')
  const matches = await prisma.match.findMany({
    where: { OR: [{ team1Id: team.id }, { team2Id: team.id }] },
    include: matchInclude,
    orderBy: { scheduledAt: 'desc' },
    take: 10,
  })
  res.json({ data: { ...team, matches: await withVotes(matches, req.user?.id) } })
})

const schema = z.object({
  name: z.string().trim().min(2).max(60),
  tag: z.string().trim().min(1).max(8),
  country: text(60),
  logoUrl: url,
  ranking: z.number().int().positive().nullish(),
})

teamsRouter.post('/', requireAdmin, async (req, res) => {
  const body = schema.parse(req.body)
  const slug = await uniqueSlug(body.name, async (s) => !!(await prisma.team.findUnique({ where: { slug: s } })))
  res.status(201).json({ data: await prisma.team.create({ data: { ...body, slug } }) })
})

teamsRouter.patch('/:id', requireAdmin, async (req, res) => {
  const data = schema.partial().parse(req.body)
  res.json({ data: await prisma.team.update({ where: { id: parseId(req.params.id) }, data }) })
})

teamsRouter.delete('/:id', requireAdmin, async (req, res) => {
  await prisma.team.delete({ where: { id: parseId(req.params.id) } })
  res.status(204).end()
})
