import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { GroupProvider } from './context/GroupContext';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import GroupDetails from './pages/GroupDetails';
import ImportWorkflow from './pages/ImportWorkflow';
import BalancesDashboard from './pages/BalancesDashboard';

export default function App() {
  const { token } = useAuth();

  return (
    <div className="min-h-screen">
      <Routes>
        {/* Public */}
        <Route path="/login" element={token ? <Navigate to="/dashboard" /> : <Login />} />
        <Route path="/register" element={token ? <Navigate to="/dashboard" /> : <Register />} />

        {/* Protected */}
        <Route path="/import" element={
          <ProtectedRoute>
            <ImportWorkflow />
          </ProtectedRoute>
        } />

        <Route path="/import/:sessionId" element={
          <ProtectedRoute>
            <ImportWorkflow />
          </ProtectedRoute>
        } />

        <Route path="/dashboard" element={
          <ProtectedRoute>
            <GroupProvider>
              <Dashboard />
            </GroupProvider>
          </ProtectedRoute>
        } />

        <Route path="/balances" element={
          <ProtectedRoute>
            <BalancesDashboard />
          </ProtectedRoute>
        } />

        <Route path="/groups/:groupId" element={
          <ProtectedRoute>
            <GroupProvider>
              <GroupDetails />
            </GroupProvider>
          </ProtectedRoute>
        } />

        <Route path="*" element={<Navigate to={token ? "/dashboard" : "/login"} replace />} />
      </Routes>
    </div>
  );
}
