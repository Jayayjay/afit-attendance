import { useEffect, useState } from 'react'
import api from '../../api'
import Layout from '../../components/Layout'

const EMPTY_FORM = { full_name: '', email: '', password: '', role: 'student', matric_no: '', staff_id: '' }

export default function UserManagement() {
  const [users, setUsers] = useState([])
  const [form, setForm] = useState(EMPTY_FORM)
  const [showForm, setShowForm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError]   = useState('')
  const [success, setSuccess] = useState('')

  const load = () => api.get('/admin/users').then(({ data }) => setUsers(data))
  useEffect(() => { load() }, [])

  const submit = async (e) => {
    e.preventDefault()
    setError(''); setSuccess('')
    setSubmitting(true)
    try {
      await api.post('/admin/users', form)
      setSuccess('User created')
      setForm(EMPTY_FORM)
      setShowForm(false)
      load()
    } catch (e) {
      setError(e.response?.data?.detail ?? 'Failed to create user')
    } finally {
      setSubmitting(false)
    }
  }

  const deactivate = async (id) => {
    if (!window.confirm('Deactivate this user?')) return
    await api.patch(`/admin/users/${id}/deactivate`)
    load()
  }

  const roleBadge = { student: 'badge-blue', lecturer: 'badge-yellow', admin: 'badge-red' }

  return (
    <Layout
      eyebrow="Admin"
      title="Users"
      actions={
        <button className="btn-primary text-sm" onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancel' : '+ New user'}
        </button>
      }
    >
      {success && <div className="alert-success mb-4">{success}</div>}
      {error   && <div className="alert-error mb-4">{error}</div>}

      <p className="text-xs text-ink-300 mb-5">
        {users.length} total · {users.filter((u) => u.is_active).length} active
      </p>

      {showForm && (
        <form onSubmit={submit} className="card mb-6 space-y-4 max-w-2xl">
          <h3 className="font-semibold text-ink-100">Create user</h3>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Full name</label>
              <input className="input" value={form.full_name} required
                onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </div>
            <div>
              <label className="label">Email</label>
              <input type="email" className="input" value={form.email} required
                onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="label">Password</label>
              <input type="password" className="input" value={form.password} required
                onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
            <div>
              <label className="label">Role</label>
              <select className="input" value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}>
                <option value="student">Student</option>
                <option value="lecturer">Lecturer</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            {form.role === 'student' ? (
              <div>
                <label className="label">Matric number</label>
                <input className="input font-mono" value={form.matric_no}
                  onChange={(e) => setForm({ ...form, matric_no: e.target.value })} />
              </div>
            ) : (
              <div>
                <label className="label">Staff ID</label>
                <input className="input font-mono" value={form.staff_id}
                  onChange={(e) => setForm({ ...form, staff_id: e.target.value })} />
              </div>
            )}
          </div>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Creating…' : 'Create user'}
          </button>
        </form>
      )}

      <div className="rounded-lg border border-ink-600 bg-ink-800/60 overflow-hidden">
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>ID</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td className="text-ink-100">{u.full_name}</td>
                <td className="text-ink-300 text-xs">{u.email}</td>
                <td><span className={roleBadge[u.role]}>{u.role}</span></td>
                <td className="font-mono text-ink-200 text-xs">{u.matric_no ?? u.staff_id ?? '—'}</td>
                <td>{u.is_active
                  ? <span className="badge-green">Active</span>
                  : <span className="badge-muted">Inactive</span>}</td>
                <td>
                  {u.is_active && (
                    <button onClick={() => deactivate(u.id)}
                      className="text-xs text-red-300 hover:text-red-200">
                      Deactivate
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Layout>
  )
}
