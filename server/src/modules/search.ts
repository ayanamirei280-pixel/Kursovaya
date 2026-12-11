import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { teamBrief } from '../services/matchView'

export const searchRouter = Router()

searchRouter.get('/', async (req, res) => {
  const { q } = z.object({ q: z.string().trim().min(2).max(50) }).parse(req.query)
  const match = { contains: q, mode: 'insensitive' as const }
  const [tournaments, teams, players] = await Promise.all([
    prisma.tournament.findMany({ where: { name: match }, select: { id: true, name: true, slug: true }, take: 5 }),
    prisma.team.findMany({ where: { OR: [{ name: match }, { tag: match }] }, select: teamBrief, take: 5 }),
    prisma.player.findMany({
      where: { OR: [{ nickname: match }, { realName: match }] },
      select: { id: true, nickname: true, realName: true },
      take: 5,
    }),
  ])
  res.json({ data: { tournaments, teams, players } })
})
