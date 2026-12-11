import { createHash, randomBytes } from 'node:crypto'
import { Router, type Response } from 'express'
import rateLimit from 'express-rate-limit'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import type { User } from '@prisma/client'
import { env } from '../config/env'
import { prisma } from '../lib/prisma'
import { AppError, conflict } from '../lib/errors'
import { readAuth, requireAuth, signAccessToken } from '../middleware/auth'

export const authRouter = Router()

const COOKIE = 'refresh_token'
const REFRESH_MS = 30 * 24 * 60 * 60 * 1000
const cookieOptions = {
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: env.NODE_ENV === 'production',
  path: '/api/v1/auth',
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex')

export const publicUser = (u: User) => ({
  id: u.id,
  email: u.email,
  username: u.username,
  role: u.role,
  avatarUrl: u.avatarUrl,
  createdAt: u.createdAt,
})

async function startSession(res: Response, user: User) {
  const token = randomBytes(48).toString('hex')
  await prisma.refreshToken.create({
    data: { userId: user.id, tokenHash: hash(token), expiresAt: new Date(Date.now() + REFRESH_MS) },
  })
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: REFRESH_MS })
  return { data: { user: publicUser(user), accessToken: signAccessToken(user) } }
}

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  skip: () => env.NODE_ENV === 'test',
  message: { error: { code: 'RATE_LIMIT', message: 'Слишком много попыток, подождите немного' } },
})

const registerSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  username: z.string().regex(/^[A-Za-z0-9_]{3,24}$/, '3–24 символа: латиница, цифры, _'),
  password: z.string().min(8, 'Минимум 8 символов').max(72),
})

authRouter.post('/register', limiter, async (req, res) => {
  const { email, username, password } = registerSchema.parse(req.body)
  const taken = await prisma.user.findFirst({
    where: { OR: [{ email }, { username: { equals: username, mode: 'insensitive' } }] },
  })
  if (taken) throw conflict('Email или имя пользователя уже заняты')
  const user = await prisma.user.create({
    data: { email, username, passwordHash: await bcrypt.hash(password, 10) },
  })
  res.status(201).json(await startSession(res, user))
})

const loginSchema = z.object({ email: z.string().trim().toLowerCase(), password: z.string().max(72) })

authRouter.post('/login', limiter, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body)
  const user = await prisma.user.findUnique({ where: { email } })
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError(401, 'BAD_CREDENTIALS', 'Неверный email или пароль')
  }
  res.json(await startSession(res, user))
})

authRouter.post('/refresh', async (req, res) => {
  const token: string | undefined = req.cookies?.[COOKIE]
  const stored = token
    ? await prisma.refreshToken.findUnique({ where: { tokenHash: hash(token) }, include: { user: true } })
    : null
  // deleteMany: повторное использование того же токена параллельным запросом не пройдёт
  const used = stored ? await prisma.refreshToken.deleteMany({ where: { id: stored.id } }) : { count: 0 }
  if (!stored || used.count === 0 || stored.expiresAt < new Date()) {
    res.clearCookie(COOKIE, cookieOptions)
    throw new AppError(401, 'UNAUTHORIZED', 'Требуется вход')
  }
  res.json(await startSession(res, stored.user))
})

authRouter.post('/logout', async (req, res) => {
  const token: string | undefined = req.cookies?.[COOKIE]
  if (token) await prisma.refreshToken.deleteMany({ where: { tokenHash: hash(token) } })
  res.clearCookie(COOKIE, cookieOptions)
  res.status(204).end()
})

authRouter.get('/me', readAuth, requireAuth,async (req, res) => {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } })
  res.json({ data: publicUser(user) })
})
