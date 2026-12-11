import 'dotenv/config'
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import type { Tier, TournamentStatus } from '@prisma/client'
import { prisma } from '../src/lib/prisma'
import { slugify } from '../src/lib/utils'
import { applyResult } from '../src/services/results'
import { generateDemoBans, generateDemoBirthDates, generateDemoExtras, generateDemoStats } from '../src/services/demoStats'
import { generateStage } from '../src/services/stages'
import { assignDemoLogos } from '../src/services/demoLogos'
import { winsNeeded } from '../src/services/series'

const DAY = 86_400_000
const now = Date.now()
const fromNow = (days: number) => new Date(now + days * DAY)

// детерминированный генератор: seed каждый раз даёт одну и ту же картину
let state = 42
const random = () => (state = (state * 48271) % 2147483647) / 2147483647
const between = (a: number, b: number) => a + Math.floor(random() * (b - a + 1))

const teamData: [string, string, string, string[]][] = [
  ['Iron Wolves', 'IRW', 'Дания', ['Frost', 'kyro', 'Vandal', 'mist', 'Hale']],
  ['Nova Corps', 'NOVA', 'Франция', ['Lumen', 'zephyr', 'Orbit', 'kaz', 'Pulse']],
  ['Red Comet', 'RDC', 'Бразилия', ['Fogo', 'tubarao', 'Brisa', 'nox', 'Capi']],
  ['Polar Owls', 'OWL', 'Россия', ['Sever', 'buran', 'Taiga', 'volk', 'Inei']],
  ['Kraken Unit', 'KRK', 'Швеция', ['Tide', 'abyss', 'Reef', 'ink', 'Marlin']],
  ['Sandstorm', 'SND', 'Турция', ['Dune', 'akrep', 'Mirza', 'kum', 'Atlas']],
  ['Obsidian', 'OBS', 'Германия', ['Flint', 'ash', 'Onyx', 'krater', 'Basalt']],
  ['Steppe Raiders', 'STP', 'Казахстан', ['Berkut', 'dala', 'Sultan', 'tumar', 'Irbis']],
  ['Circuit Breakers', 'CTB', 'США', ['Volt', 'relay', 'Ampere', 'fuse', 'Diode']],
  ['Jade Dragons', 'JDG', 'Китай', ['Longwei', 'xiao', 'Ember', 'qing', 'Han']],
  ['Black Harbor', 'BHB', 'Польша', ['Kotwa', 'mewa', 'Sztorm', 'port', 'Bryza']],
  ['Solar Foxes', 'SFX', 'Испания', ['Rayo', 'zorro', 'Brasa', 'sol', 'Nube']],
  ['Granite', 'GRN', 'Украина', ['Kremin', 'skelia', 'Grim', 'lis', 'Dozor']],
  ['Night Shift', 'NSH', 'Великобритания', ['Dusk', 'owlet', 'Graves', 'tick', 'Moth']],
  ['Altai Spirits', 'ALT', 'Монголия', ['Nomad', 'tengri', 'Ulaan', 'sky', 'Saran']],
  ['Southern Cross', 'SCR', 'Австралия', ['Reefer', 'dingo', 'Outback', 'roo', 'Coral']],
]

const MAPS = ['Mirage', 'Inferno', 'Nuke', 'Ancient', 'Anubis', 'Dust II', 'Train']

async function playMatch(matchId: number, voters: number[]) {
  const match = await prisma.match.findUniqueOrThrow({ where: { id: matchId } })
  await addVotes(match.id, match.team1Id!, match.team2Id!, voters)
  const need = winsNeeded(match.bestOf)
  const winner = random() < 0.5 ? 1 : 2
  const loserMaps = between(0, need - 1)
  const order = [...Array(loserMaps).fill(3 - winner), ...Array(need).fill(winner)]
  const maps = order.map((side, i) => {
    const low = between(4, 11)
    return {
      mapName: MAPS[(matchId + i) % MAPS.length],
      score1: side === 1 ? 13 : low,
      score2: side === 2 ? 13 : low,
      pickedById: i < 2 ? (i === 0 ? match.team1Id : match.team2Id) : null,
    }
  })
  await applyResult(matchId, { maps })
}

async function addVotes(matchId: number, team1Id: number, team2Id: number, voters: number[]) {
  const bias = 0.2 + random() * 0.6
  await prisma.prediction.createMany({
    data: voters
      .filter(() => random() < 0.8)
      .map((userId) => ({ userId, matchId, predictedWinnerId: random() < bias ? team1Id : team2Id })),
  })
}

async function createTournament(
  data: {
    name: string
    description: string
    organizer: string
    location: string
    prizePool: number
    start: number
    end: number
    status: TournamentStatus
    tier: Tier
  },
  teamIds: number[],
) {
  const { start, end, ...rest } = data
  return prisma.tournament.create({
    data: {
      ...rest,
      slug: slugify(data.name),
      startDate: fromNow(start),
      endDate: fromNow(end),
      teams: { create: teamIds.map((teamId, i) => ({ teamId, seed: i + 1 })) },
      stages: {
        create: [
          { name: 'Swiss-стадия', order: 1, format: 'SWISS', bestOf: 3 },
          { name: 'Плей-офф', order: 2, format: 'SINGLE_ELIM', bestOf: 3 },
        ],
      },
    },
    include: { stages: { orderBy: { order: 'asc' } } },
  })
}

