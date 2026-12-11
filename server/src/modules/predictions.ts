import { Router } from 'express'
import { prisma } from '../lib/prisma'

export const pickemRouter = Router()

export const POINTS_PER_HIT = 10

pickemRouter.get('/leaderboard', async (_req, res) => {
  const [hits, totals] = await Promise.all([
    prisma.prediction.groupBy({
      by: ['userId'],
      where: { isCorrect: true },
      _count: { userId: true },
      orderBy: { _count: { userId: 'desc' } },
      take: 50,
    }),
    prisma.prediction.groupBy({ by: ['userId'], where: { isCorrect: { not: null } }, _count: { _all: true } }),
  ])
  const users = await prisma.user.findMany({
    where: { id: { in: hits.map((h) => h.userId) } },
    select: { id: true, username: true, avatarUrl: true },
  })
  const data = hits.map((hit, i) => ({
    rank: i + 1,
    user: users.find((u) => u.id === hit.userId)!,
    correct: hit._count.userId,
    resolved: totals.find((t) => t.userId === hit.userId)?._count._all ?? 0,
    points: hit._count.userId * POINTS_PER_HIT,
  }))
  res.json({ data })
})
