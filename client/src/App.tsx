import { Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/layout'
import { Empty } from './components/ui'
import { AdminLayout } from './admin/AdminLayout'
import { MatchesAdmin } from './admin/MatchesAdmin'
import { ResourceAdmin } from './admin/ResourceAdmin'
import { resources } from './admin/resources'
import { TournamentManage } from './admin/TournamentManage'
import { AuthPage, Profile } from './pages/Account'
import Home from './pages/Home'
import Matches from './pages/Matches'
import MatchPage from './pages/MatchPage'
import { NewsArticle, NewsList } from './pages/News'
import Pickem from './pages/Pickem'
import PlayerPage from './pages/PlayerPage'
import { TeamPage, Teams } from './pages/Teams'
import TournamentPage from './pages/TournamentPage'
import Tournaments from './pages/Tournaments'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="tournaments" element={<Tournaments />} />
        <Route path="tournaments/:slug" element={<TournamentPage />} />
        <Route path="matches" element={<Matches />} />
        <Route path="matches/:id" element={<MatchPage />} />
        <Route path="teams" element={<Teams />} />
        <Route path="teams/:slug" element={<TeamPage />} />
        <Route path="players/:id" element={<PlayerPage />} />
        <Route path="news" element={<NewsList />} />
        <Route path="news/:slug" element={<NewsArticle />} />
        <Route path="pickem" element={<Pickem />} />
        <Route path="login" element={<AuthPage mode="login" />} />
        <Route path="register" element={<AuthPage mode="register" />} />
        <Route path="profile" element={<Profile />} />
        <Route path="admin" element={<AdminLayout />}>
          {resources.map((r) => (
            <Route key={r.key} path={r.key} element={<ResourceAdmin key={r.key} resource={r} />} />
          ))}
          <Route index element={<Navigate to="tournaments" replace />} />
          <Route path="tournaments/:slug" element={<TournamentManage />} />
          <Route path="matches" element={<MatchesAdmin />} />
        </Route>
        <Route path="*" element={<Empty>Страница не найдена</Empty>} />
      </Route>
    </Routes>
  )
}
