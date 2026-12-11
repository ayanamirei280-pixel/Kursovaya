// Демонстрационная статистика: раунды разыгрываются по одному, поэтому убийства и смерти сходятся.
import { prisma } from '../lib/prisma'
import { MAP_POOL } from './teamHistory'

type Totals = {
  playerId: number
  teamId: number
  skill: number
  kills: number
  deaths: number
  assists: number
  headshots: number
  damage: number
  kastRounds: number
  firstKills: number
  firstDeaths: number
  multiKillRounds: number
}

function generator(seed: number) {
  let state = (seed % 2147483646) + 1
  return () => (state = (state * 48271) % 2147483647) / 2147483647
}

function pick<T>(items: T[], weight: (item: T) => number, random: () => number): T {
  let target = random() * items.reduce((n, item) => n + weight(item), 0)
  return items.find((item) => (target -= weight(item)) <= 0) ?? items[items.length - 1]
}

function playRound(teams: Totals[][], winner: number, random: () => number) {
  const alive = teams.map((t) => [...t])
  const loser = 1 - winner
  // чаще всего проигравшие гибнут все, победители теряют 0–4 игроков
  const deaths = [0, 0]
  deaths[loser] = random() < 0.7 ? 5 : 3 + Math.floor(random() * 2)
  deaths[winner] = Math.floor(random() * 5)

  const kills = new Map<Totals, number>()
  const helped = new Set<Totals>()
  let first = true
  while (deaths[0] + deaths[1] > 0) {
    const side = random() < deaths[0] / (deaths[0] + deaths[1]) ? 0 : 1
    deaths[side]--
    const enemies = alive[1 - side]
    if (!alive[side].length || !enemies.length) continue
    const victim = pick(alive[side], (p) => 1 / p.skill, random)
    const killer = pick(enemies, (p) => p.skill ** 3, random)
    alive[side].splice(alive[side].indexOf(victim), 1)

    victim.deaths++
    killer.kills++
    killer.damage += 70 + random() * 30
    if (random() < 0.47) killer.headshots++
    kills.set(killer, (kills.get(killer) ?? 0) + 1)
    if (first) {
      killer.firstKills++
      victim.firstDeaths++
      first = false
    }
    const mates = enemies.filter((p) => p !== killer)
    if (mates.length && random() < 0.3) {
      const assistant = pick(mates, () => 1, random)
      assistant.assists++
      assistant.damage += 30 + random() * 30
      helped.add(assistant)
    }
  }

  for (const player of teams.flat()) {
    const own = kills.get(player) ?? 0
    if (own >= 2) player.multiKillRounds++
    const survived = alive.some((side) => side.includes(player))
    // последнее слагаемое имитирует размен
    if (own || helped.has(player) || survived || random() < 0.25) player.kastRounds++
  }
}

/** Размены, клатчи, AWP и гранаты для строк, где ни один из них не внесён. */
export async function generateDemoExtras() {
  const rows = await prisma.playerMapStats.findMany({
    where: { tradeKills: null, clutchesWon: null, awpKills: null, utilityDamage: null },
    include: { player: true, matchMap: true },
    orderBy: { id: 'asc' },
  })
  const updates = rows.map((row) => {
    const random = generator(row.id * 104_729)
    // постоянная склонность игрока от 0 до 1 для каждого показателя
    const trait = (salt: number) => ((row.playerId * salt) % 101) / 100
    const rounds = row.matchMap.score1 + row.matchMap.score2
    const share = (value: number) => Math.min(row.kills, Math.round(row.kills * value))
    return prisma.playerMapStats.update({
      where: { id: row.id },
      data: {
        tradeKills: share(0.08 + trait(53) * 0.2 + random() * 0.08),
        clutchesWon: random() < 0.15 + trait(29) * 0.6 ? 1 + Math.floor(random() * 1.3) : 0,
        awpKills: share(row.player.role === 'AWPER' ? 0.45 + random() * 0.25 : trait(71) * 0.08 * random()),
        utilityDamage: Math.round(rounds * (2 + trait(43) * 7 + random() * 2)),
      },
    })
  })
  for (let i = 0; i < updates.length; i += 200) await prisma.$transaction(updates.slice(i, i + 200))
  return rows.length
}

