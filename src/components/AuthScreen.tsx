import { useState, type FormEvent } from 'react'
import { api } from '../api/client'
import { ApiError, type User } from '../api/types'

interface Props {
  onAuth: (user: User) => void
}

export function AuthScreen({ onAuth }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordRepeat, setPasswordRepeat] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (mode === 'register' && password !== passwordRepeat) {
      setError('Пароли не совпадают')
      return
    }
    setBusy(true)
    setError('')
    try {
      const user =
        mode === 'login' ? await api.login(email, password) : await api.register(email, password)
      onAuth(user)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Что-то пошло не так, попробуйте ещё раз')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="screen-center">
      <form className="auth-card" onSubmit={submit}>
        <h1>Task Tracker</h1>

        <div className="auth-tabs">
          <button
            type="button"
            className={mode === 'login' ? 'active' : ''}
            onClick={() => setMode('login')}
          >
            Вход
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'active' : ''}
            onClick={() => setMode('register')}
          >
            Регистрация
          </button>
        </div>

        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoFocus
        />
        <input
          type="password"
          placeholder="Пароль (мин. 8 символов)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={8}
          required
        />

        {mode === 'register' && (
          <input
            type="password"
            placeholder="Повторите пароль"
            value={passwordRepeat}
            onChange={(e) => setPasswordRepeat(e.target.value)}
            minLength={8}
            required
          />
        )}

        {error !== '' && <div className="error">{error}</div>}

        <button className="btn btn-primary" disabled={busy}>
          {mode === 'login' ? 'Войти' : 'Создать аккаунт'}
        </button>
      </form>
    </div>
  )
}
