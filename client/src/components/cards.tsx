import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, MapPin } from 'lucide-react'
import type { News, Tournament } from '../api/types'
import { day, money, range } from '../lib/format'

export const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()

export function TournamentCard({ t, compact }: { t: Tournament; compact?: boolean }) {
  return (
    <Link className="tile" to={`/tournaments/${t.slug}`}>
      {t.logoUrl ? <img className="thumb" src={t.logoUrl} alt="" /> : <span className="thumb">{initials(t.name)}</span>}
      <div style={{ minWidth: 0 }}>
        <h3>{t.name}</h3>
        <div className="muted small row" style={{ gap: 6 }}><MapPin size={13} /> {t.location ?? 'Онлайн'}</div>
        <div className="small row" style={{ gap: 6 }}><Calendar size={13} /> {range(t.startDate, t.endDate)}</div>
        {!compact && (
          <div className="row small" style={{ marginTop: 4 }}>
            <b>{money(t.prizePool)}</b>
            {t.status === 'LIVE' && <span className="badge live">Live</span>}
          </div>
        )}
      </div>
    </Link>
  )
}

export function NewsCard({ item }: { item: News }) {
  return (
    <Link className="tile" to={`/news/${item.slug}`}>
      {item.coverUrl ? <img className="thumb" src={item.coverUrl} alt="" /> : <span className="thumb">{initials(item.category)}</span>}
      <div style={{ minWidth: 0 }}>
        <div className="muted small">{item.category} · {day(item.publishedAt)}</div>
        <h3 style={{ marginTop: 4 }}>{item.title}</h3>
      </div>
    </Link>
  )
}

export function Countdown({ to }: { to: string }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const left = Math.max(0, Math.floor((new Date(to).getTime() - now) / 1000))
  const parts: [number, string][] = [
    [Math.floor(left / 86400), 'дней'],
    [Math.floor(left / 3600) % 24, 'часов'],
    [Math.floor(left / 60) % 60, 'мин'],
    [left % 60, 'сек'],
  ]
  return (
    <div className="countdown">
      {parts.map(([value, label]) => (
        <div key={label}>
          <b>{String(value).padStart(2, '0')}</b>
          <span className="muted small">{label}</span>
        </div>
      ))}
    </div>
  )
}
