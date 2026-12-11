import { execSync } from 'node:child_process'

export default function setup() {
  const url = process.env.TEST_DATABASE_URL
  if (!url) return
  if (!new URL(url).pathname.includes('test')) {
    throw new Error('TEST_DATABASE_URL должен указывать на тестовую базу (в имени есть "test"): она очищается')
  }
  execSync('npx prisma migrate deploy', { env: { ...process.env, DATABASE_URL: url }, stdio: 'ignore' })
}
