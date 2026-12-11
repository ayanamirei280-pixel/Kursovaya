import { describe, expect, it } from 'vitest'
import { buildBracket, seedOrder } from '../src/services/bracket'
import { resolveSeries } from '../src/services/series'
import { summarize } from '../src/services/playerStats'
import { mapStats, winStreak } from '../src/services/teamHistory'
import { skillScores } from '../src/services/playerProfile'
import { placeTeams, prizeSlots } from '../src/services/prizes'
import { pairSwiss, swissStandings, type PlayedMatch } from '../src/services/swiss'

describe('swiss', () => {
  for (const size of [8, 16, 32]) {
    it(`${size} команд: не больше 5 раундов, ровно половина проходит`, () => {
      const teams = Array.from({ length: size }, (_, i) => ({ teamId: i + 1, seed: i + 1 }))
      for (let attempt = 0; attempt < 100; attempt++) {
        const played: PlayedMatch[] = []
        let rounds = 0
        while (swissStandings(teams, played).some((s) => s.status === 'ACTIVE')) {
          for (const [team1Id, team2Id] of pairSwiss(swissStandings(teams, played), played)) {
            played.push({ team1Id, team2Id, winnerId: Math.random() < 0.5 ? team1Id : team2Id })
          }
          expect(++rounds).toBeLessThanOrEqual(5)
        }
        expect(swissStandings(teams, played).filter((s) => s.status === 'ADVANCED')).toHaveLength(size / 2)
      }
    })
  }

  it('сводит равные по счёту команды и избегает повторной встречи', () => {
    const teams = [1, 2, 3, 4].map((n) => ({ teamId: n, seed: n }))
    const draw = pairSwiss(swissStandings(teams, []), [])
    expect(draw).toEqual([[1, 4], [2, 3]])
    // 1 и 4 уже играли (без результата) — им нужны другие соперники
    const again = pairSwiss(swissStandings(teams, []), [{ team1Id: 1, team2Id: 4, winnerId: null }])
    expect(again).toEqual([[1, 3], [2, 4]])
  })
})
describe('bracket', () => {
  it('сеет 1 и 2 в разные половины', () => {
    expect(seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6])
  })

  it('строит QF → SF → GF с переходами', () => {
    const slots = buildBracket([1, 2, 3, 4, 5, 6, 7, 8])
    expect(slots).toHaveLength(7)
    expect(slots[0]).toMatchObject({ team1Id: 1, team2Id: 8, next: { position: 0, slot: 1 } })
    expect(slots[3]).toMatchObject({ team1Id: 3, team2Id: 6, next: { position: 1, slot: 2 } })
    expect(slots[6]).toMatchObject({ round: 3, team1Id: null, next: null })
  })

  it('отклоняет не степень двойки', () => {
    expect(() => buildBracket([1, 2, 3])).toThrow()
  })
})

describe('player stats', () => {
  const line = {
    rounds: 20, kills: 20, deaths: 10, assists: 4, headshots: 10, adr: 90, kast: 80,
    firstKills: 4, firstDeaths: 2, multiKillRounds: 5,
  }

  it('складывает карты и взвешивает ADR и KAST по раундам', () => {
    const total = summarize([line, { ...line, rounds: 30, kills: 15, deaths: 25, adr: 70, kast: 60 }])
    expect(total).toMatchObject({ maps: 2, rounds: 50, kills: 35, deaths: 35, kd: 1, adr: 78, kast: 68, openingDiff: 8 })
  })

  it('без карт возвращает нули, а не NaN', () => {
    expect(Object.values(summarize([])).every((v) => v === 0)).toBe(true)
  })
})

describe('team history', () => {
  const match = (winnerId: number, score1: number, score2: number) => ({
    team1Id: 2,
    team2Id: 1,
    winnerId,
    maps: [{ mapName: 'Nuke', score1, score2, pickedById: null }],
    bans: [],
  })

  it('считает победы на карте и для второй стороны', () => {
    const [nuke] = mapStats(1, [match(1, 5, 13), match(1, 9, 13), match(2, 13, 4)], ['Nuke'])
    expect(nuke).toMatchObject({ played: 3, wins: 2, winRate: 67, pickRate: null, banRate: null })
  })

  it('серия обрывается на первом поражении', () => {
    expect(winStreak(1, [match(1, 5, 13), match(1, 5, 13), match(2, 13, 4), match(1, 5, 13)])).toBe(2)
    expect(winStreak(1, [])).toBe(0)
  })
})

