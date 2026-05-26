import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../AuthContext'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handle = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(form.email, form.password)
      navigate('/')
    } catch (err) {
      setError(err.response?.data?.detail ?? 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-ink-900 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-3 mb-8">
          <Crest className="w-9 h-9 text-signal-400" />
          <div className="leading-tight">
            <p className="font-semibold text-xl text-ink-100">AFIT Attendance</p>
            <p className="text-xs text-ink-300">Blockchain-verified attendance</p>
          </div>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold text-ink-100 mb-1">Sign in</h2>
          <p className="text-sm text-ink-300 mb-6">Enter your credentials to continue.</p>

          {error && <div className="alert-error mb-5">{error}</div>}

          <form onSubmit={handle} className="space-y-4">
            <div>
              <label className="label">Email</label>
              <input
                type="email"
                className="input"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
                autoFocus
              />
            </div>
            <div>
              <label className="label">Password</label>
              <input
                type="password"
                className="input"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />
            </div>
            <button type="submit" className="btn-primary w-full" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}

function Crest({ className = '', ...rest }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} {...rest}>
      <path d="M16 2 L28 7 V16 C28 23 22 28 16 30 C10 28 4 23 4 16 V7 Z"
        stroke="currentColor" strokeWidth="1.4" />
      <path d="M11 14 L16 17 L21 14" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
      <circle cx="16" cy="13" r="1" fill="currentColor" />
    </svg>
  )
}
