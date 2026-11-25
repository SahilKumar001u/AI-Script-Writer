import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './context/auth'
import { AuthProvider } from './context/AuthContext'
import { AppLayout, PageLoading, ProtectedRoute } from './components/Layout'
import { AboutPage, DemoPage, LandingPage } from './pages/PublicPages'
import { LoginPage, SignupPage } from './pages/AuthPages'
import { DashboardPage } from './pages/Dashboard'
import { BriefFormPage, BriefListPage } from './pages/BriefPages'
import { WorkflowPage } from './pages/Workflow'

function AuthRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <PageLoading />
  return user ? <Navigate to="/dashboard" replace /> : children
}

function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<LandingPage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="demo" element={<DemoPage />} />
        <Route path="login" element={<AuthRoute><LoginPage /></AuthRoute>} />
        <Route path="signup" element={<AuthRoute><SignupPage /></AuthRoute>} />
        <Route element={<ProtectedRoute />}>
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="briefs" element={<BriefListPage />} />
          <Route path="briefs/new" element={<BriefFormPage />} />
          <Route path="briefs/:briefId/edit" element={<BriefFormPage />} />
          <Route path="briefs/:briefId" element={<WorkflowPage />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
