import { useCallback, useEffect, useState } from 'react'
import { api, hasSession, setSessionExpiredHandler } from './api/client'
import type { User } from './api/types'
import { AuthScreen } from './components/AuthScreen'
import { TaskBoard } from './components/TaskBoard'

// 'auto' следует системной теме
type ThemePref = 'light' | 'dark' | 'auto'

const nextPref: Record<ThemePref, ThemePref> = { light: 'dark', dark: 'auto', auto: 'light' }

const prefTitle: Record<ThemePref, string> = {
  light: 'Тема: светлая (нажмите — тёмная)',
  dark: 'Тема: тёмная (нажмите — как в системе)',
  auto: 'Тема: как в системе (нажмите — светлая)',
}

function applyTheme(pref: ThemePref) {
  const dark =
    pref === 'dark' ||
    (pref === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(hasSession())
  const [theme, setTheme] = useState<ThemePref>(() => {
    const saved = localStorage.getItem('theme')
    return saved === 'dark' || saved === 'light' ? saved : 'auto'
  })

  useEffect(() => {
    applyTheme(theme)
    localStorage.setItem('theme', theme)

    if (theme !== 'auto') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyTheme('auto')
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [theme])

  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null))

    if (!hasSession()) return
    api
      .me()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  const handleLogout = useCallback(() => {
    void api.logout()
    setUser(null)
  }, [])

  const themeButton = (
    <button
      className="theme-toggle"
      onClick={() => setTheme(nextPref[theme])}
      title={prefTitle[theme]}
    >
      {theme === 'light' ? <SunIcon /> : theme === 'dark' ? <MoonIcon /> : <AutoIcon />}
    </button>
  )

  if (loading) {
    return <div className="screen-center">Загрузка…</div>
  }

  if (user === null) {
    return (
      <>
        <div className="floating-theme">{themeButton}</div>
        <AuthScreen onAuth={setUser} />
      </>
    )
  }

  return (
    <div className="app">
      <header className="header">
        <h1>Task Tracker</h1>
        <div className="header-user">
          <span className="user-chip">{user.email}</span>
          <button className="btn btn-ghost" onClick={handleLogout}>
            Выйти
          </button>
          <span className="header-divider" />
          {themeButton}
        </div>
      </header>
      <TaskBoard />
    </div>
  )
}

function SunIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  )
}

function AutoIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="2.5" y="4" width="19" height="13" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </svg>
  )
}
