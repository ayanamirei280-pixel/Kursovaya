import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { Router } from 'express'
import multer from 'multer'
import { badRequest } from '../lib/errors'
import { requireAdmin } from '../middleware/auth'

export const uploadsDir = fileURLToPath(new URL('../../uploads', import.meta.url))

// SVG намеренно не принимается: в нём может быть скрипт
const extensions: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
}

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadsDir,
    filename: (_req, file, done) => done(null, randomUUID() + extensions[file.mimetype]),
  }),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, done) => {
    if (extensions[file.mimetype]) done(null, true)
    else done(badRequest('Допустимы PNG, JPEG, WEBP и GIF'))
  },
})

export const uploadsRouter = Router()

uploadsRouter.post('/', requireAdmin, upload.single('image'), (req, res) => {
  if (!req.file) throw badRequest('Файл не передан (поле image)')
  res.status(201).json({ data: { url: `/uploads/${req.file.filename}` } })
})
