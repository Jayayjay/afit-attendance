import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../../api'
import { useAuth } from '../../AuthContext'
import Layout from '../../components/Layout'

export default function OpenSession() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [courses, setCourses] = useState([])
  const [form, setForm] = useState({ course_id: '', geofence_lat: '', geofence_lng: '', geofence_radius: '100' })
  const [gpsLoading, setGpsLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/admin/courses')
      .then(({ data }) => {
        const mine = data.filter((c) => c.lecturer_id === user.id)
        setCourses(mine)
        if (mine.length) setForm((f) => ({ ...f, course_id: mine[0].id }))
      })
      .catch(() => setError('Could not load your courses'))
  }, [user.id])

  const useCurrentLocation = () => {
    setGpsLoading(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((f) => ({
          ...f,
          geofence_lat: pos.coords.latitude.toFixed(6),
          geofence_lng: pos.coords.longitude.toFixed(6),
        }))
        setGpsLoading(false)
      },
      () => { setError('Location access denied'); setGpsLoading(false) },
      { timeout: 8000 }
    )
  }

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.geofence_lat || !form.geofence_lng) {
      setError('Set the geofence center first')
      return
    }
    setSubmitting(true)
    try {
      const { data } = await api.post('/sessions/open', {
        course_id:       form.course_id,
        geofence_lat:    parseFloat(form.geofence_lat),
        geofence_lng:    parseFloat(form.geofence_lng),
        geofence_radius: parseFloat(form.geofence_radius),
      })
      navigate(`/lecturer/session/${data.id}/qr`)
    } catch (e) {
      setError(e.response?.data?.detail ?? 'Failed to open session')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Layout eyebrow="Lecturer" title="Open attendance session">
      <div className="max-w-md">
        {error && <div className="alert-error mb-4">{error}</div>}

        <form onSubmit={submit} className="card space-y-5">
          <div>
            <label className="label">Course</label>
            {courses.length === 0
              ? <p className="text-sm text-ink-400">No courses assigned to you</p>
              : (
                <select
                  className="input"
                  value={form.course_id}
                  onChange={(e) => setForm({ ...form, course_id: e.target.value })}
                  required
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>{c.course_code} — {c.title}</option>
                  ))}
                </select>
              )
            }
          </div>

          <div className="space-y-3">
            <label className="label">Geofence center</label>
            <button type="button" onClick={useCurrentLocation} disabled={gpsLoading}
              className="btn-outline w-full text-sm">
              {gpsLoading ? 'Getting location…' : 'Use my current location'}
            </button>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Latitude</label>
                <input className="input font-mono" placeholder="9.0579"
                  value={form.geofence_lat}
                  onChange={(e) => setForm({ ...form, geofence_lat: e.target.value })} />
              </div>
              <div>
                <label className="label">Longitude</label>
                <input className="input font-mono" placeholder="7.4951"
                  value={form.geofence_lng}
                  onChange={(e) => setForm({ ...form, geofence_lng: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="label">Radius (metres)</label>
              <input type="number" className="input font-mono" min="10" max="500"
                value={form.geofence_radius}
                onChange={(e) => setForm({ ...form, geofence_radius: e.target.value })} />
            </div>
          </div>

          <button type="submit" className="btn-primary w-full"
            disabled={submitting || courses.length === 0}>
            {submitting ? 'Opening…' : 'Open session & show QR'}
          </button>
        </form>
      </div>
    </Layout>
  )
}
