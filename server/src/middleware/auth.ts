import type { RequestHandler } from 'express'
import jwt from 'jsonwebtoken'
import type { Role } from '@prisma/client'
import { env } from '../config/env'
import { AppError } from '../lib/errors'

declare global {
  namespace Express {
    interface Request {
      user?: { id: number; role: Role }
    }
  }
}

export const signAccessToken = (user: { id: number; role: Role }) =>
  jwt.sign({ role: user.role }, env.JWT_SECRET, { subject: String(user.id), expiresIn: '15m' })

/** Читает токен, если он есть. Гости проходят дальше, просроченный токен даёт 401. */
export const readAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) return next()
  try {
    const payload = jwt.verify(header.slice(7), env.JWT_SECRET) as jwt.JwtPayload
    req.user = { id: Number(payload.sub), role: payload.role }
    next()
  } catch {
    next(new AppError(401, 'INVALID_TOKEN', 'Сессия истекла, войдите снова'))
  }
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.user) return next(new AppError(401, 'UNAUTHORIZED', 'Требуется вход'))
  next()
}

export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (!req.user) return next(new AppError(401, 'UNAUTHORIZED', 'Требуется вход'))
  if (req.user.role !== 'ADMIN') return next(new AppError(403, 'FORBIDDEN', 'Нужны права администратора'))
  next()
}
