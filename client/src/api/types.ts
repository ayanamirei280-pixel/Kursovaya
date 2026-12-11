export type User = { id: number; email: string; username: string; role: 'USER' | 'ADMIN'; avatarUrl?: string | null }
export type Paged<T> = { data: T[]; meta: { page: number; limit: number; total: number; pages: number } }

export type TeamBrief = { id: number; name: string; slug: string; tag: string; logoUrl?: string | null; country?: string | null }

export type Player = {
  id: number
  nickname: string
  realName?: string | null
  country?: string | null
  photoUrl?: string | null
  birthDate?: string | null
  twitterUrl?: string | null
  twitchUrl?: string | null
  role: 'RIFLER' | 'AWPER' | 'IGL' | 'COACH'
  teamId?: number | null
  team?: TeamBrief | null
}

export type Team = TeamBrief & { ranking?: number | null; players: Player[] }

export type Tournament = {
  id: number
  name: string
  slug: string
  description: string
  organizer?: string | null
  location?: string | null
  prizePool: number
  startDate: string
  endDate: string
  status: 'UPCOMING' | 'LIVE' | 'FINISHED'
  tier: 'MAJOR' | 'PREMIER' | 'ONLINE'
  logoUrl?: string | null
  bannerUrl?: string | null
  streamUrl?: string | null
  _count?: { teams: number }
}

export type Match = {
  id: number
  stageId: number
  round: number
  bracketPosition: number
  team1Id: number | null
  team2Id: number | null
  score1: number
  score2: number
  bestOf: number
  scheduledAt: string
  status: 'SCHEDULED' | 'LIVE' | 'FINISHED'
  winnerId: number | null
  team1: (TeamBrief & { players?: Player[] }) | null
  team2: (TeamBrief & { players?: Player[] }) | null
  stage: { id: number; name: string; format: 'SWISS' | 'SINGLE_ELIM'; tournament: { id: number; name: string; slug: string } }
  votes: { total: number; percent1: number | null; percent2: number | null }
  myPrediction: number | null
  maps?: { id: number; mapName: string; score1: number; score2: number; pickedById: number | null }[]
  bans?: { teamId: number; mapName: string }[]
}

export type Summary = {
  maps: number
  rounds: number
  kills: number
  deaths: number
  assists: number
  headshots: number
  firstKills: number
  firstDeaths: number
  kd: number
  hsPercent: number
  kpr: number
  dpr: number
  adr: number
  kast: number
  multiKillPercent: number
  openingDiff: number
  rating: number
}

type StatPlayer = Pick<Player, 'id' | 'nickname' | 'country' | 'photoUrl' | 'role'>
export type StatLine = {
  teamId: number
  player: StatPlayer
  multiKillRounds: number
  extra: Record<'tradeKills' | 'clutchesWon' | 'awpKills' | 'utilityDamage', number | null>
  stats: Summary
}
export type MatchStats = {
  total: StatLine[]
  maps: { id: number; order: number; mapName: string; score1: number; score2: number; players: StatLine[] }[]
}
export type FormPlayer = StatPlayer & { stats: Summary }
export type FormTeam = TeamBrief & { ranking?: number | null; players: FormPlayer[] }

export type MapStat = {
  mapName: string
  played: number
  wins: number
  winRate: number | null
  picks: number
  pickRate: number | null
  bans: number
  banRate: number | null
}
export type HistoryMatch = {
  id: number
  scheduledAt: string
  bestOf: number
  tournament: string
  opponent: TeamBrief | null
  score: number
  opponentScore: number
  won: boolean
}
export type HistoryTeam = TeamBrief & { streak: number; maps: MapStat[]; matches: HistoryMatch[] }
export type TeamHistoryData = { days: number; minMaps: number; teams: (HistoryTeam | null)[] }

type TournamentBrief = { id: number; name: string; slug: string; endDate: string }
export type PlayerProfile = {
  player: Player & { team: (TeamBrief & { ranking?: number | null }) | null }
  days: number
  minMaps: number
  stats: Summary
  skills: { key: string; label: string; hint: string; score: number | null }[]
  rank: { position: number; total: number } | null
  prizeMoney: number
  trophies: { tournament: TournamentBrief; placement: number }[]
  mvps: TournamentBrief[]
  matches: (Omit<HistoryMatch, 'won' | 'bestOf'> & { status: Match['status']; won: boolean | null })[]
}

export type Standing = {
  teamId: number
  wins: number
  losses: number
  buchholz: number
  status: 'ADVANCED' | 'ELIMINATED' | 'ACTIVE'
  team: TeamBrief
}

export type Stage = {
  id: number
  name: string
  order: number
  format: 'SWISS' | 'SINGLE_ELIM'
  bestOf: number
  matches: Match[]
  standings: Standing[]
}

export type News = {
  id: number
  title: string
  slug: string
  excerpt: string
  content: string
  coverUrl?: string | null
  category: string
  publishedAt: string
  tournamentId?: number | null
  tournament?: { name: string; slug: string } | null
  author?: { username: string } | null
}

export type PrizeSlot = { position: number; from: number; to: number; prize: number; team: TeamBrief | null }

export type TournamentDetails = Tournament & {
  prizes: PrizeSlot[]
  teams: { teamId: number; seed: number | null; placement: number | null; placementTo: number | null; prize: number | null; team: TeamBrief }[]
  stages: Stage[]
  news: News[]
}
