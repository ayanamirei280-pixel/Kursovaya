import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { notFound } from '../lib/errors'
import { pageQuery, paged, paginate, parseId, uniqueSlug, url } from '../lib/utils'
import { requireAdmin } from '../middleware/auth'

export const newsRouter = Router()

const include = {
  tournament: { select: { id: true, name: true, slug: true } },
  author: { select: { username: true } },
}

newsRouter.get('/', async (req, res) => {
  const query = z.object({ ...pageQuery, tournament: z.string().optional(), q: z.string().optional() }).parse(req.query)
  const where = {
    tournament: query.tournament ? { slug: query.tournament } : undefined,
    title: query.q ? { contains: query.q, mode: 'insensitive' as const } : undefined,
  }
  const [data, total] = await Promise.all([
    prisma.news.findMany({ where, include, orderBy: { publishedAt: 'desc' }, ...paginate(query) }),
    prisma.news.count({ where }),
  ])
  res.json(paged(data, total, query))
})

newsRouter.get('/:slug', async (req, res) => {
  const item = await prisma.news.findUnique({ where: { slug: req.params.slug }, include })
  if (!item) throw notFound('Новость')
  res.json({ data: item })
})

const schema = z.object({
  title: z.string().trim().min(3).max(160),
  excerpt: z.string().max(300).optional(),
  content: z.string().min(1).max(20_000),
  coverUrl: url,
  category: z.string().trim().min(1).max(40).optional(),
  tournamentId: z.number().int().positive().nullish(),
  publishedAt: z.coerce.date().optional(),
})

newsRouter.post('/', requireAdmin, async (req, res) => {
  const body = schema.parse(req.body)
  const slug = await uniqueSlug(body.title, async (s) => !!(await prisma.news.findUnique({ where: { slug: s } })))
  const item = await prisma.news.create({ data: { ...body, slug, authorId: req.user!.id }, include })
  res.status(201).json({ data: item })
})

newsRouter.patch('/:id', requireAdmin, async (req, res) => {
  const data = schema.partial().parse(req.body)
  res.json({ data: await prisma.news.update({ where: { id: parseId(req.params.id) }, data, include }) })
})

newsRouter.delete('/:id', requireAdmin, async (req, res) => {
  await prisma.news.delete({ where: { id: parseId(req.params.id) } })
  res.status(204).end()
})
