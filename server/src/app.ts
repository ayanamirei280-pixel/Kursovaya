import { readFileSync } from 'node:fs'
import express, { Router } from 'express'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import helmet from 'helmet'
import swaggerUi from 'swagger-ui-express'
import { parse } from 'yaml'
import { env } from './config/env'
import { notFound } from './lib/errors'
import { readAuth } from './middleware/auth'
import { errorHandler } from './middleware/errorHandler'
import { authRouter } from './modules/auth'
import { matchesRouter } from './modules/matches'
import { matchStatsRouter } from './modules/matchStats'
import { newsRouter } from './modules/news'
import { playersRouter } from './modules/players'
import { playerProfileRouter } from './modules/playerProfile'
import { pickemRouter } from './modules/predictions'
import { searchRouter } from './modules/search'
import { stagesRouter } from './modules/stages'
import { teamsRouter } from './modules/teams'
import { tournamentsRouter } from './modules/tournaments'
import { uploadsDir, uploadsRouter } from './modules/uploads'
import { usersRouter } from './modules/users'

export function createApp() {
  const app = express()
  app.use(helmet())
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }))
  app.use(express.json({ limit: '200kb' }))
  app.use(cookieParser())
  app.use('/uploads', express.static(uploadsDir))

  const spec = parse(readFileSync(new URL('./docs/openapi.yaml', import.meta.url), 'utf8'))
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(spec))

  const api = Router()
  api.use('/auth', authRouter)
  api.use(readAuth)
  api.use(usersRouter)
  api.use('/tournaments', tournamentsRouter)
  api.use('/stages', stagesRouter)
  api.use('/matches', matchesRouter)
  api.use('/matches', matchStatsRouter)
  api.use('/teams', teamsRouter)
  api.use('/players', playersRouter)
  api.use('/players', playerProfileRouter)
  api.use('/pickem', pickemRouter)
  api.use('/news', newsRouter)
  api.use('/search', searchRouter)
  api.use('/uploads', uploadsRouter)

  app.use('/api/v1', api)

  app.use((_req, _res, next) => next(notFound('Маршрут')))
  app.use(errorHandler)
  return app
}
