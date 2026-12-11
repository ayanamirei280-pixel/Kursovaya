import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { LogOut, Menu, Search, Shield, UserRound } from 'lucide-react'
import { useData } from '../api/client'
import type { TeamBrief } from '../api/types'
import { useAuth } from '../auth'

const links = [
  ['/tournaments', 'Турниры'],
  ['/matches', 'Матчи'],
  ['/teams', 'Команды'],
  ['/news', 'Новости'],
  ['/pickem', "Pick'em"],
]

type Found = {
  tournaments: { id: number; name: string; slug: string }[]
  teams: TeamBrief[]
  players: { id: number; nickname: string; realName: string | null }[]
}

function SearchDialog({ close }: { close: () => void }) {
  const [q, setQ] = useState('')
  const found = useData<Found>('/search', { q: q.trim() }, q.trim().length >= 2)
  const groups: [string, [string, string][]][] = found.data
    ? [
        ['Турниры', found.data.tournaments.map((t) => [`/tournaments/${t.slug}`, t.name])],
        ['Команды', found.data.teams.map((t) => [`/teams/${t.slug}`, t.name])],
        ['Игроки', found.data.players.map((p) => [`/players/${p.id}`, p.nickname])],
      ]
    : []

  return (
    <div className="overlay" onClick={close}>
      <div className="card dialog stack" role="dialog" aria-label="Поиск" onClick={(e) => e.stopPropagation()}>
        <input autoFocus placeholder="Турнир, команда или игрок…" value={q} onChange={(e) => setQ(e.target.value)} />
        {groups.map(([title, items]) =>
          items.length ? (
            <div key={title}>
              <div className="muted small">{title}</div>
              {items.map(([to, name]) => (
                <Link className="tile" key={to} to={to} onClick={close} style={{ marginTop: 6 }}>{name}</Link>
              ))}
            </div>
          ) : null,
        )}
        {found.data && groups.every(([, items]) => !items.length) && <div className="muted">Ничего не найдено</div>}
      </div>
    </div>
  )
}

export function Layout() {
  const { user, ready, signOut } = useAuth()
  const [search, setSearch] = useState(false)
  const [menu, setMenu] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => {
    setMenu(false)
    window.scrollTo(0, 0)
  }, [pathname])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
        e.preventDefault()
        setSearch(true)
      }
      if (e.key === 'Escape') setSearch(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <header className="header">
        <div className="container header-inner">
          <button className="btn mini burger" aria-label="Меню" onClick={() => setMenu(!menu)}><Menu size={18} /></button>
          <Link to="/" className="logo">FRAG<b>LINE</b></Link>
          <nav className={`nav${menu ? ' open' : ''}`}>
            {links.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
          </nav>
          <div className="header-actions">
            <button className="btn search-btn" aria-label="Поиск" onClick={() => setSearch(true)}>
              <Search size={16} /> <span>Поиск (Ctrl + K)</span>
            </button>
            {user?.role === 'ADMIN' && (
              <Link className="btn" to="/admin" aria-label="Админ-панель"><Shield size={16} /></Link>
            )}
            {user ? (
              <>
                <Link className="btn" to="/profile"><UserRound size={16} /> <span className="user-name">{user.username}</span></Link>
                <button className="btn" aria-label="Выйти" onClick={signOut}><LogOut size={16} /></button>
              </>
            ) : (
              ready && <Link className="btn primary" to="/login">Войти</Link>
            )}
          </div>
        </div>
      </header>
      {search && <SearchDialog close={() => setSearch(false)} />}

      <main className="container page">
        {ready && !user && !['/login', '/register'].includes(pathname) && (
          <div className="card banner row between">
            <b>Следи за любимыми командами и делай прогнозы на матчи!</b>
            <Link className="btn primary" to="/register">Регистрация</Link>
          </div>
        )}
        <Outlet />
      </main>

      <footer className="footer">
        <div className="container row between">
          <span className="logo">FRAG<b>LINE</b></span>
          <span>Учебный проект системы управления киберспортивными турнирами</span>
          <a className="link" href="http://localhost:4000/api/docs" target="_blank" rel="noreferrer">REST API</a>
        </div>
      </footer>
    </>
  )
}
