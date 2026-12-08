import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppShell } from './components/layout/AppShell';
import { AdminPage } from './pages/AdminPage';
import { ChatPage } from './pages/ChatPage';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { SopDocumentsPage } from './pages/SopDocumentsPage';
import { TicketsPage } from './pages/TicketsPage';
import { useAuthStore } from './store/authStore';

export function App() {
  const token = useAuthStore((state) => state.token);
  const refreshProfile = useAuthStore((state) => state.refreshProfile);

  useEffect(() => {
    if (token) {
      void refreshProfile();
    }
  }, [token, refreshProfile]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route
          path="/"
          element={
            <ProtectedRoute>
              <AppShell />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/chat" replace />} />
          <Route path="chat" element={<ChatPage />} />
          <Route path="sops" element={<SopDocumentsPage />} />
          <Route path="tickets" element={<TicketsPage />} />
          <Route
            path="dashboard"
            element={
              <ProtectedRoute allowedRoles={['SHIFT_ENGINEER', 'FACTORY_MANAGER', 'ADMIN']}>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="admin"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AdminPage />
              </ProtectedRoute>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/chat" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
