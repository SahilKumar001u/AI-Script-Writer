import { ArrowLeft, ArrowRight, Eye, EyeOff, Feather, LockKeyhole } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { authApi } from '../services/api'
import { useAuth } from '../context/auth'

function AuthFrame({ title, description, children, alternate }) {
  return (
    <div className="auth-page page-width">
      <Link to="/" className="text-link back-link"><ArrowLeft size={15} /> Back home</Link>
      <section className="auth-card">
        <div className="auth-emblem"><Feather size={20} /></div>
        <h1>{title}</h1>
        <p className="auth-description">{description}</p>
        {children}
        <div className="auth-alternate">{alternate}</div>
      </section>
      <aside className="auth-aside"><p>Your briefs, scripts, versions and evaluations are saved to your account.</p></aside>
    </div>
  )
}

function PasswordField({ label = 'Password', minLength = 1, autoComplete, value, onChange }) {
  const [visible, setVisible] = useState(false)
  return (
    <label className="field">
      <span>{label}</span>
      <div className="password-input">
        <LockKeyhole size={16} aria-hidden="true" />
        <input
          type={visible ? 'text' : 'password'}
          name="password"
          value={value}
          onChange={onChange}
          minLength={minLength}
          autoComplete={autoComplete}
          required
        />
        <button type="button" className="password-toggle" onClick={() => setVisible((state) => !state)} aria-label={visible ? 'Hide password' : 'Show password'}>
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </label>
  )
}

export function LoginPage() {
  const { login } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const signupNotice = location.state?.signupComplete

  async function submit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(form)
      const target = location.state?.from?.pathname || '/dashboard'
      navigate(target, { replace: true })
    } catch (reason) {
      setError(reason.message || 'We could not sign you in. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthFrame
      title="Sign in"
      description="Access your saved briefs and scripts."
      alternate={<>New around here? <Link to="/signup">Create an account <ArrowRight size={14} /></Link></>}
    >
      {signupNotice && <div className="notice notice-success" role="status">Account created. You can now sign in.</div>}
      {error && <div className="notice notice-error" role="alert">{error}</div>}
      <form className="stack-form" onSubmit={submit}>
        <label className="field">
          <span>Email address</span>
          <input type="email" name="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} autoComplete="email" required />
        </label>
        <PasswordField value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} autoComplete="current-password" />
        <button className="button button-dark button-wide" type="submit" disabled={busy}>
          {busy ? <><span className="spinner spinner-light" /> Signing in…</> : <>Sign in <ArrowRight size={16} /></>}
        </button>
      </form>
      <p className="auth-security"><LockKeyhole size={13} /> Your session is stored in this browser tab.</p>
    </AuthFrame>
  )
}

export function SignupPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await authApi.signup(form)
      navigate('/login', { replace: true, state: { signupComplete: true } })
    } catch (reason) {
      setError(reason.message || 'We could not create your account. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthFrame
      title="Create an account"
      description="Save creative briefs, outlines and scripts to your account."
      alternate={<>Already have an account? <Link to="/login">Sign in <ArrowRight size={14} /></Link></>}
    >
      {error && <div className="notice notice-error" role="alert">{error}</div>}
      <form className="stack-form" onSubmit={submit}>
        <label className="field">
          <span>Your name</span>
          <input type="text" name="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} minLength={1} maxLength={100} autoComplete="name" required />
        </label>
        <label className="field">
          <span>Email address</span>
          <input type="email" name="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} autoComplete="email" required />
        </label>
        <PasswordField label="Password · at least 6 characters" minLength={6} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} autoComplete="new-password" />
        <button className="button button-dark button-wide" type="submit" disabled={busy}>
          {busy ? <><span className="spinner spinner-light" /> Creating account…</> : <>Create account <ArrowRight size={16} /></>}
        </button>
      </form>
      <p className="auth-security"><LockKeyhole size={13} /> Passwords are securely hashed before storage.</p>
    </AuthFrame>
  )
}
