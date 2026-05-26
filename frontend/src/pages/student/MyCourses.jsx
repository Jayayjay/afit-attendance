import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api'
import { useAuth } from '../../AuthContext'
import Layout from '../../components/Layout'

export default function MyCourses() {
  const { user } = useAuth()
  const [courses, setCourses] = useState([])
  const [summaries, setSummaries] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      try {
        const { data: allCourses } = await api.get('/admin/courses').catch(() => ({ data: [] }))
        setCourses(allCourses)
        const summaryMap = {}
        await Promise.allSettled(
          allCourses.map(async (c) => {
            try {
              const { data } = await api.get(`/attendance/my/${c.id}`)
              summaryMap[c.id] = data
            } catch {/* not enrolled */}
          })
        )
        setSummaries(summaryMap)
      } catch {
        setError('Failed to load courses')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [user])

  const enrolled = courses.filter((c) => summaries[c.id] !== undefined)

  return (
    <Layout eyebrow="Student" title="My courses">
      {loading && <p className="text-ink-300">Loading…</p>}
      {error   && <div className="alert-error">{error}</div>}

      {!loading && enrolled.length === 0 && (
        <div className="card text-center text-ink-300 py-12">
          You are not enrolled in any courses yet.
        </div>
      )}

      <div className="space-y-3">
        {enrolled.map((course) => {
          const s = summaries[course.id]
          const pct = s?.percentage ?? 0
          const eligible = s?.is_eligible ?? false
          const fillCls = pct >= 75 ? 'progress-fill' : pct >= 50 ? 'progress-fill progress-fill-warn' : 'progress-fill progress-fill-bad'
          return (
            <Link key={course.id} to={`/student/courses/${course.id}`}
              className="group flex items-center gap-6 rounded-lg border border-ink-600 bg-ink-800/60 p-5 hover:border-ink-500 transition-colors">
              <div className="flex-1 min-w-0">
                <p className="text-base font-semibold text-ink-100 truncate">{course.title}</p>
                <p className="text-xs text-ink-300 mt-0.5">
                  <span className="font-mono">{course.course_code}</span>
                </p>
              </div>

              <div className="hidden sm:block w-40">
                <div className="flex justify-between text-xs text-ink-300 mb-1.5">
                  <span>{s?.present ?? 0}/{s?.total ?? 0} sessions</span>
                  <span>{pct}%</span>
                </div>
                <div className="progress-track">
                  <div className={fillCls} style={{ width: `${Math.min(pct, 100)}%` }} />
                </div>
              </div>

              <span className={eligible ? 'badge-green' : 'badge-red'}>
                {eligible ? 'Eligible' : 'At risk'}
              </span>
            </Link>
          )
        })}
      </div>
    </Layout>
  )
}
