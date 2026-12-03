import { Navigate, Route, Routes } from 'react-router-dom'
import RequireAuth from './components/RequireAuth'
import RequireRole from './components/RequireRole'
import AppShell from './layout/AppShell'
import ChangePassword from './pages/ChangePassword'
import ForgotPassword from './pages/ForgotPassword'
import Onboarding from './pages/Onboarding'
import { Overview, Placeholder } from './pages/Placeholders'
import SignIn from './pages/SignIn'
import Users from './pages/Users'
import Welcome from './pages/Welcome'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Onboarding />} />
      <Route path="/welcome" element={<Welcome />} />
      <Route path="/signin/:portal" element={<SignIn />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/app" element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<Overview />} />
          <Route path="projects" element={<Placeholder title="Project & SAF Budget" />} />
          <Route path="records" element={<Placeholder title="Records & Penalties" />} />
          <Route path="voice" element={<Placeholder title="Voice, Concerns, & Appeals" />} />
          <Route path="events" element={<Placeholder title="Events & Official Memos" />} />
          <Route path="audit" element={<Placeholder title="System Audit Trail" />} />
          <Route element={<RequireRole roles={['system_admin', 'admin_dean']} />}>
            <Route path="users" element={<Users />} />
          </Route>
          <Route path="password" element={<ChangePassword />} />
          <Route path="*" element={<Navigate to="/app" replace />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