async function playSwiss(stageId: number, startDay: number, voters: number[]) {
  for (let round = 1; round <= 5; round++) {
    const matches = await generateStage(stageId, { startAt: fromNow(startDay + round - 1) })
    for (const m of matches.filter((x) => x.round === round)) await playMatch(m.id, voters)
  }
}

async function main() {
  if (await prisma.team.count()) {
    console.log('В базе уже есть данные — seed пропущен, чтобы ничего не затереть.')
    return
  }

  const adminEmail = process.env.ADMIN_EMAIL
  const adminPassword = process.env.ADMIN_PASSWORD
  if (!adminEmail || !adminPassword) throw new Error('Задайте ADMIN_EMAIL и ADMIN_PASSWORD в server/.env')
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { role: 'ADMIN' },
    create: {
      email: adminEmail,
      username: 'admin',
      role: 'ADMIN',
      passwordHash: await bcrypt.hash(adminPassword, 10),
    },
  })

  // демо-болельщики для процентов и лидерборда; войти под ними нельзя (случайный пароль)
  const voters: number[] = []
  for (const username of ['headshot_hunter', 'eco_master', 'clutch_or_kick', 'smoke_lineup', 'awp_enjoyer',
    'force_buy', 'retake_king', 'ninja_defuse', 'rush_b_pls', 'one_tap']) {
    const user = await prisma.user.create({
      data: {
        username,
        email: `${username}@fragline.test`,
        passwordHash: await bcrypt.hash(randomBytes(24).toString('hex'), 4),
      },
    })
    voters.push(user.id)
  }

  const teamIds: number[] = []
  for (const [i, [name, tag, country, players]] of teamData.entries()) {
    const team = await prisma.team.create({
      data: {
        name,
        tag,
        country,
        slug: slugify(name),
        ranking: i + 1,
        players: {
          create: players.map((nickname, n) => ({
            nickname,
            country,
            role: n === 0 ? 'IGL' : n === 1 ? 'AWPER' : 'RIFLER',
          })),
        },
      },
    })
    teamIds.push(team.id)
  }

  const finished = await createTournament(
    {
      name: 'Fragline Masters Алматы 2026',
      description: 'Осенний премьер-турнир: 16 команд, Swiss-стадия и плей-офф на арене.',
      organizer: 'Fragline',
      location: 'Алматы, Казахстан',
      prizePool: 500_000,
      start: -50,
      end: -38,
      status: 'FINISHED',
      tier: 'PREMIER',
    },
    teamIds,
  )
  await playSwiss(finished.stages[0].id, -50, voters)
  const finishedBracket = await generateStage(finished.stages[1].id, { startAt: fromNow(-42) })
  for (const m of finishedBracket) await playMatch(m.id, voters)

  const live = await createTournament(
    {
      name: 'Fragline Major Сингапур 2026',
      description: 'Главный турнир сезона. 16 сильнейших команд мира сражаются за звание чемпиона.',
      organizer: 'Fragline',
      location: 'Сингапур',
      prizePool: 1_250_000,
      start: -9,
      end: 5,
      status: 'LIVE',
      tier: 'MAJOR',
    },
    teamIds,
  )
  await playSwiss(live.stages[0].id, -8, voters)
  const quarterFinals = (await generateStage(live.stages[1].id, { startAt: fromNow(2) })).filter((m) => m.round === 1)
  for (const m of quarterFinals) await addVotes(m.id, m.team1Id!, m.team2Id!, voters)

  await createTournament(
    {
      name: 'Fragline Winter Cup 2027',
      description: 'Открытие нового сезона в онлайне.',
      organizer: 'Fragline',
      location: 'Онлайн',
      prizePool: 250_000,
      start: 34,
      end: 47,
      status: 'UPCOMING',
      tier: 'ONLINE',
    },
    teamIds.slice(0, 8),
  )

  const news: [string, string, string, number | null][] = [
    ['Плей-офф мейджора определён', 'Восемь команд продолжают борьбу за кубок.', 'Мейджор', live.id],
    ['Swiss-стадия: главные сенсации', 'Фавориты споткнулись уже в первых раундах.', 'Мейджор', live.id],
    ['Pick’em открыт для четвертьфиналов', 'Сделайте прогноз до начала матчей.', 'Pick’em', live.id],
    ['Winter Cup 2027 объявлен', 'Восемь команд откроют новый сезон в январе.', 'Анонсы', null],
    ['Итоги Masters в Алматы', 'Как прошёл осенний премьер-турнир.', 'Обзоры', finished.id],
    ['Обновление рейтинга команд', 'Iron Wolves остаются на первой строчке.', 'Рейтинг', null],
  ]
  for (const [i, [title, excerpt, category, tournamentId]] of news.entries()) {
    await prisma.news.create({
      data: {
        title,
        excerpt,
        category,
        tournamentId,
        slug: slugify(title),
        authorId: admin.id,
        publishedAt: fromNow(-i),
        content: `${excerpt}\n\n## Подробности\n\nЭто демонстрационная новость. Отредактируйте или удалите её в админ-панели.`,
      },
    })
  }

  await generateDemoStats()
  await generateDemoExtras()
  await generateDemoBans()
  await generateDemoBirthDates()
  await assignDemoLogos()

  console.log(`Готово. Администратор: ${adminEmail} (пароль — из server/.env)`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
