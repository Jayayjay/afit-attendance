import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './AuthContext'
import PrivateRoute from './components/PrivateRoute'
import Login from './pages/Login'

import StudentDashboard  from './pages/student/StudentDashboard'
import MyCourses         from './pages/student/MyCourses'
import ScanQR            from './pages/student/ScanQR'
import CourseAttendance  from './pages/student/CourseAttendance'

import LecturerDashboard from './pages/lecturer/LecturerDashboard'
import OpenSession       from './pages/lecturer/OpenSession'
import LiveQR            from './pages/lecturer/LiveQR'
import SessionRoster     from './pages/lecturer/SessionRoster'

import AdminDashboard    from './pages/admin/AdminDashboard'
import UserManagement    from './pages/admin/UserManagement'
import CourseManagement  from './pages/admin/CourseManagement'
import EligibilityReport from './pages/admin/EligibilityReport'
import AuditTrail        from './pages/admin/AuditTrail'

function RoleRedirect() {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (user.role === 'student')  return <Navigate to="/student" replace />
  if (user.role === 'lecturer') return <Navigate to="/lecturer" replace />
  return <Navigate to="/admin" replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<RoleRedirect />} />

      {/* Student */}
      <Route element={<PrivateRoute roles={['student']} />}>
        <Route path="/student"                       element={<StudentDashboard />} />
        <Route path="/student/courses"               element={<MyCourses />} />
        <Route path="/student/scan"                  element={<ScanQR />} />
        <Route path="/student/courses/:courseId"     element={<CourseAttendance />} />
      </Route>

      {/* Lecturer */}
      <Route element={<PrivateRoute roles={['lecturer']} />}>
        <Route path="/lecturer"                      element={<LecturerDashboard />} />
        <Route path="/lecturer/open"                 element={<OpenSession />} />
        <Route path="/lecturer/session/:sessionId/qr"     element={<LiveQR />} />
        <Route path="/lecturer/session/:sessionId/roster" element={<SessionRoster />} />
      </Route>

      {/* Admin */}
      <Route element={<PrivateRoute roles={['admin']} />}>
        <Route path="/admin"                         element={<AdminDashboard />} />
        <Route path="/admin/users"                   element={<UserManagement />} />
        <Route path="/admin/courses"                 element={<CourseManagement />} />
        <Route path="/admin/eligibility/:courseId"   element={<EligibilityReport />} />
        <Route path="/admin/audit"                   element={<AuditTrail />} />
        <Route path="/admin/audit/:recordId"         element={<AuditTrail />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
