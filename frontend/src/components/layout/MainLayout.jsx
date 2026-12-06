import React from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';
import Footer from './Footer';
import AssistantWidget from '../../features/assistant/AssistantWidget';

/**
 * Layout principal Adidas — Fond blanc épuré #ffffff et typographie percutante.
 * Intègre le bandeau ticker promo officiel Adidas au sommet de la page.
 */
export const MainLayout = () => {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      minHeight: '100vh',
      backgroundColor: '#ffffff',
      color: '#000000',
    }}>
      {/* 1. Bandeau Ticker Promo Officiel Adidas (Top Announcement Bar) */}
      <div className="adidas-ticker-bar">
        <span>LIVRAISON GRATUITE SUR TOUTES LES COMMANDES</span>
        <span style={{ opacity: 0.45 }}>|</span>
        <span>GARANTIE CONSTRUCTEUR 2 ANS</span>
        <span style={{ opacity: 0.45 }}>|</span>
        <span>RETOURS SOUS 30 JOURS</span>
      </div>

      {/* 2. Barre de Navigation Officielle Adidas */}
      <Navbar />

      {/* 3. Contenu Principal de la Page */}
      <main style={{ flex: 1, padding: 0 }}>
        <Outlet />
      </main>

      {/* 4. Pied de Page Officiel Adidas */}
      <Footer />

      {/* 5. Conseiller IA flottant (présent sur toutes les pages hors administration) */}
      <AssistantWidget />
    </div>
  );
};

export default MainLayout;
