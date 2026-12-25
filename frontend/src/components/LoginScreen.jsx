import { useState } from 'react'
import { logIn, signUp, startDemo } from '../api'
import { saveSession } from '../auth'

function LoginScreen({ notice, onLoggedIn }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const isSignUp = mode === 'signup'
  const canSubmit = email.trim() !== '' && password.length >= 8 && !busy

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)

    try {
      const result = isSignUp
        ? await signUp(email.trim(), password)
        : await logIn(email.trim(), password)

      const session = { token: result.token, email: result.email }
      saveSession(session)
      onLoggedIn(session)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
      setBusy(false)
    }
  }

  async function handleDemo() {
    setError('')
    setBusy(true)

    try {
      const result = await startDemo()
      const session = { token: result.token, email: result.email, demo: true }
      saveSession(session)
      onLoggedIn(session)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The demo could not start.')
      setBusy(false)
    }
  }

  function switchMode() {
    setMode(isSignUp ? 'login' : 'signup')
    setError('')
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-brand">
          <h1 className="app-title">Where’d-it-go?</h1>
          <p className="app-subtitle">A Simple Income and Expense Tracker</p>
        </div>
      </header>

      <main className="app-main">
        <form className="auth-card" onSubmit={handleSubmit}>
          <h2>{isSignUp ? 'Create an account' : 'Log in'}</h2>

          {notice ? <span className="auth-notice">{notice}</span> : null}

          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              placeholder="At least 8 characters"
              maxLength={72}
            />
          </label>

          {error ? (
            <span className="auth-message" role="alert">
              {error}
            </span>
          ) : null}

          <button type="submit" disabled={!canSubmit}>
            {busy ? 'Please wait…' : isSignUp ? 'Sign up' : 'Log in'}
          </button>

          <button type="button" className="auth-switch" onClick={switchMode}>
            {isSignUp ? 'I already have an account' : 'Create an account'}
          </button>
        </form>

        <div className="auth-card">
          <h2>Just looking around?</h2>
          <span className="auth-notice">
            Try the app with sample data. No sign up needed. Your changes are deleted after a day.
          </span>
          <button type="button" onClick={handleDemo} disabled={busy}>
            {busy ? 'Please wait…' : 'Try the demo'}
          </button>
        </div>
      </main>
    </div>
  )
}

export default LoginScreen
