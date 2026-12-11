import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, refreshSession, setSessionLostHandler, setToken } from './api/client'
import type { User } from './api/types'

type Auth = {
  user: User | null
  ready: boolean
  signIn: (path: 'login' | 'register', body: Record<string, string>) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<Auth>(null!)
export const useAuth = () => useContext(AuthContext)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)
  const queries = useQueryClient()

  useEffect(() => {
    setSessionLostHandler(() => setUser(null))
    refreshSession().then((session) => {
      setUser(session?.user ?? null)
      setReady(true)
    })
  }, [])

  const signIn: Auth['signIn'] = async (path, body) => {
    const { data } = await api.post(`/auth/${path}`, body)
    setToken(data.data.accessToken)
    setUser(data.data.user)
    await queries.resetQueries()
  }

  const signOut = async () => {
    await api.post('/auth/logout')
    setToken(null)
    setUser(null)
    await queries.resetQueries()
  }

  return <AuthContext.Provider value={{ user, ready, signIn, signOut }}>{children}</AuthContext.Provider>
}
