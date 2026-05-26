import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import api from '../../api'
import { useAuth } from '../../AuthContext'
import Layout from '../../components/Layout'

export default function StudentDashboard() {
  const { user } = useAuth()
  const [stats, setStats] = useState({ enrolled: 0, eligible: 0, avg: 0, loading: true })

  useEffect(() => {
    const load = async () => {
      try {
        const { data: allCourses } = await api.get('/admin/courses').catch(() => ({ data: [] }))
        const summaries = await Promise.all(
          allCourses.map((c) =>
            api.get(`/attendance/my/${c.id}`).then((r) => r.data).catch(() => null)
          )
        )
        const my = summaries.filter(Boolean)
        const avg = my.length ? Math.round(my.reduce((a, s) => a + (s.percentage ?? 0), 0) / my.length) : 0
        setStats({ enrolled: my.length, eligible: my.filter((s) => s.is_eligible).length, avg, loading: false })
      } catch {
        setStats((s) => ({ ...s, loading: false }))
      }
    }
    load()
  }, [])

  return (
    <Layout eyebrow="Student" title={`Welcome, ${user?.full_name?.split(' ')[0] ?? ''}`}>
      <p className="text-sm text-ink-300 mb-8 max-w-xl">
        Your attendance is recorded on a blockchain ledger.
        Scan in within the geofence when your lecturer opens a session.
      </p>

      <div className="grid sm:grid-cols-3 gap-4 mb-8">
        <Stat label="Enrolled courses" value={stats.loading ? '—' : stats.enrolled} />
        <Stat label="Eligible to sit"  value={stats.loading ? '—' : stats.eligible}
              suffix={<span className="text-ink-400 text-base ml-1">/{stats.enrolled || 0}</span>} accent="green" />
        <Stat label="Average presence" value={stats.loading ? '—' : `${stats.avg}%`}
              accent={stats.avg >= 75 ? 'green' : stats.avg >= 50 ? 'gold' : 'red'} />
      </div>

      <div className="grid sm:grid-cols-2 gap-4 max-w-3xl">
        <Tile to="/student/scan" title="Scan QR" desc="Open camera and mark attendance." accent />
        <Tile to="/student/courses" title="My courses" desc="View per-course attendance summary." />
      </div>
    </Layout>
  )
}

function Stat({ label, value, suffix, accent }) {
  const accentClass = {
    green: 'text-emerald-300',
    gold:  'text-gold-400',
    red:   'text-red-300',
  }[accent] ?? 'text-ink-100'
  return (
    <div className="stat">
      <p className="stat-label">{label}</p>
      <p className={`stat-value ${accentClass}`}>{value}{suffix}</p>
    </div>
  )
}

function Tile({ to, title, desc, accent }) {
  return (
    <Link to={to}
      className={`group rounded-lg border p-5 transition-colors
        ${accent
          ? 'border-signal-400/30 bg-signal-400/[0.04] hover:bg-signal-400/[0.08]'
          : 'border-ink-600 bg-ink-800/60 hover:border-ink-500'}`}>
      <p className="text-base font-semibold text-ink-100 mb-1">{title}</p>
      <p className="text-sm text-ink-300">{desc}</p>
      <p className="mt-4 text-xs text-signal-300 inline-flex items-center gap-1">
        Open <span className="transition-transform group-hover:translate-x-0.5">→</span>
      </p>
    </Link>
  )
}
