import { NavLink, Navigate, Outlet } from 'react-router-dom'
import { Newspaper, Shield, Swords, Trophy, User, type LucideIcon } from 'lucide-react'
import { useList } from '../api/client'
import { useAuth } from '../auth'
import { Empty } from '../components/ui'

const sections: [string, string, LucideIcon][] = [
  ['tournaments', 'Турниры', Trophy],
  ['matches', 'Матчи', Swords],
  ['teams', 'Команды', Shield],
  ['players', 'Игроки', User],
  ['news', 'Новости', Newspaper],
]

function SectionLink({ to, label, Icon }: { to: string; label: string; Icon: LucideIcon }) {
  const total = useList(`/${to}`, { limit: 1 }).data?.meta.total
  return (
    <NavLink to={`/admin/${to}`} className={({ isActive }) => `admin-tab${isActive ? ' active' : ''}`}>
      <Icon size={22} />
      <span>{label}</span>
      <b>{total ?? '…'}</b>
    </NavLink>
  )
}

export function AdminLayout() {
  const { user, ready } = useAuth()
  if (!ready) return <Empty>Загрузка…</Empty>
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'ADMIN') return <Empty>Раздел доступен только администратору</Empty>

  return (
    <div className="stack">
      <h1>Админ-панель</h1>
      <nav className="admin-nav">
        {sections.map(([to, label, Icon]) => <SectionLink key={to} to={to} label={label} Icon={Icon} />)}
      </nav>
      <Outlet />
    </div>
  )
}
