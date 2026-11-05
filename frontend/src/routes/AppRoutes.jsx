import React from 'react';
import { Routes, Route } from 'react-router-dom';
import MainLayout from '../components/layout/MainLayout';
import Home from '../pages/Home';
import Dashboard from '../pages/Dashboard';
import Forbidden from '../pages/Forbidden';
import NotFound from '../pages/NotFound';
import ProtectedRoute from './ProtectedRoute';

import Login from '../features/auth/Login';
import Register from '../features/auth/Register';
import VerifyEmail from '../features/auth/VerifyEmail';
import Profile from '../features/users/Profile';
import UsersManagement from '../features/admin/UsersManagement';

export const AppRoutes = () => {
  return (
    <Routes>
      {/* Routes d'authentification — Design Plein écran Dégradé Vibrant */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/verify-email" element={<VerifyEmail />} />

      {/* Layout principal avec Navbar et Footer */}
      <Route element={<MainLayout />}>
        {/* Routes Publiques */}
        <Route path="/" element={<Home />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/forbidden" element={<Forbidden />} />

        {/* Routes Protégées (Authentification requise) */}
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          }
        />

        {/* Routes Protégées (Rôle ADMIN strict) */}
        <Route
          path="/admin/users"
          element={
            <ProtectedRoute requiredRole="ROLE_ADMIN">
              <UsersManagement />
            </ProtectedRoute>
          }
        />

        {/* Route 404 par défaut */}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
};

export default AppRoutes;
