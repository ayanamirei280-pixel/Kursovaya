import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { conflict } from '../lib/errors'
import { pageQuery, paged, paginate, parseId, url } from '../lib/utils'
import { requireAuth } from '../middleware/auth'
import { matchInclude, teamBrief } from '../services/matchView'
import { publicUser } from './auth'

export const usersRouter = Router()
usersRouter.use('/users/me', requireAuth)

usersRouter.get('/users/me', async (req, res) => {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: req.user!.id },
    include: { favorites: { include: { team: { select: teamBrief } } } },
  })
  res.json({ data: { ...publicUser(user), favorites: user.favorites.map((f) => f.team) } })
})

const updateSchema = z.object({
  username: z.string().regex(/^[A-Za-z0-9_]{3,24}$/, '3–24 символа: латиница, цифры, _').optional(),
  avatarUrl: url,
})

usersRouter.patch('/users/me', async (req, res) => {
  const data = updateSchema.parse(req.body)
  if (data.username) {
    const taken = await prisma.user.findFirst({
      where: { username: { equals: data.username, mode: 'insensitive' }, id: { not: req.user!.id } },
    })
    if (taken) throw conflict('Имя пользователя занято')
  }
  const user = await prisma.user.update({ where: { id: req.user!.id }, data })
  res.json({ data: publicUser(user) })
})

usersRouter.post('/users/me/favorites/:teamId', async (req, res) => {
  const key = { userId: req.user!.id, teamId: parseId(req.params.teamId) }
  await prisma.favoriteTeam.upsert({ where: { userId_teamId: key }, create: key, update: {} })
  res.status(204).end()
})

usersRouter.delete('/users/me/favorites/:teamId', async (req, res) => {
  await prisma.favoriteTeam.deleteMany({ where: { userId: req.user!.id, teamId: parseId(req.params.teamId) } })
  res.status(204).end()
})

usersRouter.get('/users/me/predictions', async (req, res) => {
  const query = z.object(pageQuery).parse(req.query)
  const where = { userId: req.user!.id }
  const [data, total, correct, resolved] = await Promise.all([
    prisma.prediction.findMany({
      where,
      include: { match: { include: matchInclude }, predictedWinner: { select: teamBrief } },
      orderBy: { createdAt: 'desc' },
      ...paginate(query),
    }),
    prisma.prediction.count({ where }),
    prisma.prediction.count({ where: { ...where, isCorrect: true } }),
    prisma.prediction.count({ where: { ...where, isCorrect: { not: null } } }),
  ])
  const result = paged(data, total, query)
  res.json({ ...result, meta: { ...result.meta, correct, resolved } })
})
