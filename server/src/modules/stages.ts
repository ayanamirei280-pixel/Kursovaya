import { Router } from 'express'
import { z } from 'zod'
import { serializable } from '../lib/prisma'
import { syncPrizes } from '../services/prizes'
import { parseId } from '../lib/utils'
import { requireAdmin } from '../middleware/auth'
import { generateStage, stageStandings } from '../services/stages'

export const stagesRouter = Router()

const generateSchema = z.object({
  startAt: z.coerce.date().optional(),
  teamIds: z.array(z.number().int().positive()).optional(),
})

stagesRouter.post('/:id/generate', requireAdmin, async (req, res) => {
  const options = generateSchema.parse(req.body ?? {})
  res.status(201).json({ data: await generateStage(parseId(req.params.id), options) })
})

stagesRouter.get('/:id/standings', async (req, res) => {
  res.json({ data: await stageStandings(parseId(req.params.id)) })
})

stagesRouter.delete('/:id', requireAdmin, async (req, res) => {
  const stageId = parseId(req.params.id)
  await serializable(async (db) => {
    const stage = await db.stage.delete({ where: { id: stageId } })
    await syncPrizes(db, stage.tournamentId)
  })
  res.status(204).end()
})
