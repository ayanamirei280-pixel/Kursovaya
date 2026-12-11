import 'dotenv/config'
import { prisma, serializable } from '../src/lib/prisma'
import { assignDemoLogos } from '../src/services/demoLogos'
import { syncPrizes } from '../src/services/prizes'
import { generateDemoBans, generateDemoBirthDates, generateDemoExtras, generateDemoStats } from '../src/services/demoStats'

async function main() {
  console.log(`Демо-статистика добавлена для карт: ${await generateDemoStats()}`)
  console.log(`Демо-размены, клатчи, AWP и гранаты добавлены для строк: ${await generateDemoExtras()}`)
  console.log(`Демо-баны добавлены для матчей: ${await generateDemoBans()}`)
  console.log(`Демо-даты рождения добавлены игрокам: ${await generateDemoBirthDates()}`)
  console.log(`Эмблемы добавлены командам: ${await assignDemoLogos()}`)

  const tournaments = await prisma.tournament.findMany({ select: { id: true } })
  for (const { id } of tournaments) await serializable((db) => syncPrizes(db, id))
  console.log(`Места и призовые пересчитаны для турниров: ${tournaments.length}`)
}

main().finally(() => prisma.$disconnect())
