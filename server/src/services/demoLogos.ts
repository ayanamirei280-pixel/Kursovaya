import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { prisma } from '../lib/prisma'

const folder = fileURLToPath(new URL('../../../client/public/logos', import.meta.url))

/** Ставит эмблему из client/public/logos командам без своего логотипа. */
export async function assignDemoLogos() {
  const teams = await prisma.team.findMany({ where: { logoUrl: null } })
  const matched = teams.filter((t) => existsSync(join(folder, `${t.slug}.svg`)))
  for (const team of matched) {
    await prisma.team.update({ where: { id: team.id }, data: { logoUrl: `/logos/${team.slug}.svg` } })
  }
  return matched.length
}
