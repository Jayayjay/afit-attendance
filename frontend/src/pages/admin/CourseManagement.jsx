import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api'
import Layout from '../../components/Layout'

const EMPTY_FORM = { title: '', course_code: '', lecturer_id: '', total_sessions: 0 }

export default function CourseManagement() {
  const [courses, setCourses] = useState([])
  const [lecturers, setLecturers] = useState([])
  const [students, setStudents] = useState([])
  const [form, setForm] = useState(EMPTY_FORM)
  const [showForm, setShowForm] = useState(false)
  const [enrollTarget, setEnrollTarget] = useState(null)
  const [enrollStudentId, setEnrollStudentId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError]     = useState('')
  const [success, setSuccess] = useState('')

  const load = async () => {
    const [cRes, uRes] = await Promise.all([api.get('/admin/courses'), api.get('/admin/users')])
    setCourses(cRes.data)
    setLecturers(uRes.data.filter((u) => u.role === 'lecturer'))
    setStudents(uRes.data.filter((u) => u.role === 'student'))
  }
  useEffect(() => { load() }, [])

  const submit = async (e) => {
    e.preventDefault()
    setError(''); setSuccess('')
    setSubmitting(true)
    try {
      await api.post('/admin/courses', { ...form, total_sessions: Number(form.total_sessions) })
      setSuccess('Course created')
      setForm(EMPTY_FORM)
      setShowForm(false)
      load()
    } catch (e) {
      setError(e.response?.data?.detail ?? 'Failed to create course')
    } finally {
      setSubmitting(false)
    }
  }

  const enroll = async () => {
    if (!enrollStudentId) return
    setError('')
    try {
      await api.post(`/admin/courses/${enrollTarget.courseId}/enroll/${enrollStudentId}`)
      setSuccess('Student enrolled')
      setEnrollTarget(null)
      setEnrollStudentId('')
    } catch (e) {
      setError(e.response?.data?.detail ?? 'Enrollment failed')
    }
  }

  return (
    <Layout
      eyebrow="Admin"
      title="Courses"
      actions={
        <button className="btn-primary text-sm" onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancel' : '+ New course'}
        </button>
      }
    >
      {success && <div className="alert-success mb-4">{success}</div>}
      {error   && <div className="alert-error mb-4">{error}</div>}

      <p className="text-xs text-ink-300 mb-5">{courses.length} courses</p>

      {showForm && (
        <form onSubmit={submit} className="card mb-6 space-y-4 max-w-2xl">
          <h3 className="font-semibold text-ink-100">Create course</h3>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Title</label>
              <input className="input" value={form.title} required
                onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div>
              <label className="label">Course code</label>
              <input className="input font-mono" value={form.course_code} required
                onChange={(e) => setForm({ ...form, course_code: e.target.value })} />
            </div>
            <div>
              <label className="label">Lecturer</label>
              <select className="input" value={form.lecturer_id} required
                onChange={(e) => setForm({ ...form, lecturer_id: e.target.value })}>
                <option value="">Select…</option>
                {lecturers.map((l) => (
                  <option key={l.id} value={l.id}>{l.full_name} ({l.staff_id})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Planned sessions</label>
              <input type="number" className="input font-mono" min="0" value={form.total_sessions}
                onChange={(e) => setForm({ ...form, total_sessions: e.target.value })} />
            </div>
          </div>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Creating…' : 'Create course'}
          </button>
        </form>
      )}

      {enrollTarget && (
        <div className="fixed inset-0 bg-ink-950/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="card w-full max-w-sm">
            <h3 className="font-semibold text-ink-100 mb-2">Enroll student</h3>
            <p className="text-sm text-ink-300 mb-4">Course: {enrollTarget.courseName}</p>
            <select className="input mb-4" value={enrollStudentId}
              onChange={(e) => setEnrollStudentId(e.target.value)}>
              <option value="">Select student…</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.full_name} — {s.matric_no}</option>
              ))}
            </select>
            <div className="flex gap-3">
              <button onClick={() => setEnrollTarget(null)} className="btn-outline flex-1">Cancel</button>
              <button onClick={enroll} className="btn-primary flex-1">Enroll</button>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {courses.map((c) => (
          <div key={c.id}
            className="flex items-center gap-4 rounded-lg border border-ink-600 bg-ink-800/60 p-4 hover:border-ink-500 transition-colors">
            <div className="flex-1 min-w-0">
              <p className="text-base font-semibold text-ink-100 truncate">{c.title}</p>
              <p className="text-xs text-ink-300 mt-0.5">
                <span className="font-mono">{c.course_code}</span> · {c.total_sessions} sessions
              </p>
            </div>
            <div className="flex gap-2 shrink-0">
              <button onClick={() => setEnrollTarget({ courseId: c.id, courseName: c.title })}
                className="btn-outline text-xs">Enroll</button>
              <Link to={`/admin/eligibility/${c.id}`} className="btn-outline text-xs">Eligibility</Link>
            </div>
          </div>
        ))}
      </div>
    </Layout>
  )
}
