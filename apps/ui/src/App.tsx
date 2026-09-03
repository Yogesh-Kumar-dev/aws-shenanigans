import { Navigate, Route, Routes } from 'react-router-dom'
import AppShell from './components/AppShell'
import LandingPage from './pages/LandingPage'
import DashboardPage from './pages/DashboardPage'
import NodePage from './pages/NodePage'
import PythonBudgetAlertPage from './pages/PythonBudgetAlertPage'
import PythonEc2SchedulerPage from './pages/PythonEc2SchedulerPage'

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/node" element={<NodePage />} />
        <Route path="/python/budget-alert" element={<PythonBudgetAlertPage />} />
        <Route path="/python/ec2-scheduler" element={<PythonEc2SchedulerPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}