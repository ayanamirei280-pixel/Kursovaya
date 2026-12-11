import { prisma } from '../lib/prisma'

export const teamBrief = { id: true, name: true, slug: true, tag: true, logoUrl: true, country: true } as const

export const matchInclude = {
  team1: { select: teamBrief },
  team2: { select: teamBrief },
  stage: {
    select: {
      id: true,
      name: true,
      format: true,
      tournament: { select: { id: true, name: true, slug: true, logoUrl: true } },
    },
  },
} as const

type VotableMatch = { id: number; team1Id: number | null; team2Id: number | null }

/** Добавляет к матчам проценты голосов Pick'em и прогноз текущего пользователя. */
export async function withVotes<T extends VotableMatch>(matches: T[], userId?: number) {
  const matchIds = matches.map((m) => m.id)
  const [counts, mine] = await Promise.all([
    prisma.prediction.groupBy({
      by: ['matchId', 'predictedWinnerId'],
      where: { matchId: { in: matchIds } },
      _count: { _all: true },
    }),
    userId ? prisma.prediction.findMany({ where: { userId, matchId: { in: matchIds } } }) : [],
  ])

  return matches.map((match) => {
    const count = (teamId: number | null) =>
      counts.find((c) => c.matchId === match.id && c.predictedWinnerId === teamId)?._count._all ?? 0
    const team1 = count(match.team1Id)
    const team2 = count(match.team2Id)
    const total = team1 + team2
    const percent1 = total ? Math.round((team1 / total) * 100) : null
    return {
      ...match,
      votes: { team1, team2, total, percent1, percent2: percent1 === null ? null : 100 - percent1 },
      myPrediction: mine.find((p) => p.matchId === match.id)?.predictedWinnerId ?? null,
    }
  })
}
