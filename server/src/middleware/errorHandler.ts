import type { ErrorRequestHandler } from 'express'
import { Prisma } from '@prisma/client'
import { MulterError } from 'multer'
import { ZodError } from 'zod'
import { AppError } from '../lib/errors'

const prismaErrors: Record<string, [number, string, string]> = {
  P2002: [409, 'CONFLICT', 'Такая запись уже существует'],
  P2003: [409, 'CONFLICT', 'Нарушена связь с другой записью'],
  P2025: [404, 'NOT_FOUND', 'Запись не найдена'],
  P2034: [409, 'CONFLICT', 'Данные изменились во время операции, повторите'],
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const send = (status: number, code: string, message: string, details?: unknown) =>
    res.status(status).json({ error: { code, message, details } })

  if (err instanceof AppError) return send(err.status, err.code, err.message, err.details)
  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }))
    return send(400, 'VALIDATION_ERROR', details.map((d) => `${d.field}: ${d.message}`).join('; '), details)
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && prismaErrors[err.code]) {
    return send(...prismaErrors[err.code])
  }
  if (err instanceof MulterError) return send(400, 'UPLOAD_ERROR', err.message)
  if (err?.type === 'entity.parse.failed') return send(400, 'BAD_JSON', 'Некорректный JSON')

  console.error(err)
  return send(500, 'INTERNAL', 'Внутренняя ошибка сервера')
}
