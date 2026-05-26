import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import api from '../../api'
import Layout from '../../components/Layout'

export default function CourseAttendance() {
  const { courseId } = useParams()
  const navigate = useNavigate()
  const [summary, setSummary] = useState(null)
  const [course, setCourse] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const load = async () => {
      try {
        const [sumRes, courseRes] = await Promise.all([
          api.get(`/attendance/my/${courseId}`),
          api.get('/admin/courses').catch(() => ({ data: [] })),
        ])
        setSummary(sumRes.data)
        setCourse(courseRes.data.find((c) => c.id === courseId))
      } catch {
        navigate('/student/courses')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [courseId, navigate])

  if (loading) return <Layout title="…"><p className="text-ink-300">Loading…</p></Layout>

  const pct      = summary?.percentage ?? 0
  const eligible = summary?.is_eligible ?? false
  const fillCls  = pct >= 75 ? 'progress-fill' : pct >= 50 ? 'progress-fill progress-fill-warn' : 'progress-fill progress-fill-bad'

  return (
    <Layout eyebrow={course?.course_code ?? ''} title={course?.title ?? 'Course attendance'}>
      <button onClick={() => navigate('/student/courses')}
        className="text-xs text-signal-300 hover:text-signal-200 mb-6 inline-flex items-center gap-1">
        ← Back to courses
      </button>

      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        <div className="stat">
          <p className="stat-label">Sessions present</p>
          <p className="stat-value text-ink-100">{summary?.present ?? 0}</p>
        </div>
        <div className="stat">
          <p className="stat-label">Total sessions</p>
          <p className="stat-value text-ink-100">{summary?.total ?? 0}</p>
        </div>
        <div className="stat">
          <p className="stat-label">Attendance</p>
          <p className="stat-value text-ink-100">{pct}%</p>
        </div>
      </div>

      <div className="card mb-6">
        <div className="flex justify-between text-xs text-ink-300 mb-2">
          <span>Attendance progress</span>
          <span>{pct}%</span>
        </div>
        <div className="progress-track h-2">
          <div className={fillCls} style={{ width: `${Math.min(pct, 100)}%` }} />
        </div>
        <p className="text-xs text-ink-400 mt-2">Minimum required: 75%</p>
      </div>

      <div className={`card ${eligible ? 'border-emerald-400/30' : 'border-red-400/30'}`}>
        <p className={`text-base font-semibold ${eligible ? 'text-emerald-300' : 'text-red-300'}`}>
          {eligible ? 'Eligible to sit exams' : 'Not yet eligible — attend more sessions'}
        </p>
      </div>
    </Layout>
  )
}
