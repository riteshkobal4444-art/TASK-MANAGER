/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FullScreenLoading } from './components/LoadingSkeleton';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AddEditTaskPage } from './pages/AddEditTaskPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AllTasksPage } from './pages/AllTasksPage';
import { CalendarPage } from './pages/CalendarPage';
import { InviteAcceptPage } from './pages/InviteAcceptPage';
import { LoginPage } from './pages/LoginPage';
import { MyTasksPage } from './pages/MyTasksPage';
import { SettingsPage } from './pages/SettingsPage';
import { TaskDetailsPage } from './pages/TaskDetailsPage';
import { VolunteersPage } from './pages/VolunteersPage';

function HomeRedirect() {
  const { authReady, profile, isAdmin } = useAuth();
  if (!authReady) return <FullScreenLoading />;
  if (!profile || !profile.active) return <Navigate to="/login" replace />;
  return <Navigate to={isAdmin ? '/dashboard' : '/my-tasks'} replace />;
}

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { authReady, profile, accessDeniedReason, isAdmin } = useAuth();
  if (!authReady) return <FullScreenLoading />;
  if (profile && profile.active && !accessDeniedReason) {
    return <Navigate to={isAdmin ? '/dashboard' : '/my-tasks'} replace />;
  }
  return <>{children}</>;
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { authReady, profile, accessDeniedReason } = useAuth();
  if (!authReady) return <FullScreenLoading />;
  if (!profile || !profile.active || accessDeniedReason) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { authReady, profile, accessDeniedReason, isAdmin } = useAuth();
  if (!authReady) return <FullScreenLoading />;
  if (!profile || !profile.active || accessDeniedReason) {
    return <Navigate to="/login" replace />;
  }
  if (!isAdmin) {
    return <Navigate to="/my-tasks" replace />;
  }
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />

      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        }
      />

      <Route path="/invite" element={<InviteAcceptPage />} />

      <Route
        path="/dashboard"
        element={
          <RequireAdmin>
            <AdminDashboardPage />
          </RequireAdmin>
        }
      />

      <Route
        path="/tasks"
        element={
          <RequireAdmin>
            <AllTasksPage />
          </RequireAdmin>
        }
      />

      <Route
        path="/tasks/new"
        element={
          <RequireAdmin>
            <AddEditTaskPage />
          </RequireAdmin>
        }
      />

      <Route
        path="/tasks/:taskId"
        element={
          <RequireAuth>
            <TaskDetailsPage />
          </RequireAuth>
        }
      />

      <Route
        path="/tasks/:taskId/edit"
        element={
          <RequireAdmin>
            <AddEditTaskPage />
          </RequireAdmin>
        }
      />

      <Route
        path="/my-tasks"
        element={
          <RequireAuth>
            <MyTasksPage />
          </RequireAuth>
        }
      />

      <Route
        path="/calendar"
        element={
          <RequireAuth>
            <CalendarPage />
          </RequireAuth>
        }
      />

      <Route
        path="/volunteers"
        element={
          <RequireAdmin>
            <VolunteersPage />
          </RequireAdmin>
        }
      />

      <Route
        path="/settings"
        element={
          <RequireAuth>
            <SettingsPage />
          </RequireAuth>
        }
      />

      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
