import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Medal, Star, Trophy } from 'lucide-react'
import { useData } from '../api/client'
import type { PlayerProfile } from '../api/types'
import { Crest, Empty, Load, Section } from '../components/ui'
import { age, dateTime, money, plural, roleName } from '../lib/format'

function Facts({ profile }: { profile: PlayerProfile }) {
  const { player, rank, trophies, mvps, prizeMoney } = profile
  const titles = trophies.filter((t) => t.placement === 1).length

  return (
    <dl className="facts">
      <dt>Возраст</dt>
      <dd>{player.birthDate ? `${age(player.birthDate)} ${plural(age(player.birthDate), 'год', 'года', 'лет')}` : '–'}</dd>
      <dt>Команда</dt>
      <dd>
        {player.team ? (
          <Link to={`/teams/${player.team.slug}`} className="team"><Crest team={player.team} size={20} /> {player.team.name}</Link>
        ) : 'Свободный агент'}
      </dd>
      <dt title="Пятая часть командных призовых за турниры, в которых играл игрок">Призовые (?)</dt>
      <dd>{money(prizeMoney)}</dd>
      <dt>Место по рейтингу</dt>
      <dd>{rank ? <><b>#{rank.position}</b> <span className="muted small">из {rank.total}</span></> : '–'}</dd>
      <dt>Достижения</dt>
      <dd className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
        {titles > 0 && <span className="chip gold">{titles} × чемпион</span>}
        {mvps.length > 0 && <span className="chip">{mvps.length} × MVP</span>}
        {!titles && !mvps.length && <span className="muted">пока нет</span>}
      </dd>
    </dl>
  )
}

function Trophies({ profile }: { profile: PlayerProfile }) {
  const items = [
    ...profile.trophies.map((t) => ({
      ...t.tournament,
      key: `place-${t.tournament.id}`,
      label: t.placement === 1 ? 'Чемпион' : `${t.placement} место`,
      kind: t.placement === 1 ? 'gold' : 'silver',
      Icon: t.placement === 1 ? Trophy : Medal,
    })),
    ...profile.mvps.map((t) => ({ ...t, key: `mvp-${t.id}`, label: 'MVP', kind: 'mvp', Icon: Star })),
  ]
  if (!items.length) return null

  return (
    <div className="trophies">
      {items.map(({ key, kind, Icon, label, name, slug, endDate }) => (
        <Link key={key} to={`/tournaments/${slug}`} className={`trophy ${kind}`} title={`${label} — ${name}`}>
          <Icon size={26} />
          <b>{label}</b>
          <span>{name}</span>
          <small>{new Date(endDate).getFullYear()}</small>
        </Link>
      ))}
    </div>
  )
}

function Statistics({ profile }: { profile: PlayerProfile }) {
  const { stats, skills, days, minMaps, player } = profile
  const [full, setFull] = useState(false)
  const details: [string, string][] = [
    ['K / D', stats.kd.toFixed(2)],
    ['Убийства — смерти', `${stats.kills} — ${stats.deaths}`],
    ['Ассисты', String(stats.assists)],
    ['ADR', stats.adr.toFixed(1)],
    ['KAST', `${stats.kast.toFixed(1)}%`],
    ['Убийства в голову', `${stats.hsPercent.toFixed(1)}%`],
    ['Убийства за раунд', stats.kpr.toFixed(2)],
    ['Раунды с мульти-киллом', `${stats.multiKillPercent.toFixed(1)}%`],
  ]

  return (
    <Section title={`Статистика ${player.nickname}`}>
      <div className="muted small">За {days} дней · {stats.maps} {plural(stats.maps, 'карта', 'карты', 'карт')}</div>
      {!stats.maps ? <Empty>За это время игрок не сыграл ни одной карты</Empty> : (
        <>
          <div className="skill rating">
            <span>Рейтинг</span>
            <b className={stats.rating >= 1.1 ? 'good' : stats.rating < 0.9 ? 'bad' : ''}>{stats.rating.toFixed(2)}</b>
          </div>
          {skills.map((skill) => (
            <div className="skill" key={skill.key} title={skill.hint}>
              <span>{skill.label}</span>
              <span><b>{skill.score ?? '–'}</b><small>/100</small></span>
              <i role="meter" aria-label={skill.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={skill.score ?? undefined}>
                <i style={{ width: `${skill.score ?? 0}%` }} />
              </i>
            </div>
          ))}
          <div className="muted small">
            Оценка — доля игроков, которых он обходит по показателю (среди сыгравших от {minMaps} карт).
          </div>
          <button type="button" className="btn wide" aria-expanded={full} onClick={() => setFull(!full)}>
            {full ? 'Свернуть' : 'Вся статистика'}
          </button>
          {full && (
            <dl className="facts">
              {details.map(([label, value]) => (
                <div key={label} style={{ display: 'contents' }}><dt>{label}</dt><dd>{value}</dd></div>
              ))}
            </dl>
          )}
        </>
      )}
    </Section>
  )
}

function Matches({ profile }: { profile: PlayerProfile }) {
  return (
    <Section title="Ближайшие и последние матчи">
      {profile.matches.length ? (
        <div className="stack" style={{ gap: 6 }}>
          {profile.matches.map((m) => (
            <Link key={m.id} to={`/matches/${m.id}`} className={`player-match ${m.won === null ? '' : m.won ? 'won' : 'lost'}`}>
              <Crest team={m.opponent} size={30} />
              <span>
                <span><span className="muted small">VS </span><b>{m.opponent?.name ?? 'TBD'}</b></span>
                <small className="muted">{m.tournament}</small>
              </span>
              {m.status === 'SCHEDULED' ? (
                <span className="muted small">{dateTime(m.scheduledAt)}</span>
              ) : (
                <span className="result">
                  {m.status === 'LIVE' && <span className="badge live">Live</span>} {m.score} : {m.opponentScore}
                  <small>{m.won === null ? '' : m.won ? 'победа' : 'поражение'}</small>
                </span>
              )}
            </Link>
          ))}
        </div>
      ) : <Empty>Матчей пока нет</Empty>}
    </Section>
  )
}

export default function PlayerPage() {
  const { id } = useParams()
  const query = useData<PlayerProfile>(`/players/${id}/profile`)

  return (
    <Load query={query}>
      {(profile) => {
        const p = profile.player
        return (
          <>
            <section className="card player-card">
              <div className="player-photo">
                <span className="badge">{roleName[p.role]}</span>
                {p.photoUrl ? <img src={p.photoUrl} alt={p.nickname} /> : <strong>{p.nickname.slice(0, 2).toUpperCase()}</strong>}
                <div className="row between">
                  <span>{p.country}</span>
                  {p.team && <Crest team={p.team} size={36} />}
                </div>
              </div>
              <div className="stack" style={{ gap: 12 }}>
                <div className="row between">
                  <div>
                    <h1>{p.nickname}</h1>
                    <div className="muted">{p.realName}</div>
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    {p.twitterUrl && <a className="btn mini" href={p.twitterUrl} target="_blank" rel="noreferrer">X / Twitter</a>}
                    {p.twitchUrl && <a className="btn mini" href={p.twitchUrl} target="_blank" rel="noreferrer">Twitch</a>}
                  </div>
                </div>
                <Facts profile={profile} />
              </div>
            </section>

            <Trophies profile={profile} />

            <div className="player-columns">
              <Statistics key={p.id} profile={profile} />
              <Matches profile={profile} />
            </div>
          </>
        )
      }}
    </Load>
  )
}
