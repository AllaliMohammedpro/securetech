import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import AppRoutes from './routes/AppRoutes';

export default function App() {
  if (typeof window === 'undefined') {
    return (
      <main>
        <h1>SecureTech</h1>
        <p>Plateforme e-commerce de produits électroniques.</p>
        <p>Application en cours de développement.</p>
      </main>
    );
  }

  return (
    <BrowserRouter>
      <AuthProvider>
        <CartProvider>
          <AppRoutes />
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
