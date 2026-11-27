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
import CartPage from '../features/cart/CartPage';
import CheckoutPage from '../features/orders/CheckoutPage';
import OrdersPage from '../features/orders/OrdersPage';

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
        <Route path="/cart" element={<CartPage />} />

        {/* Routes Protégées (Authentification requise) */}
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          }
        />
        <Route path="/checkout" element={<ProtectedRoute><CheckoutPage /></ProtectedRoute>} />
        <Route path="/orders" element={<ProtectedRoute><OrdersPage /></ProtectedRoute>} />
        <Route path="/orders/:id" element={<ProtectedRoute><OrdersPage /></ProtectedRoute>} />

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
