import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import api from '../../api'
import { useAuth } from '../../AuthContext'
import Layout from '../../components/Layout'

export default function AdminDashboard() {
  const { user } = useAuth()
  const [stats, setStats] = useState({ users: 0, students: 0, lecturers: 0, courses: 0, loading: true })

  useEffect(() => {
    Promise.all([api.get('/admin/users'), api.get('/admin/courses')])
      .then(([uRes, cRes]) => {
        setStats({
          users:     uRes.data.length,
          students:  uRes.data.filter((u) => u.role === 'student').length,
          lecturers: uRes.data.filter((u) => u.role === 'lecturer').length,
          courses:   cRes.data.length,
          loading:   false,
        })
      })
      .catch(() => setStats((s) => ({ ...s, loading: false })))
  }, [])

  const tiles = [
    { to: '/admin/users',   title: 'Users',       desc: 'Create and manage students, lecturers, and admins.' },
    { to: '/admin/courses', title: 'Courses',     desc: 'Create courses and enroll students.', accent: true },
    { to: '/admin/audit',   title: 'Audit trail', desc: 'Inspect ledger history per record ID.' },
  ]

  return (
    <Layout eyebrow="Admin" title={`Welcome, ${user?.full_name?.split(' ')[0] ?? ''}`}>
      <p className="text-sm text-ink-300 mb-8 max-w-xl">
        Overview of users, courses, and the attendance ledger.
      </p>

      <div className="grid sm:grid-cols-4 gap-4 mb-8">
        <Stat label="Users"     value={stats.loading ? '—' : stats.users} />
        <Stat label="Students"  value={stats.loading ? '—' : stats.students} />
        <Stat label="Lecturers" value={stats.loading ? '—' : stats.lecturers} />
        <Stat label="Courses"   value={stats.loading ? '—' : stats.courses} />
      </div>

      <div className="grid sm:grid-cols-3 gap-4 max-w-5xl">
        {tiles.map((t) => <Tile key={t.to} {...t} />)}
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
