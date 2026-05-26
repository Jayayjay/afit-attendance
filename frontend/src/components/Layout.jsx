import { NavLink, Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../AuthContext'

const navLinks = {
  student: [
    { to: '/student',         label: 'Overview',   icon: HomeIcon, end: true },
    { to: '/student/courses', label: 'My Courses', icon: BookIcon            },
    { to: '/student/scan',    label: 'Scan QR',    icon: ScanIcon            },
  ],
  lecturer: [
    { to: '/lecturer',         label: 'Overview',     icon: HomeIcon, end: true },
    { to: '/lecturer/open',    label: 'Open Session', icon: BroadcastIcon       },
  ],
  admin: [
    { to: '/admin',         label: 'Overview', icon: HomeIcon, end: true },
    { to: '/admin/users',   label: 'Users',    icon: UsersIcon           },
    { to: '/admin/courses', label: 'Courses',  icon: BookIcon            },
    { to: '/admin/audit',   label: 'Audit',    icon: AuditIcon           },
  ],
}

export default function Layout({ children, title, eyebrow, actions }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const links = navLinks[user?.role] ?? []

  const handleLogout = () => { logout(); navigate('/login') }

  return (
    <div className="min-h-screen flex bg-ink-900">

      {/* ── Sidebar ──────────────────────────────────────── */}
      <aside className="hidden md:flex w-56 shrink-0 flex-col border-r border-ink-600/70 bg-ink-900/80">
        <Link to="/" className="px-5 pt-6 pb-5 group">
          <div className="flex items-center gap-2.5">
            <Crest className="w-7 h-7 text-signal-400" />
            <div className="leading-tight">
              <p className="font-semibold text-base text-ink-100">AFIT Attendance</p>
            </div>
          </div>
        </Link>

        <nav className="flex-1 px-3 space-y-0.5">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors
                 ${isActive
                    ? 'bg-signal-400/10 text-signal-300'
                    : 'text-ink-200 hover:text-ink-100 hover:bg-ink-800/60'}`
              }>
              <l.icon className="w-4 h-4 shrink-0" />
              <span>{l.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-3">
          <div className="rounded-md border border-ink-600 bg-ink-800/60 p-3">
            <p className="text-sm text-ink-100 truncate">{user?.full_name}</p>
            <p className="text-xs text-ink-300 mt-0.5 capitalize">
              {user?.role}{user?.matric_no || user?.staff_id ? ` · ${user.matric_no ?? user.staff_id}` : ''}
            </p>
            <button onClick={handleLogout}
              className="mt-3 w-full text-left text-xs text-ink-300 hover:text-signal-300 transition">
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main column ──────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0">

        {/* Mobile nav drawer */}
        <nav className="md:hidden flex gap-2 overflow-x-auto px-5 py-3 border-b border-ink-600/60 bg-ink-900/80 backdrop-blur sticky top-0 z-20">
          <Link to="/" className="shrink-0 flex items-center gap-2 mr-2">
            <Crest className="w-5 h-5 text-signal-400" />
            <span className="font-semibold text-sm">AFIT</span>
          </Link>
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end}
              className={({ isActive }) =>
                `shrink-0 inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs
                 ${isActive
                    ? 'bg-signal-400/10 text-signal-300'
                    : 'text-ink-200 hover:text-ink-100'}`
              }>
              <l.icon className="w-3.5 h-3.5" />
              {l.label}
            </NavLink>
          ))}
          <button onClick={handleLogout}
            className="shrink-0 ml-auto px-3 py-1.5 text-xs text-ink-300 hover:text-signal-300">
            Sign out
          </button>
        </nav>

        {/* Title row */}
        {(title || eyebrow || actions) && (
          <div className="px-5 sm:px-8 pt-8 pb-5 flex items-end justify-between gap-6 flex-wrap border-b border-ink-600/40">
            <div>
              {eyebrow && (
                <p className="text-xs text-ink-300 mb-1.5">{eyebrow}</p>
              )}
              {title && (
                <h1 className="text-2xl sm:text-3xl font-semibold text-ink-100 text-balance">
                  {title}
                </h1>
              )}
            </div>
            {actions && <div className="flex items-center gap-2">{actions}</div>}
          </div>
        )}

        <main className="flex-1 px-5 sm:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  )
}

/* ─── Inline icons ───────────────────────────────────────── */

function HomeIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" />
    </svg>
  )
}
function BookIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M4 4h11a3 3 0 0 1 3 3v13" /><path d="M4 4v16h11a3 3 0 0 1 3-3" />
      <path d="M8 8h7" /><path d="M8 12h5" />
    </svg>
  )
}
function ScanIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M4 8V5a1 1 0 0 1 1-1h3" /><path d="M16 4h3a1 1 0 0 1 1 1v3" />
      <path d="M20 16v3a1 1 0 0 1-1 1h-3" /><path d="M8 20H5a1 1 0 0 1-1-1v-3" />
      <path d="M4 12h16" />
    </svg>
  )
}
function BroadcastIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="12" cy="12" r="1.5" />
      <path d="M8 16a5.6 5.6 0 0 1 0-8" /><path d="M16 16a5.6 5.6 0 0 0 0-8" />
      <path d="M5 19a10 10 0 0 1 0-14" /><path d="M19 19a10 10 0 0 0 0-14" />
    </svg>
  )
}
function UsersIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="9" cy="9" r="3.2" />
      <path d="M3 19c0-3 2.6-5 6-5s6 2 6 5" />
      <circle cx="17" cy="10" r="2.5" />
      <path d="M15 19c0-2.5 2-4 4-4 1.2 0 2 .3 2 .3" />
    </svg>
  )
}
function AuditIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M5 4h11l3 3v13H5z" />
      <path d="M9 10h6" /><path d="M9 14h6" /><path d="M9 18h4" />
    </svg>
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