/** Даты рождения (18–29 лет) игрокам, у которых они не указаны. */
export async function generateDemoBirthDates() {
  const players = await prisma.player.findMany({ where: { birthDate: null } })
  for (const player of players) {
    const days = 18 * 365 + 10 + ((player.id * 389) % (11 * 365))
    await prisma.player.update({
      where: { id: player.id },
      data: { birthDate: new Date(Date.UTC(2026, 11, 1) - days * 86_400_000) },
    })
  }
  return players.length
}

/** Демо-баны для сыгранных матчей без них: у каждой команды свои нелюбимые карты. */
export async function generateDemoBans() {
  const matches = await prisma.match.findMany({
    where: { status: 'FINISHED', bans: { none: {} }, maps: { some: {} } },
    include: { maps: true },
    orderBy: { id: 'asc' },
  })
  const dislike = (teamId: number, map: string) =>
    [...map].reduce((hash, c) => (hash * 31 + c.charCodeAt(0) + teamId * 17) % 101, teamId)

  for (const match of matches) {
    let free = MAP_POOL.filter((name) => !match.maps.some((m) => m.mapName === name))
    const bans: { matchId: number; teamId: number; mapName: string }[] = []
    for (let turn = 0; turn < MAP_POOL.length - match.bestOf && free.length; turn++) {
      const teamId = (turn % 2 === 0 ? match.team1Id : match.team2Id)!
      const mapName = free.reduce((a, b) => (dislike(teamId, b) > dislike(teamId, a) ? b : a))
      free = free.filter((name) => name !== mapName)
      bans.push({ matchId: match.id, teamId, mapName })
    }
    await prisma.mapBan.createMany({ data: bans })
  }
  return matches.length
}

/** Заполняет статистику сыгранным картам, у которых её ещё нет. Ничего не перезаписывает. */
export async function generateDemoStats() {
  const maps = await prisma.matchMap.findMany({
    where: { stats: { none: {} }, match: { status: 'FINISHED' } },
    include: { match: true },
    orderBy: { id: 'asc' },
  })
  const players = await prisma.player.findMany({ where: { role: { not: 'COACH' } }, orderBy: { id: 'asc' } })
  const roster = Map.groupBy(players, (p) => p.teamId)
  let filled = 0

  for (const map of maps) {
    const random = generator(map.id * 7919)
    const ids = [map.match.team1Id, map.match.team2Id]
    const teams = ids.map((teamId) =>
      (roster.get(teamId) ?? []).slice(0, 5).map(
        (p): Totals => ({
          playerId: p.id,
          teamId: teamId!,
          // постоянный уровень игрока плюс форма на этой карте
          skill: 0.8 + ((p.id * 37) % 50) / 100 + random() * 0.25,
          kills: 0,
          deaths: 0,
          assists: 0,
          headshots: 0,
          damage: 0,
          kastRounds: 0,
          firstKills: 0,
          firstDeaths: 0,
          multiKillRounds: 0,
        }),
      ),
    )
    if (teams.some((t) => t.length < 5)) continue

    const rounds = map.score1 + map.score2
    const winners = [...Array(map.score1).fill(0), ...Array(map.score2).fill(1)]
    for (const winner of winners) playRound(teams, winner, random)

    await prisma.playerMapStats.createMany({
      data: teams.flat().map(({ skill, damage, kastRounds, ...row }) => ({
        ...row,
        matchMapId: map.id,
        adr: Number((damage / rounds).toFixed(1)),
        kast: Number(((kastRounds / rounds) * 100).toFixed(1)),
      })),
    })
    filled++
  }
  return filled
}
