import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'

const target = new URL('../server/.env', import.meta.url)
if (existsSync(target)) {
  console.log('server/.env уже существует — не изменяю.')
} else {
  const example = readFileSync(new URL('../server/.env.example', import.meta.url), 'utf8')
  writeFileSync(target, example.replace('change-me-jwt-secret', randomBytes(32).toString('hex')))
  console.log('Создан server/.env. Впишите пароль PostgreSQL в DATABASE_URL.')
}
