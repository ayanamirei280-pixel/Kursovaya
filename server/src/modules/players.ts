import { Router } from 'express'
import { z } from 'zod'
import { PlayerRole } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { notFound } from '../lib/errors'
import { id, pageQuery, paged, paginate, parseId, text, url } from '../lib/utils'
import { requireAdmin } from '../middleware/auth'
import { teamBrief } from '../services/matchView'

export const playersRouter = Router()
const include = { team: { select: teamBrief } }

playersRouter.get('/', async (req, res) => {
  const query = z.object({ ...pageQuery, q: z.string().optional(), teamId: id.optional() }).parse(req.query)
  const where = {
    teamId: query.teamId,
    nickname: query.q ? { contains: query.q, mode: 'insensitive' as const } : undefined,
  }
  const [data, total] = await Promise.all([
    prisma.player.findMany({ where, include, orderBy: { nickname: 'asc' }, ...paginate(query) }),
    prisma.player.count({ where }),
  ])
  res.json(paged(data, total, query))
})

playersRouter.get('/:id', async (req, res) => {
  const player = await prisma.player.findUnique({ where: { id: parseId(req.params.id) }, include })
  if (!player) throw notFound('Игрок')
  res.json({ data: player })
})

const schema = z.object({
  nickname: z.string().trim().min(1).max(32),
  realName: text(80),
  country: text(60),
  photoUrl: url,
  birthDate: z.coerce.date().max(new Date(), 'Дата рождения не может быть в будущем').nullish(),
  twitterUrl: url,
  twitchUrl: url,
  role: z.enum(PlayerRole).optional(),
  teamId: z.number().int().positive().nullish(),
})

playersRouter.post('/', requireAdmin, async (req, res) => {
  res.status(201).json({ data: await prisma.player.create({ data: schema.parse(req.body), include }) })
})

playersRouter.patch('/:id', requireAdmin, async (req, res) => {
  const data = schema.partial().parse(req.body)
  res.json({ data: await prisma.player.update({ where: { id: parseId(req.params.id) }, data, include }) })
})

playersRouter.delete('/:id', requireAdmin, async (req, res) => {
  await prisma.player.delete({ where: { id: parseId(req.params.id) } })
  res.status(204).end()
})
