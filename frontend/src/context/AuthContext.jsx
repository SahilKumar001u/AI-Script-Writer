import { useCallback, useEffect, useMemo, useState } from 'react'
import { authApi, authToken } from '../services/api'
import { AuthContext } from './auth'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(() => Boolean(authToken.get()))
  const [authError, setAuthError] = useState('')

  const logout = useCallback(() => {
    authToken.clear()
    setUser(null)
    setAuthError('')
  }, [])

  const loadSession = useCallback(async () => {
    if (!authToken.get()) return

    try {
      setUser(await authApi.me())
    } catch (reason) {
      if (reason.status === 401) {
        logout()
      } else {
        setUser(null)
        setAuthError(reason.message || 'Could not verify your session. Please try again.')
      }
    }
  }, [logout])

  const retrySession = useCallback(async () => {
    setLoading(true)
    setAuthError('')
    try {
      await loadSession()
    } finally {
      setLoading(false)
    }
  }, [loadSession])

  useEffect(() => {
    let active = true
    const handleExpiredSession = () => logout()
    window.addEventListener('session-expired', handleExpiredSession)
    if (authToken.get()) {
      authApi.me()
        .then((profile) => { if (active) setUser(profile) })
        .catch((reason) => {
          if (!active) return
          if (reason.status === 401) {
            logout()
          } else {
            setUser(null)
            setAuthError(reason.message || 'Could not verify your session. Please try again.')
          }
        })
        .finally(() => { if (active) setLoading(false) })
    }
    return () => {
      active = false
      window.removeEventListener('session-expired', handleExpiredSession)
    }
  }, [logout])

  const login = useCallback(async (credentials) => {
    setAuthError('')
    const result = await authApi.login(credentials)
    authToken.set(result.access_token)
    try {
      const profile = await authApi.me()
      setUser(profile)
      return profile
    } catch (error) {
      if (error.status === 401) {
        logout()
      } else {
        setAuthError(error.message || 'Could not verify your session. Please try again.')
      }
      throw error
    }
  }, [logout])

  const value = useMemo(
    () => ({ user, loading, authError, login, logout, retrySession }),
    [user, loading, authError, login, logout, retrySession],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
