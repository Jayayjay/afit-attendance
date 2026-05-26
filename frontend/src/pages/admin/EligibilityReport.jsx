import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import api from '../../api'
import Layout from '../../components/Layout'

export default function EligibilityReport() {
  const { courseId } = useParams()
  const navigate = useNavigate()
  const [rows, setRows] = useState([])
  const [course, setCourse] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]   = useState('')

  useEffect(() => {
    const load = async () => {
      try {
        const [repRes, cRes] = await Promise.all([
          api.get(`/admin/eligibility/${courseId}`),
          api.get('/admin/courses'),
        ])
        setRows(repRes.data)
        setCourse(cRes.data.find((c) => c.id === courseId))
      } catch (e) {
        setError(e.response?.data?.detail ?? 'Failed to load report')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [courseId])

  const downloadCSV = () => {
    window.open(`/api/admin/eligibility/${courseId}?export=true`, '_blank')
  }

  const eligible = rows.filter((r) => r.is_eligible).length
  const atRisk   = rows.length - eligible

  return (
    <Layout
      eyebrow={course?.course_code ?? ''}
      title={`Eligibility — ${course?.title ?? '…'}`}
      actions={
        !loading && <button onClick={downloadCSV} className="btn-outline text-sm">Export CSV</button>
      }
    >
      <button onClick={() => navigate('/admin/courses')}
        className="text-xs text-signal-300 hover:text-signal-200 mb-6 inline-flex items-center gap-1">
        ← Back to courses
      </button>

      {error   && <div className="alert-error mb-4">{error}</div>}
      {loading && <p className="text-ink-300">Loading…</p>}

      {!loading && (
        <>
          <div className="grid sm:grid-cols-3 gap-4 mb-6">
            <div className="stat">
              <p className="stat-label">Total students</p>
              <p className="stat-value text-ink-100">{rows.length}</p>
            </div>
            <div className="stat">
              <p className="stat-label">Eligible</p>
              <p className="stat-value text-emerald-300">{eligible}</p>
            </div>
            <div className="stat">
              <p className="stat-label">At risk</p>
              <p className="stat-value text-red-300">{atRisk}</p>
            </div>
          </div>

          <div className="rounded-lg border border-ink-600 bg-ink-800/60 overflow-hidden">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Matric</th>
                  <th>Present</th>
                  <th>Total</th>
                  <th>%</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const fillCls = r.percentage >= 75
                    ? 'progress-fill'
                    : r.percentage >= 50 ? 'progress-fill progress-fill-warn' : 'progress-fill progress-fill-bad'
                  return (
                    <tr key={r.student_id}>
                      <td className="text-ink-100">{r.full_name}</td>
                      <td className="font-mono text-ink-200 text-xs">{r.matric_no ?? '—'}</td>
                      <td className="text-ink-200">{r.present}</td>
                      <td className="text-ink-200">{r.total}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="progress-track w-20 h-1">
                            <div className={fillCls} style={{ width: `${Math.min(r.percentage, 100)}%` }} />
                          </div>
                          <span className="text-xs text-ink-200 w-9">{r.percentage}%</span>
                        </div>
                      </td>
                      <td>
                        {r.is_eligible
                          ? <span className="badge-green">Eligible</span>
                          : <span className="badge-red">At risk</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Layout>
  )
}
