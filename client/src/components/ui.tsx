import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { errorText } from '../api/client'
import type { TeamBrief } from '../api/types'

const hue = (text: string) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7)

/** Логотип команды; если файл не загружен — цветной значок с инициалами. */
export function Crest({ team, size = 24 }: { team?: { name: string; tag: string; logoUrl?: string | null } | null; size?: number }) {
  const style = { width: size, height: size, fontSize: size * 0.36 }
  if (!team) return <span className="crest" style={{ ...style, background: 'var(--border)' }}>?</span>
  if (team.logoUrl) return <img className="crest" style={style} src={team.logoUrl} alt={team.name} />
  return (
    <span className="crest" style={{ ...style, background: `hsl(${hue(team.name)} 55% 38%)` }} title={team.name}>
      {team.tag.slice(0, 2)}
    </span>
  )
}

export function TeamName({ team, size, lost, right }: { team?: TeamBrief | null; size?: number; lost?: boolean; right?: boolean }) {
  const name = <span className="name">{team?.name ?? 'TBD'}</span>
  return (
    <span className={`team${lost ? ' lost' : ''}${right ? ' right' : ''}`}>
      {right && name}
      <Crest team={team} size={size} />
      {!right && name}
    </span>
  )
}

export function Tabs<T extends string>({ items, value, onChange }: { items: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="tabs">
      {items.map(([key, label]) => (
        <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)}>
          {label}
        </button>
      ))}
    </div>
  )
}

export function Section({ title, more, children }: { title: string; more?: [string, string]; children: ReactNode }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>{title}</h2>
        {more && <Link className="link" to={more[0]}>{more[1]}</Link>}
      </div>
      {children}
    </section>
  )
}

export const Empty = ({ children }: { children: ReactNode }) => <div className="empty">{children}</div>

/** Единое отображение загрузки и ошибок запроса. */
export function Load<T>({ query, children }: { query: { data?: T; error: unknown; isPending: boolean }; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>
  if (query.error) return <div className="empty error">{errorText(query.error)}</div>
  return <Empty>Загрузка…</Empty>
}

export function Pager({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  if (pages <= 1) return null
  return (
    <div className="row" style={{ justifyContent: 'center' }}>
      <button className="btn mini" disabled={page <= 1} onClick={() => onChange(page - 1)}>Назад</button>
      <span className="muted small">{page} из {pages}</span>
      <button className="btn mini" disabled={page >= pages} onClick={() => onChange(page + 1)}>Дальше</button>
    </div>
  )
}
