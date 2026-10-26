import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/**
 * Page d'accueil — Épurée et minimaliste (Style Sneat).
 * Affiche uniquement le message de bienvenue « Hello, {name} 👋 » et les actions principales.
 */
export const Home = () => {
  const { isAuthenticated, user, isAdmin } = useAuth();

  // Détermination du nom d'affichage
  const displayName = isAuthenticated && user
    ? (user.firstName ? `${user.firstName}${user.lastName ? ' ' + user.lastName : ''}`.trim() : (user.email?.split('@')[0] || 'User'))
    : 'Guest';

  return (
    <div className="sneat-dashboard" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Carte Unique de Bienvenue Sneat (Sans image) */}
      <section className="sneat-card" style={{ padding: '44px 48px', position: 'relative' }}>
        <div style={{ maxWidth: '720px' }}>
          <h1 style={{
            fontSize: 'clamp(1.8rem, 3.2vw, 2.5rem)',
            fontWeight: 700,
            color: '#566a7f',
            marginBottom: '12px',
            letterSpacing: '-0.02em',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            Hello, {displayName} 👋
          </h1>

          <p style={{
            fontSize: '1rem',
            color: '#8295a9',
            lineHeight: '1.6',
            marginBottom: '28px'
          }}>
            {isAuthenticated
              ? 'Ravi de vous revoir sur SecureTech ! Votre session est active et sécurisée.'
              : 'Bienvenue sur la plateforme SecureTech ! Connectez-vous pour accéder à votre espace personnel.'}
          </p>

          <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
            {isAuthenticated ? (
              <>
                <Link
                  to="/profile"
                  className="sneat-btn-primary"
                  style={{ width: 'auto', padding: '0 26px', margin: 0, textDecoration: 'none' }}
                >
                  Voir mon profil
                  <ArrowRight size={16} />
                </Link>
                {isAdmin && (
                  <Link
                    to="/admin/users"
                    style={{
                      height: '42px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '0 20px',
                      borderRadius: '6px',
                      background: '#f5f5f9',
                      color: '#696cff',
                      fontWeight: 600,
                      fontSize: '0.875rem',
                      border: '1px solid #d9dee3',
                      textDecoration: 'none',
                      transition: 'all 0.2s'
                    }}
                  >
                    Console Administrateur
                  </Link>
                )}
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="sneat-btn-primary"
                  style={{ width: 'auto', padding: '0 28px', margin: 0, textDecoration: 'none' }}
                >
                  Se connecter
                  <ArrowRight size={16} />
                </Link>
                <Link
                  to="/register"
                  style={{
                    height: '42px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '0 22px',
                    borderRadius: '6px',
                    background: '#f5f5f9',
                    color: '#696cff',
                    fontWeight: 600,
                    fontSize: '0.875rem',
                    border: '1px solid #d9dee3',
                    textDecoration: 'none',
                    transition: 'all 0.2s'
                  }}
                >
                  Créer un compte
                </Link>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
