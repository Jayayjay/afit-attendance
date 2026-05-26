import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import api from '../../api'
import { useAuth } from '../../AuthContext'
import Layout from '../../components/Layout'

export default function LecturerDashboard() {
  const { user } = useAuth()
  const [stats, setStats] = useState({ courses: 0, total: 0, loading: true })

  useEffect(() => {
    api.get('/admin/courses')
      .then(({ data }) => {
        const mine = data.filter((c) => c.lecturer_id === user.id)
        setStats({
          courses: mine.length,
          total:   mine.reduce((a, c) => a + (c.total_sessions ?? 0), 0),
          loading: false,
        })
      })
      .catch(() => setStats((s) => ({ ...s, loading: false })))
  }, [user.id])

  return (
    <Layout eyebrow="Lecturer" title={`Welcome, ${user?.full_name?.split(' ')[0] ?? ''}`}>
      <p className="text-sm text-ink-300 mb-8 max-w-xl">
        Open a session to broadcast a rotating QR keyed to your room's geofence.
      </p>

      <div className="grid sm:grid-cols-3 gap-4 mb-8">
        <Stat label="Courses taught"    value={stats.loading ? '—' : stats.courses} />
        <Stat label="Planned sessions"  value={stats.loading ? '—' : stats.total} />
        <Stat label="QR rotation"       value="30s" />
      </div>

      <div className="grid sm:grid-cols-2 gap-4 max-w-3xl">
        <Tile to="/lecturer/open" title="Open new session" desc="Pin a geofence and start broadcasting QR." accent />
        <Tile title="Session archive" desc="Browse past rosters and ledger receipts." disabled />
      </div>
    </Layout>
  )
}

function Stat({ label, value }) {
  return (
    <div className="stat">
      <p className="stat-label">{label}</p>
      <p className="stat-value text-ink-100">{value}</p>
    </div>
  )
}

function Tile({ to, title, desc, accent, disabled }) {
  const inner = (
    <>
      <p className={`text-base font-semibold mb-1 ${disabled ? 'text-ink-400' : 'text-ink-100'}`}>{title}</p>
      <p className={`text-sm ${disabled ? 'text-ink-400' : 'text-ink-300'}`}>{desc}</p>
      {!disabled && (
        <p className="mt-4 text-xs text-signal-300 inline-flex items-center gap-1">
          Begin <span className="transition-transform group-hover:translate-x-0.5">→</span>
        </p>
      )}
      {disabled && <p className="mt-4 text-xs text-ink-400">Coming soon</p>}
    </>
  )
  const base = `group rounded-lg border p-5 transition-colors ${
    accent
      ? 'border-signal-400/30 bg-signal-400/[0.04] hover:bg-signal-400/[0.08]'
      : disabled
        ? 'border-dashed border-ink-600 bg-ink-900/40 cursor-not-allowed'
        : 'border-ink-600 bg-ink-800/60 hover:border-ink-500'
  }`
  return disabled
    ? <div className={base}>{inner}</div>
    : <Link to={to} className={base}>{inner}</Link>
}
