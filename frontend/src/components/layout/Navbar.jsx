import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { LogOut, LayoutDashboard, Menu, X, ShoppingBag, ClipboardList } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';

/**
 * En-tête de navigation officiel — Style Adidas Website.
 * - Fond blanc #ffffff pur, bordure inférieure fine #ebedee
 * - Logo noir majuscule SECURETECH
 * - Navigation majuscule percutante
 * - Panier et actions utilisateur nets et contrastés
 */
export const Navbar = () => {
  const { user, isAuthenticated, logout, isAdmin } = useAuth();
  const { cartCount } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    setMobileMenuOpen(false);
    navigate('/');
  };

  const isActive = (path) => location.pathname === path;

  return (
    <header style={{
      height: '72px',
      borderBottom: '1px solid #ebedee',
      backgroundColor: '#ffffff',
      position: 'sticky',
      top: 0,
      zIndex: 100,
      display: 'flex',
      alignItems: 'center'
    }}>
      <div className="container" style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        maxWidth: '100%',
        gap: '24px',
        margin: '0 auto',
        padding: '0 24px',
        boxSizing: 'border-box'
      }}>
        {/* Logo Adidas Style SecureTech */}
        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '12px', textDecoration: 'none' }}>
          {/* Badge 3 Rayures Minimaliste Noir */}
          <div style={{
            display: 'flex',
            alignItems: 'flex-end',
            gap: '3px',
            height: '24px'
          }}>
            <div style={{ width: '4px', height: '14px', backgroundColor: '#000000', transform: 'skewX(-20deg)' }} />
            <div style={{ width: '4px', height: '19px', backgroundColor: '#000000', transform: 'skewX(-20deg)' }} />
            <div style={{ width: '4px', height: '24px', backgroundColor: '#000000', transform: 'skewX(-20deg)' }} />
          </div>

          <span style={{
            fontSize: '1.45rem',
            fontWeight: 900,
            color: '#000000',
            letterSpacing: '-0.02em',
            textTransform: 'uppercase'
          }}>
            SECURETECH
          </span>
        </Link>

        {/* Navigation Principale Desktop (Majuscule Adidas) */}
        <nav style={{ display: 'none', alignItems: 'center', gap: '20px', whiteSpace: 'nowrap', flexShrink: 0 }} className="desktop-nav">
          <Link
            to="/"
            style={{
              fontSize: '0.85rem',
              fontWeight: 800,
              letterSpacing: '1px',
              textTransform: 'uppercase',
              color: isActive('/') ? '#000000' : '#555555',
              textDecoration: 'none',
              borderBottom: isActive('/') ? '2px solid #000000' : '2px solid transparent',
              padding: '6px 0',
              transition: 'all 0.15s ease'
            }}
          >
            TOUT LE HIGH-TECH
          </Link>
          <Link
            to="/?univers=smartphones"
            style={{ fontSize: '0.85rem', fontWeight: 800, letterSpacing: '1px', textTransform: 'uppercase', color: '#555555', textDecoration: 'none' }}
          >
            SMARTPHONES
          </Link>
          <Link
            to="/?univers=ordinateurs"
            style={{ fontSize: '0.85rem', fontWeight: 800, letterSpacing: '1px', textTransform: 'uppercase', color: '#555555', textDecoration: 'none' }}
          >
            ORDINATEURS
          </Link>
          <Link
            to="/?univers=imprimantes"
            style={{ fontSize: '0.85rem', fontWeight: 800, letterSpacing: '1px', textTransform: 'uppercase', color: '#555555', textDecoration: 'none' }}
          >
            IMPRIMANTES
          </Link>
        </nav>

        {/* Utilitaires & Espace Utilisateur (Desktop) */}
        <div style={{ display: 'none', alignItems: 'center', gap: '10px', whiteSpace: 'nowrap', flexShrink: 0 }} className="desktop-nav">
          
          {/* Bouton Panier avec Badge Numérique */}
          {!isAdmin && (
<Link
            to="/cart"
            aria-label={`Ouvrir le panier (${cartCount} articles)`}
            style={{
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '42px',
              height: '42px',
              backgroundColor: '#ffffff',
              border: '1px solid #ebedee',
              color: '#000000',
              cursor: 'pointer',
              transition: 'border-color 0.15s ease'
            }}
            title={`Panier (${cartCount} article${cartCount > 1 ? 's' : ''})`}
          >
            <ShoppingBag size={20} />
            {cartCount > 0 && (
              <span style={{
                position: 'absolute',
                top: '-6px',
                right: '-6px',
                backgroundColor: '#000000',
                color: '#ffffff',
                fontSize: '0.65rem',
                fontWeight: 800,
                minWidth: '18px',
                height: '18px',
                padding: '0 3px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 0
              }}>
                {cartCount}
              </span>
            )}
          </Link>
)}

          {isAuthenticated ? (
            <>
              <Link to="/orders" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#111', fontSize: '.72rem', fontWeight: 800, letterSpacing: '.8px', textDecoration: 'none' }}>
                <ClipboardList size={16} /> MES COMMANDES
              </Link>
              {isAdmin && (
                <Link
                  to="/admin/products"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    padding: '8px 10px',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    letterSpacing: '1px',
                    textTransform: 'uppercase',
                    textDecoration: 'none',
                    backgroundColor: '#ffffff',
                    color: '#000000',
                    border: '1px solid #000000'
                  }}
                >
                  Produits
                </Link>
              )}
              {isAdmin && (
                <Link
                  to="/admin/categories"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    padding: '8px 10px',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    letterSpacing: '1px',
                    textTransform: 'uppercase',
                    textDecoration: 'none',
                    backgroundColor: '#ffffff',
                    color: '#000000',
                    border: '1px solid #000000'
                  }}
                >
                  Catégories
                </Link>
              )}
              {isAdmin && (
                <Link
                  to="/admin/users"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 10px',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    letterSpacing: '1px',
                    textTransform: 'uppercase',
                    textDecoration: 'none',
                    backgroundColor: '#000000',
                    color: '#ffffff',
                    border: '1px solid #000000'
                  }}
                >
                  <LayoutDashboard size={14} />
                  Admin
                </Link>
              )}

              <Link
                to="/profile"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  textDecoration: 'none',
                  padding: '6px 12px',
                  border: '1px solid #ebedee',
                  color: '#000000'
                }}
              >
                <div style={{
                  width: '26px',
                  height: '26px',
                  backgroundColor: '#000000',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '0.75rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  {user?.firstName ? user.firstName.charAt(0).toUpperCase() : (user?.email?.charAt(0).toUpperCase() || 'U')}
                </div>
                <span style={{ fontSize: '0.78rem', fontWeight: 800, letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                  {user?.firstName || user?.email?.split('@')[0]}
                </span>
              </Link>

              <button
                onClick={handleLogout}
                style={{
                  padding: '8px 12px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #ebedee',
                  color: '#000000',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                title="Déconnexion"
              >
                <LogOut size={16} />
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                style={{
                  fontSize: '0.8125rem',
                  fontWeight: 800,
                  letterSpacing: '1px',
                  textTransform: 'uppercase',
                  color: '#000000',
                  textDecoration: 'none',
                  padding: '8px 14px'
                }}
              >
                Connexion
              </Link>

              <Link
                to="/register"
                style={{
                  padding: '10px 18px',
                  backgroundColor: '#000000',
                  color: '#ffffff',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  letterSpacing: '1.5px',
                  textTransform: 'uppercase',
                  textDecoration: 'none',
                  border: '1px solid #000000'
                }}
              >
                Rejoindre le Club
              </Link>
            </>
          )}
        </div>

        {/* Section Mobile : Panier + Menu Hamburger */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }} className="mobile-toggle">
          {!isAdmin && (
<Link
            to="/cart"
            aria-label={`Ouvrir le panier (${cartCount} articles)`}
            style={{
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '38px',
              height: '38px',
              border: '1px solid #ebedee',
              color: '#000000'
            }}
          >
            <ShoppingBag size={18} />
            {cartCount > 0 && (
              <span style={{
                position: 'absolute',
                top: '-4px',
                right: '-4px',
                backgroundColor: '#000000',
                color: '#ffffff',
                fontSize: '0.65rem',
                fontWeight: 800,
                width: '18px',
                height: '18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                {cartCount}
              </span>
            )}
          </Link>
)}

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'none',
              border: 'none',
              color: '#000000',
              cursor: 'pointer',
              padding: '6px',
            }}
            aria-label="Menu"
          >
            {mobileMenuOpen ? <X size={26} /> : <Menu size={26} />}
          </button>
        </div>
      </div>

      {/* Menu Tiroir Mobile */}
      {mobileMenuOpen && (
        <div style={{
          position: 'fixed',
          top: '72px',
          left: 0,
          right: 0,
          backgroundColor: '#ffffff',
          borderBottom: '2px solid #000000',
          boxShadow: '0 10px 30px rgba(0, 0, 0, 0.15)',
          padding: '24px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
          zIndex: 99
        }}>
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            style={{
              fontSize: '0.95rem',
              fontWeight: 800,
              letterSpacing: '1px',
              textTransform: 'uppercase',
              color: '#000000',
              textDecoration: 'none'
            }}
          >
            Accueil &bull; Tout le High-Tech
          </Link>

          {isAuthenticated ? (
            <>
              {!isAdmin && (
<Link
                to="/cart"
                onClick={() => setMobileMenuOpen(false)}
                style={{ fontSize: '.95rem', fontWeight: 800, letterSpacing: '1px', textTransform: 'uppercase', color: '#000', textDecoration: 'none' }}
              >
                Mon panier ({cartCount})
              </Link>
)}
              <Link
                to="/orders"
                onClick={() => setMobileMenuOpen(false)}
                style={{ fontSize: '.95rem', fontWeight: 800, letterSpacing: '1px', textTransform: 'uppercase', color: '#000', textDecoration: 'none' }}
              >
                Mes commandes
              </Link>
              {isAdmin && (
                <Link
                  to="/admin/products"
                  onClick={() => setMobileMenuOpen(false)}
                  style={{
                    fontSize: '0.95rem',
                    fontWeight: 800,
                    letterSpacing: '1px',
                    textTransform: 'uppercase',
                    color: '#000000',
                    textDecoration: 'none'
                  }}
                >
                  Gestion des produits
                </Link>
              )}
              {isAdmin && (
                <Link
                  to="/admin/categories"
                  onClick={() => setMobileMenuOpen(false)}
                  style={{
                    fontSize: '0.95rem',
                    fontWeight: 800,
                    letterSpacing: '1px',
                    textTransform: 'uppercase',
                    color: '#000000',
                    textDecoration: 'none'
                  }}
                >
                  Gestion des catégories
                </Link>
              )}
              {isAdmin && (
                <Link
                  to="/admin/users"
                  onClick={() => setMobileMenuOpen(false)}
                  style={{
                    fontSize: '0.95rem',
                    fontWeight: 800,
                    letterSpacing: '1px',
                    textTransform: 'uppercase',
                    color: '#000000',
                    textDecoration: 'none'
                  }}
                >
                  Console Administrateur
                </Link>
              )}
              <Link
                to="/profile"
                onClick={() => setMobileMenuOpen(false)}
                style={{
                  fontSize: '0.95rem',
                  fontWeight: 800,
                  letterSpacing: '1px',
                  textTransform: 'uppercase',
                  color: '#000000',
                  textDecoration: 'none'
                }}
              >
                Mon Profil ({user?.email})
              </Link>
              <button
                onClick={handleLogout}
                style={{
                  padding: '12px',
                  backgroundColor: '#000000',
                  color: '#ffffff',
                  fontWeight: 800,
                  letterSpacing: '1.5px',
                  textTransform: 'uppercase',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px'
                }}
              >
                <LogOut size={16} />
                Déconnexion
              </button>
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                style={{
                  padding: '12px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #000000',
                  color: '#000000',
                  fontWeight: 800,
                  letterSpacing: '1.5px',
                  textTransform: 'uppercase',
                  textAlign: 'center',
                  textDecoration: 'none'
                }}
              >
                Connexion
              </Link>
              <Link
                to="/register"
                onClick={() => setMobileMenuOpen(false)}
                style={{
                  padding: '12px',
                  backgroundColor: '#000000',
                  color: '#ffffff',
                  fontWeight: 800,
                  letterSpacing: '1.5px',
                  textTransform: 'uppercase',
                  textAlign: 'center',
                  textDecoration: 'none'
                }}
              >
                Rejoindre le Club
              </Link>
            </div>
          )}
        </div>
      )}

      <style>{`
        @media (min-width: 768px) {
          .desktop-nav {
            display: flex !important;
          }
          .mobile-toggle {
            display: none !important;
          }
        }
      `}</style>
    </header>
  );
};

export default Navbar;
