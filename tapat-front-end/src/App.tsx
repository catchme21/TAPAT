import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import RequireAuth from './components/RequireAuth'
import RequireRole from './components/RequireRole'
import AppShell from './layout/AppShell'
import AuditTrail from './pages/AuditTrail'
import ChangePassword from './pages/ChangePassword'
import Events from './pages/Events'
import ForgotPassword from './pages/ForgotPassword'
import Onboarding from './pages/Onboarding'
import Overview from './pages/Overview'
import { Placeholder } from './pages/Placeholders'
import Projects from './pages/Projects'
import Records from './pages/Records'
import SafManagement from './pages/SafManagement'
import SchoolYears from './pages/SchoolYears'
import SecurityLog from './pages/SecurityLog'
import SignIn from './pages/SignIn'
import Users from './pages/Users'
import Voice from './pages/Voice'
import Welcome from './pages/Welcome'

// The System Administrator only manages accounts, so they start on User Management.
function Home() {
  const { user } = useAuth()
  return user?.role === 'system_admin' ? <Navigate to="/app/users" replace /> : <Overview />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Onboarding />} />
      <Route path="/welcome" element={<Welcome />} />
      <Route path="/signin/:portal" element={<SignIn />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/app" element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<Home />} />
          <Route element={<RequireRole roles={['student', 'instructor', 'officer', 'admin_dean']} />}>
            <Route path="projects" element={<Projects />} />
            <Route path="voice" element={<Voice />} />
            <Route path="events" element={<Events />} />
            <Route path="audit" element={<AuditTrail />} />
          </Route>
          <Route element={<RequireRole roles={['student', 'officer']} />}>
            <Route path="records" element={<Records />} />
            <Route path="saf" element={<SafManagement />} />
          </Route>
          <Route element={<RequireRole roles={['system_admin']} />}>
            <Route path="users" element={<Users />} />
            <Route path="security" element={<SecurityLog />} />
            <Route path="years" element={<SchoolYears />} />
          </Route>
          <Route path="password" element={<ChangePassword />} />
          <Route path="*" element={<Navigate to="/app" replace />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}





