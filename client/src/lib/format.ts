const fmt = (options: Intl.DateTimeFormatOptions) => (value: string | number | Date) =>
  new Intl.DateTimeFormat('ru-RU', options).format(new Date(value))

export const day = fmt({ day: 'numeric', month: 'short' })
export const time = fmt({ hour: '2-digit', minute: '2-digit' })
export const dateTime = fmt({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export const fullDate = fmt({ day: 'numeric', month: 'long', year: 'numeric' })
export const monthYear = fmt({ month: 'long', year: 'numeric' })

/** Русское склонение: 1 карта, 2 карты, 5 карт. */
export const plural = (n: number, one: string, few: string, many: string) =>
  n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many

export const age = (birthDate: string) => {
  const born = new Date(birthDate)
  const now = new Date()
  const hadBirthday = now.getMonth() - born.getMonth() || now.getDate() - born.getDate()
  return now.getFullYear() - born.getFullYear() - (hadBirthday < 0 ? 1 : 0)
}

export const placeName = (from: number, to?: number | null) =>
  to && to !== from ? `${from}–${to} место` : `${from} место`

export const range = (from: string, to: string) => `${day(from)} – ${day(to)}`
export const money = (value: number) => `$${value.toLocaleString('ru-RU')}`

export const tierName = { MAJOR: 'Major', PREMIER: 'Premier', ONLINE: 'Online' }
export const statusName = { UPCOMING: 'Скоро', LIVE: 'Live', FINISHED: 'Завершён' }
export const roleName = { RIFLER: 'Рифлер', AWPER: 'Снайпер', IGL: 'Капитан', COACH: 'Тренер' }

export const predictionsOpen = (m: { status: string; scheduledAt: string; team1Id: number | null; team2Id: number | null }) =>
  m.status === 'SCHEDULED' && new Date(m.scheduledAt) > new Date() && !!m.team1Id && !!m.team2Id

export const roundName = (round: number, total: number) =>
  ['Гранд-финал', 'Полуфинал', 'Четвертьфинал', '1/8 финала', '1/16 финала'][total - round] ?? `Раунд ${round}`
