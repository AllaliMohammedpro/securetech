import React from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';
import Footer from './Footer';

/**
 * Layout principal avec Navbar et Footer.
 * Style Sneat UI Dashboard : fond clair #f5f5f9 et texte #566a7f.
 */
export const MainLayout = () => {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      minHeight: '100vh',
      backgroundColor: '#f5f5f9',
      color: '#566a7f',
    }}>
      <Navbar />
      <main style={{ flex: 1, padding: '28px 0' }}>
        <div className="container" style={{ maxWidth: '1240px', padding: '0 20px' }}>
          <Outlet />
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default MainLayout;
