import type { Prisma } from '@prisma/client'
import { swissStandings, type PlayedMatch } from './swiss'

/** Соотношение призовых по местам; нормируется на число участников. */
const WEIGHTS = [500, 170, 100, 60, 45, 45, 45, 45, ...Array(8).fill(20), ...Array(16).fill(10)]

export type Block = { from: number; to: number }
export type Slot = Block & { position: number; prize: number }

/** Swiss на 16 или 32 команды выбывает группами 2-3, 1-3 и 0-3 (3k, 3k и 2k команд). */
function swissBlocks(size: number): Block[] {
  if (size % 16) return [{ from: size / 2 + 1, to: size }]
  const k = size / 16
  let from = size / 2 + 1
  return [3 * k, 3 * k, 2 * k].map((count) => ({ from, to: (from += count) - 1 }))
}

/** Группы мест, делящих одну позицию. swissSize = 0 — турнир без Swiss-стадии. */
export function placeBlocks(teams: number, swissSize: number): Block[] {
  const single = [1, 2, 3, 4].map((n) => ({ from: n, to: n }))
  const bySwiss = swissSize ? swissBlocks(swissSize) : []
  const playoff = [{ from: 5, to: 8 }, { from: 9, to: 16 }, { from: 17, to: 32 }]
  const limit = bySwiss.length ? bySwiss[0].from - 1 : teams
  return [...single, ...playoff.filter((b) => b.from <= limit), ...bySwiss]
    .filter((b) => b.from <= teams)
    .map((b) => ({ from: b.from, to: Math.min(b.to, teams) }))
}

/** Один слот на каждое место; места внутри группы получают поровну. */
export function prizeSlots(pool: number, teams: number, swissSize = 0): Slot[] {
  const weights = Array.from({ length: teams }, (_, i) => WEIGHTS[i] ?? WEIGHTS[WEIGHTS.length - 1])
  const total = weights.reduce((a, b) => a + b, 0)
  const slots = placeBlocks(teams, swissSize).flatMap(({ from, to }) => {
    const size = to - from + 1
    const share = weights.slice(from - 1, to).reduce((a, b) => a + b, 0) / size
    const prize = Math.floor((pool * share) / total)
    return Array.from({ length: size }, (_, i) => ({ position: from + i, from, to, prize }))
  })
  // остаток от округления достаётся чемпиону, чтобы сумма совпала с фондом
  if (slots.length) slots[0].prize += pool - slots.reduce((n, s) => n + s.prize, 0)
  return slots
}

export type PlayoffMatch = {
  round: number
  team1Id: number | null
  team2Id: number | null
  winnerId: number | null
  score1: number
  score2: number
  maps: { score1: number; score2: number }[]
}

type SwissRow = { teamId: number; wins: number; status: string }

/**
 * Позиция каждой команды, чьё место уже определено результатами.
 * swiss должен быть отсортирован от лучших к худшим.
 */
export function placeTeams(teams: number, swiss: SwissRow[], playoff: PlayoffMatch[]) {
  const positions = new Map<number, number>()
  const rounds = Math.max(0, ...playoff.map((m) => m.round))

  // разница карт и раундов в плей-офф разводит команды, вылетевшие на одной стадии
  const margin = (teamId: number) =>
    playoff.reduce(
      ([maps, points], m) => {
        const sign = m.team1Id === teamId ? 1 : m.team2Id === teamId ? -1 : 0
        const diff = m.maps.reduce((n, x) => n + x.score1 - x.score2, 0)
        return [maps + sign * (m.score1 - m.score2), points + sign * diff]
      },
      [0, 0],
    )
  const loser = (m: PlayoffMatch) => (m.winnerId === m.team1Id ? m.team2Id! : m.team1Id!)

  for (let round = 1; round <= rounds; round++) {
    const matches = playoff.filter((m) => m.round === round)
    const decided = matches.filter((m) => m.winnerId)
    const depth = rounds - round
    if (depth === 0) {
      for (const m of decided) positions.set(m.winnerId!, 1).set(loser(m), 2)
      continue
    }
    // 3-е и 4-е места различаются, поэтому ждём оба полуфинала
    if (depth === 1 && decided.length < matches.length) continue
    decided
      .map(loser)
      .map((teamId) => ({ teamId, margin: margin(teamId) }))
      .sort((a, b) => b.margin[0] - a.margin[0] || b.margin[1] - a.margin[1] || a.teamId - b.teamId)
      .forEach(({ teamId }, i) => positions.set(teamId, 2 ** depth + 1 + i))
  }

  const eliminated = swiss.filter((s) => s.status === 'ELIMINATED')
  if (eliminated.length) {
    const blocks = swissBlocks(swiss.length)
    for (const [i, block] of blocks.entries()) {
      const wins = blocks.length === 1 ? null : 2 - i
      eliminated
        .filter((s) => wins === null || s.wins === wins)
        .slice(0, block.to - block.from + 1)
        .forEach((s, n) => positions.set(s.teamId, block.from + n))
    }
  }
  return new Map([...positions].filter(([, position]) => position <= teams))
}

/** Слоты турнира с командами, уже занявшими свои места. */
export async function tournamentPrizes(db: Prisma.TransactionClient, tournamentId: number) {
  const tournament = await db.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    include: {
      teams: true,
      stages: { orderBy: { order: 'asc' }, include: { matches: { include: { maps: true } } } },
    },
  })
  const seeds = tournament.teams.map((t, i) => ({ teamId: t.teamId, seed: t.seed ?? i + 1 }))

  const swissStage = tournament.stages.find((s) => s.format === 'SWISS')
  let swiss: ReturnType<typeof swissStandings> = []
  if (swissStage) {
    const played = swissStage.matches.filter((m): m is typeof m & PlayedMatch => m.team1Id !== null && m.team2Id !== null)
    const first = new Set(played.filter((m) => m.round === 1).flatMap((m) => [m.team1Id, m.team2Id]))
    swiss = swissStandings(seeds.filter((s) => !first.size || first.has(s.teamId)), played)
  }
  const playoff = tournament.stages.filter((s) => s.format === 'SINGLE_ELIM').at(-1)?.matches ?? []

  // пока участников нет, показывается стандартная сетка на 16 мест
  const count = tournament.teams.length || 16
  const swissSize = swissStage && swiss.length % 8 === 0 ? swiss.length : 0
  const positions = placeTeams(count, swiss, playoff)
  const byPosition = new Map([...positions].map(([teamId, position]) => [position, teamId]))

  return prizeSlots(tournament.prizePool, count, swissSize).map((slot) => ({
    ...slot,
    teamId: byPosition.get(slot.position) ?? null,
  }))
}

/** Записывает занятые места и выигранные суммы участникам турнира. */
export async function syncPrizes(db: Prisma.TransactionClient, tournamentId: number) {
  const slots = await tournamentPrizes(db, tournamentId)
  await db.tournamentTeam.updateMany({ where: { tournamentId }, data: { placement: null, placementTo: null, prize: null } })
  for (const slot of slots) {
    if (!slot.teamId) continue
    await db.tournamentTeam.updateMany({
      where: { tournamentId, teamId: slot.teamId },
      data: { placement: slot.from, placementTo: slot.to, prize: slot.prize },
    })
  }
}
