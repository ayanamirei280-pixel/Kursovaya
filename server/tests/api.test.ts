import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app'
import { prisma } from '../src/lib/prisma'

describe.skipIf(!process.env.TEST_DATABASE_URL)('REST API', () => {
  const app = createApp()
  const api = (path: string) => `/api/v1${path}`
  let admin: string
  let fan: string
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` })

  const register = async (username: string) => {
    const res = await request(app)
      .post(api('/auth/register'))
      .send({ username, email: `${username}@fragline.test`, password: 'test-password-1' })
    expect(res.status).toBe(201)
    return res
  }

  beforeAll(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE "User", "Team", "Tournament", "News" RESTART IDENTITY CASCADE',
    )
    await register('boss')
    await prisma.user.update({ where: { username: 'boss' }, data: { role: 'ADMIN' } })
    const login = await request(app)
      .post(api('/auth/login'))
      .send({ email: 'boss@fragline.test', password: 'test-password-1' })
    admin = login.body.data.accessToken
    fan = (await register('fan')).body.data.accessToken
  })

  afterAll(() => prisma.$disconnect())

  it('не пускает обычного пользователя в управление', async () => {
    const body = { name: 'Team X', tag: 'X' }
    expect((await request(app).post(api('/teams')).send(body)).status).toBe(401)
    expect((await request(app).post(api('/teams')).set(auth(fan)).send(body)).status).toBe(403)
  })

  it('проверяет входные данные', async () => {
    const res = await request(app).post(api('/teams')).set(auth(admin)).send({ name: 'A', logoUrl: 'javascript:x' })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })

  it('обновляет refresh-токен и не принимает использованный', async () => {
    const first = await register('rotator')
    const cookie = first.headers['set-cookie']
    expect((await request(app).post(api('/auth/refresh')).set('Cookie', cookie)).status).toBe(200)
    expect((await request(app).post(api('/auth/refresh')).set('Cookie', cookie)).status).toBe(401)
  })

  it('сетка: прогноз → результат → победитель проходит дальше → очки', async () => {
    const teamIds: number[] = []
    for (const name of ['Alpha', 'Bravo', 'Charlie', 'Delta']) {
      const res = await request(app).post(api('/teams')).set(auth(admin)).send({ name, tag: name.slice(0, 3) })
      teamIds.push(res.body.data.id)
    }
    const tournament = await request(app)
      .post(api('/tournaments'))
      .set(auth(admin))
      .send({ name: 'Тестовый кубок', startDate: '2027-01-01', endDate: '2027-01-05' })
    expect(tournament.body.data.slug).toBe('testovyy-kubok')
    const tid = tournament.body.data.id
    for (const [i, teamId] of teamIds.entries()) {
      await request(app).post(api(`/tournaments/${tid}/teams`)).set(auth(admin)).send({ teamId, seed: i + 1 })
    }
    const stage = await request(app)
      .post(api(`/tournaments/${tid}/stages`))
      .set(auth(admin))
      .send({ name: 'Playoffs', format: 'SINGLE_ELIM', bestOf: 1 })
    const generated = await request(app).post(api(`/stages/${stage.body.data.id}/generate`)).set(auth(admin)).send({})
    expect(generated.status).toBe(201)
    const [semi, , final] = generated.body.data
    expect(final.team1Id).toBeNull()

    const predict = await request(app)
      .post(api(`/matches/${semi.id}/predict`))
      .set(auth(fan))
      .send({ teamId: semi.team1Id })
    expect(predict.body.data.votes).toMatchObject({ percent1: 100, percent2: 0 })

    const result = await request(app)
      .patch(api(`/matches/${semi.id}/result`))
      .set(auth(admin))
      .send({ score1: 1, score2: 0 })
    expect(result.status).toBe(200)

    const next = await request(app).get(api(`/matches/${final.id}`))
    expect(next.body.data.team1.id).toBe(semi.team1Id)

    const late = await request(app)
      .post(api(`/matches/${semi.id}/predict`))
      .set(auth(fan))
      .send({ teamId: semi.team2Id })
    expect(late.status).toBe(409)

    const board = await request(app).get(api('/pickem/leaderboard'))
    expect(board.body.data[0]).toMatchObject({ user: { username: 'fan' }, correct: 1, points: 10 })
  })

  it('статистика игроков: ввод по карте, итог, форма и сохранность при исправлении счёта', async () => {
    const [semi] = await prisma.match.findMany({ where: { status: 'FINISHED' } })
    const player = await prisma.player.create({ data: { nickname: 'ace', teamId: semi.team1Id } })
    const maps = [{ mapName: 'Mirage', score1: 13, score2: 7 }]
    await request(app).patch(api(`/matches/${semi.id}/result`)).set(auth(admin)).send({ maps })
    const [map] = await prisma.matchMap.findMany({ where: { matchId: semi.id } })

    const url = api(`/matches/${semi.id}/maps/${map.id}/stats`)
    const row = { playerId: player.id, teamId: semi.team1Id, kills: 20, deaths: 10, assists: 4, adr: 95, kast: 80 }
    expect((await request(app).put(url).set(auth(fan)).send({ players: [row] })).status).toBe(403)
    const tooManyDeaths = { players: [{ ...row, deaths: 21 }] }
    expect((await request(app).put(url).set(auth(admin)).send(tooManyDeaths)).status).toBe(400)
    expect((await request(app).put(url).set(auth(admin)).send({ players: [row] })).status).toBe(204)

    const fixed = { maps: [{ ...maps[0], score2: 8 }] }
    await request(app).patch(api(`/matches/${semi.id}/result`)).set(auth(admin)).send(fixed)
    const stats = await request(app).get(api(`/matches/${semi.id}/stats`))
    expect(stats.body.data.total[0]).toMatchObject({ player: { nickname: 'ace' }, stats: { kills: 20, kd: 2 } })
    expect(stats.body.data.maps[0].players).toHaveLength(1)

    // в форму для другого матча эти карты попадают, для самого матча — нет
    await prisma.match.update({ where: { id: semi.id }, data: { scheduledAt: new Date(Date.now() - 86_400_000) } })
    const final = await prisma.match.findFirstOrThrow({ where: { status: 'SCHEDULED', team1Id: semi.team1Id } })
    const form = await request(app).get(api(`/matches/${final.id}/form`))
    expect(form.body.data.teams[0].players[0].stats).toMatchObject({ maps: 1, kills: 20 })
    const own = await request(app).get(api(`/matches/${semi.id}/form`))
    expect(own.body.data.teams[0].players[0].stats.maps).toBe(0)
  })

  it('профиль игрока: статистика, матчи и необязательные показатели', async () => {
    const player = await prisma.player.findFirstOrThrow({ where: { nickname: 'ace' } })
    const [row] = await prisma.playerMapStats.findMany({ where: { playerId: player.id }, include: { matchMap: true } })
    const url = api(`/matches/${row.matchMap.matchId}/maps/${row.matchMapId}/stats`)
    const base = { playerId: player.id, teamId: row.teamId, kills: 20, deaths: 10, assists: 4, adr: 95, kast: 80 }
    const put = (extra: object) => request(app).put(url).set(auth(admin)).send({ players: [{ ...base, ...extra }] })

    expect((await put({ awpKills: 21 })).status).toBe(400)
    expect((await put({ awpKills: 5 })).status).toBe(204)
    const stats = await request(app).get(api(`/matches/${row.matchMap.matchId}/stats`))
    expect(stats.body.data.total[0].extra).toMatchObject({ awpKills: 5, tradeKills: null })

    await request(app).patch(api(`/players/${player.id}`)).set(auth(admin)).send({ birthDate: '2004-05-01' })
    const profile = await request(app).get(api(`/players/${player.id}/profile`))
    expect(profile.status).toBe(200)
    expect(profile.body.data).toMatchObject({ stats: { maps: 1, kills: 20 }, rank: null, prizeMoney: 0 })
    expect(profile.body.data.player.birthDate).toContain('2004-05-01')
    expect(profile.body.data.matches.some((m: { won: boolean | null }) => m.won === true)).toBe(true)
    expect((await request(app).get(api('/players/999999/profile'))).status).toBe(404)

  })

  it('баны и история команд: счёт с точки зрения команды, серия и карты', async () => {
    const semi = await prisma.match.findFirstOrThrow({ where: { status: 'FINISHED' } })
    const final = await prisma.match.findFirstOrThrow({ where: { status: 'SCHEDULED', team1Id: semi.team1Id } })
    const patch = (body: object) => request(app).patch(api(`/matches/${semi.id}/result`)).set(auth(admin)).send(body)
    const maps = [{ mapName: 'Mirage', score1: 13, score2: 8, pickedById: semi.team1Id }]

    expect((await patch({ maps, bans: [{ teamId: semi.team1Id, mapName: 'Mirage' }] })).status).toBe(400)
    expect((await patch({ maps, bans: [{ teamId: semi.team1Id, mapName: 'Nuke' }] })).status).toBe(200)

    const history = await request(app).get(api(`/matches/${final.id}/history`))
    const [team] = history.body.data.teams
    expect(team.streak).toBe(1)
    expect(team.matches[0]).toMatchObject({ id: semi.id, score: 1, opponentScore: 0, won: true })
    const map = (name: string) => team.maps.find((m: { mapName: string }) => m.mapName === name)
    // одной карты мало для процента побед
    expect(map('Mirage')).toMatchObject({ played: 1, wins: 1, winRate: null, pickRate: 100 })
    expect(map('Nuke')).toMatchObject({ played: 0, banRate: 100 })

    const own = await request(app).get(api(`/matches/${semi.id}/history`))
    expect(own.body.data.teams[0].matches).toHaveLength(0)
  })

  it('призовые: проигравший полуфинал получает место после обоих полуфиналов', async () => {
    const tournament = await prisma.tournament.findFirstOrThrow({ where: { slug: 'testovyy-kubok' } })
    await request(app).patch(api(`/tournaments/${tournament.id}`)).set(auth(admin)).send({ prizePool: 8750 })
    const view = () => request(app).get(api('/tournaments/testovyy-kubok'))
    const before = (await view()).body.data.prizes
    expect(before.reduce((n: number, s: { prize: number }) => n + s.prize, 0)).toBe(8750)
    expect(before.every((s: { team: unknown }) => s.team === null)).toBe(true)

    const other = await prisma.match.findFirstOrThrow({ where: { status: 'SCHEDULED', round: 1 } })
    await request(app).patch(api(`/matches/${other.id}/result`)).set(auth(admin)).send({ score1: 1, score2: 0 })
    const after = (await view()).body.data
    expect(after.prizes.map((s: { team: unknown }) => !!s.team)).toEqual([false, false, true, true])
    const placed = after.teams.filter((t: { placement: number | null }) => t.placement)
    expect(placed.map((t: { placement: number }) => t.placement).sort()).toEqual([3, 4])
  })
})