describe('player skills', () => {
  const line = (kills: number, awpKills: number | null) => ({
    rounds: 20,
    kills,
    adr: kills * 4,
    firstKills: 2,
    firstDeaths: 2,
    tradeKills: null,
    clutchesWon: null,
    awpKills,
    utilityDamage: null,
  })
  const pool = new Map([[1, [line(25, 10)]], [2, [line(15, 0)]], [3, [line(10, null)]]])
  const score = (id: number, key: string) => skillScores(id, pool).find((s) => s.key === key)!.score

  it('оценивает относительно других игроков', () => {
    expect([score(1, 'firepower'), score(2, 'firepower'), score(3, 'firepower')]).toEqual([100, 50, 0])
  })

  it('без внесённых данных оценки нет, а не ноль', () => {
    expect(score(1, 'sniping')).toBe(100)
    expect(score(3, 'sniping')).toBeNull()
    expect(score(1, 'utility')).toBeNull()
  })
})

describe('prizes', () => {
  const labels = (slots: { from: number; to: number }[]) => [...new Set(slots.map((s) => `${s.from}-${s.to}`))]

  it('делит весь фонд по местам, общие места получают поровну', () => {
    const slots = prizeSlots(1_250_000, 16, 16)
    expect(slots).toHaveLength(16)
    expect(slots.reduce((n, s) => n + s.prize, 0)).toBe(1_250_000)
    expect(labels(slots)).toEqual(['1-1', '2-2', '3-3', '4-4', '5-8', '9-11', '12-14', '15-16'])
    expect(new Set(slots.slice(4, 8).map((s) => s.prize)).size).toBe(1)
    expect(labels(prizeSlots(1000, 16))).toEqual(['1-1', '2-2', '3-3', '4-4', '5-8', '9-16'])
    expect(labels(prizeSlots(1000, 8, 8))).toEqual(['1-1', '2-2', '3-3', '4-4', '5-8'])
  })

  const match = (round: number, team1Id: number, team2Id: number, winnerId: number | null, score2 = 1) => ({
    round,
    team1Id,
    team2Id,
    winnerId,
    score1: winnerId === team1Id ? 2 : score2,
    score2: winnerId === team2Id ? 2 : winnerId ? score2 : 0,
    maps: [],
  })

  it('3-е и 4-е места ждут оба полуфинала и различаются по картам', () => {
    const first = match(1, 1, 4, 1, 0)
    expect(placeTeams(4, [], [first, match(1, 2, 3, null), match(2, 1, 0, null)]).size).toBe(0)
    const places = placeTeams(4, [], [first, match(1, 2, 3, 2, 1), match(2, 1, 2, 2)])
    expect(Object.fromEntries(places)).toEqual({ 2: 1, 1: 2, 3: 3, 4: 4 })
  })

  it('вылетевшие из Swiss занимают места по числу побед', () => {
    const swiss = Array.from({ length: 16 }, (_, i) => ({ teamId: i + 1, wins: 0, status: 'ACTIVE' }))
    swiss[14] = { teamId: 15, wins: 0, status: 'ELIMINATED' }
    swiss[15] = { teamId: 16, wins: 0, status: 'ELIMINATED' }
    expect(Object.fromEntries(placeTeams(16, swiss, []))).toEqual({ 15: 15, 16: 16 })
  })
})

describe('series', () => {
  it('считает BO3 по картам', () => {
    const maps = [{ score1: 13, score2: 5 }, { score1: 10, score2: 13 }, { score1: 16, score2: 14 }]
    expect(resolveSeries(3, { maps })).toEqual({ score1: 2, score2: 1, winnerSide: 1 })
  })

  it('отклоняет незавершённую серию, ничью и лишнюю карту', () => {
    expect(() => resolveSeries(3, { score1: 1, score2: 0 })).toThrow()
    expect(() => resolveSeries(1, { maps: [{ score1: 12, score2: 12 }] })).toThrow()
    expect(() => resolveSeries(1, { maps: [{ score1: 13, score2: 1 }, { score1: 13, score2: 1 }] })).toThrow()
  })
})
