import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { errorText, useData, useList } from '../api/client'
import type { Match, TeamBrief } from '../api/types'
import { useAuth } from '../auth'
import { Empty, Load, Section, TeamName } from '../components/ui'
import { dateTime } from '../lib/format'

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { user, signIn } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const register = mode === 'register'

  if (user) return <Navigate to="/" replace />

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await signIn(mode, Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>)
      navigate('/')
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <form key={mode} className="card form" onSubmit={submit} style={{ width: 'min(420px, 100%)', justifySelf: 'center' }}>
      <h1>{register ? 'Регистрация' : 'Вход'}</h1>
      {register && (
        <label>Имя пользователя<input name="username" required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" title="Латиница, цифры и _" /></label>
      )}
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Пароль<input name="password" type="password" required minLength={register ? 8 : 1} autoComplete={register ? 'new-password' : 'current-password'} /></label>
      {error && <div className="error">{error}</div>}
      <button className="btn primary" disabled={busy}>{register ? 'Создать аккаунт' : 'Войти'}</button>
      <div className="muted small">
        {register
          ? <>Уже есть аккаунт? <Link className="link" to="/login">Войти</Link></>
          : <>Нет аккаунта? <Link className="link" to="/register">Регистрация</Link></>}
      </div>
    </form>
  )
}

type Prediction = { id: number; isCorrect: boolean | null; match: Match; predictedWinner: TeamBrief }

export function Profile() {
  const { user, ready } = useAuth()
  const me = useData<{ favorites: TeamBrief[] }>('/users/me', undefined, !!user)
  const predictions = useList<Prediction>('/users/me/predictions', { limit: 50 }, !!user)

  if (ready && !user) return <Navigate to="/login" replace />
  if (!user) return <Empty>Загрузка…</Empty>

  return (
    <>
      <div><h1>{user.username}</h1><div className="muted">{user.email}</div></div>
      <Section title="Избранные команды" more={['/teams', 'Все команды']}>
        <Load query={me}>
          {({ favorites }) => favorites.length ? (
            <div className="grid-cards">
              {favorites.map((t) => <Link className="tile" key={t.id} to={`/teams/${t.slug}`}><TeamName team={t} size={32} /></Link>)}
            </div>
          ) : <Empty>Откройте страницу команды и нажмите «Следить»</Empty>}
        </Load>
      </Section>
      <Section title="Мои прогнозы">
        <Load query={predictions}>
          {({ data }) => data.length ? (
            <div className="stack" style={{ gap: 8 }}>
              {data.map((p) => (
                <Link className="tile row between" key={p.id} to={`/matches/${p.match.id}`}>
                  <span>
                    <b>{p.match.team1?.name} — {p.match.team2?.name}</b>
                    <div className="muted small">{dateTime(p.match.scheduledAt)} · ваш выбор: {p.predictedWinner.name}</div>
                  </span>
                  {p.isCorrect === null
                    ? <span className="badge">Ожидание</span>
                    : <span className={`badge ${p.isCorrect ? 'win' : 'loss'}`}>{p.isCorrect ? '+10' : 'Мимо'}</span>}
                </Link>
              ))}
            </div>
          ) : <Empty>Прогнозов пока нет</Empty>}
        </Load>
      </Section>
    </>
  )
}
