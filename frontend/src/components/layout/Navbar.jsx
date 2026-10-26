import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ShieldCheck, User, LogOut, Lock, LayoutDashboard, Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

/**
 * En-tête de navigation — Style Sneat UI Dashboard.
 * - Fond blanc #ffffff avec ombre douce et bordure fine #d9dee3
 * - Logo violet Sneat
 * - Navigation avec indicateurs de statut
 */
export const Navbar = () => {
  const { user, isAuthenticated, logout, isAdmin } = useAuth();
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
      height: '68px',
      borderBottom: '1px solid #d9dee3',
      background: '#ffffff',
      boxShadow: '0 2px 6px 0 rgba(67, 89, 113, 0.06)',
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
        maxWidth: '1240px',
        padding: '0 20px'
      }}>
        {/* Logo Sneat */}
        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '10px', textDecoration: 'none' }}>
          <div style={{
            width: '34px',
            height: '34px',
            borderRadius: '8px',
            background: '#696cff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 2px 6px rgba(105, 108, 255, 0.4)',
            transition: 'transform 0.2s ease',
          }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M12 2L3 7V12C3 17.5 6.8 22.1 12 23.5C17.2 22.1 21 17.5 21 12V7L12 2Z"
                fill="#ffffff"
                fillOpacity="0.25"
              />
              <path
                d="M12 4.5L5 8.5V12C5 16.5 8 20.3 12 21.5C16 20.3 19 16.5 19 12V8.5L12 4.5Z"
                stroke="#ffffff"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div>
            <span style={{ fontSize: '1.35rem', fontWeight: 700, color: '#566a7f', letterSpacing: '-0.02em' }}>
              securetech
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav style={{ display: 'none', alignItems: 'center', gap: '22px' }} className="desktop-nav">
          <Link
            to="/"
            style={{
              fontSize: '0.9rem',
              fontWeight: 600,
              color: isActive('/') ? '#696cff' : '#566a7f',
              textDecoration: 'none',
              transition: 'color 0.2s'
            }}
          >
            Accueil
          </Link>
          <div className="sneat-badge sneat-badge-success" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#71dd37', display: 'inline-block' }} />
            Zero-Trust Active
          </div>
        </nav>

        {/* User Auth Section (Desktop) */}
        <div style={{ display: 'none', alignItems: 'center', gap: '12px' }} className="desktop-nav">
          {isAuthenticated ? (
            <>
              {isAdmin && (
                <Link
                  to="/admin/users"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 14px',
                    borderRadius: '6px',
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    textDecoration: 'none',
                    background: isActive('/admin/users') ? 'rgba(105, 108, 255, 0.16)' : '#f5f5f9',
                    color: '#696cff',
                    border: '1px solid #d9dee3'
                  }}
                >
                  <LayoutDashboard size={15} />
                  Admin Console
                </Link>
              )}
              <Link
                to="/profile"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  textDecoration: 'none',
                  padding: '4px 10px',
                  borderRadius: '6px',
                  background: isActive('/profile') ? 'rgba(105, 108, 255, 0.08)' : 'transparent',
                  transition: 'background 0.2s'
                }}
              >
                <div style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '50%',
                  background: 'rgba(105, 108, 255, 0.12)',
                  color: '#696cff',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  {user?.firstName ? user.firstName.charAt(0).toUpperCase() : (user?.email?.charAt(0).toUpperCase() || 'U')}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#566a7f' }}>
                    {user?.firstName || user?.email?.split('@')[0]}
                  </span>
                  <span style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    color: isAdmin ? '#ff3e1d' : '#71dd37'
                  }}>
                    {isAdmin ? 'ADMIN' : 'CLIENT'}
                  </span>
                </div>
              </Link>
              <button
                onClick={handleLogout}
                style={{
                  padding: '8px 12px',
                  borderRadius: '6px',
                  background: '#f5f5f9',
                  border: '1px solid #d9dee3',
                  color: '#ff3e1d',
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
                  padding: '7px 16px',
                  borderRadius: '6px',
                  background: '#f5f5f9',
                  border: '1px solid #d9dee3',
                  color: '#566a7f',
                  fontWeight: 600,
                  fontSize: '0.8125rem',
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <Lock size={14} />
                Sign In
              </Link>
              <Link
                to="/register"
                style={{
                  padding: '7px 18px',
                  borderRadius: '6px',
                  background: '#696cff',
                  color: '#ffffff',
                  fontWeight: 600,
                  fontSize: '0.8125rem',
                  textDecoration: 'none',
                  boxShadow: '0 2px 4px rgba(105, 108, 255, 0.4)'
                }}
              >
                Sign Up
              </Link>
            </>
          )}
        </div>

        {/* Mobile Hamburger Button */}
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'transparent',
            border: 'none',
            color: '#566a7f',
            cursor: 'pointer',
            padding: '8px',
          }}
          className="mobile-toggle"
          aria-label="Menu"
        >
          {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div style={{
          position: 'fixed',
          top: '68px',
          left: 0,
          right: 0,
          background: '#ffffff',
          borderBottom: '1px solid #d9dee3',
          boxShadow: '0 8px 16px rgba(0, 0, 0, 0.08)',
          padding: '24px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          zIndex: 99
        }}>
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            style={{
              padding: '8px 12px',
              fontSize: '0.95rem',
              fontWeight: 600,
              color: isActive('/') ? '#696cff' : '#566a7f',
              textDecoration: 'none'
            }}
          >
            Accueil
          </Link>

          {isAuthenticated ? (
            <>
              {isAdmin && (
                <Link
                  to="/admin/users"
                  onClick={() => setMobileMenuOpen(false)}
                  style={{
                    padding: '8px 12px',
                    fontSize: '0.95rem',
                    fontWeight: 600,
                    color: isActive('/admin/users') ? '#696cff' : '#566a7f',
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px'
                  }}
                >
                  <LayoutDashboard size={16} />
                  Admin Console
                </Link>
              )}
              <Link
                to="/profile"
                onClick={() => setMobileMenuOpen(false)}
                style={{
                  padding: '8px 12px',
                  fontSize: '0.95rem',
                  fontWeight: 600,
                  color: isActive('/profile') ? '#696cff' : '#566a7f',
                  textDecoration: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px'
                }}
              >
                <User size={16} />
                Mon Profil ({user?.email})
              </Link>
              <button
                onClick={handleLogout}
                style={{
                  padding: '10px',
                  borderRadius: '6px',
                  background: 'rgba(255, 62, 29, 0.1)',
                  color: '#ff3e1d',
                  fontWeight: 600,
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  marginTop: '6px'
                }}
              >
                <LogOut size={16} />
                Déconnexion
              </button>
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '6px' }}>
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                style={{
                  padding: '10px',
                  borderRadius: '6px',
                  background: '#f5f5f9',
                  border: '1px solid #d9dee3',
                  color: '#566a7f',
                  fontWeight: 600,
                  textAlign: 'center',
                  textDecoration: 'none'
                }}
              >
                Sign In
              </Link>
              <Link
                to="/register"
                onClick={() => setMobileMenuOpen(false)}
                style={{
                  padding: '10px',
                  borderRadius: '6px',
                  background: '#696cff',
                  color: '#ffffff',
                  fontWeight: 600,
                  textAlign: 'center',
                  textDecoration: 'none',
                  boxShadow: '0 2px 4px rgba(105, 108, 255, 0.4)'
                }}
              >
                Sign Up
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
