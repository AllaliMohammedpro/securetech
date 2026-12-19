import React from 'react';
import { Compass, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

/**
 * Page 404 Not Found (Phase 5).
 */
export const NotFound = () => {
  return (
    <div className="animate-fade-in-up" style={{ maxWidth: '580px', margin: '40px auto', padding: '0 20px' }}>
      <div className="glass-card" style={{ padding: '48px 36px', textAlign: 'center' }}>
        <div style={{
          width: '68px',
          height: '68px',
          borderRadius: '20px',
          background: 'rgba(56, 189, 248, 0.15)',
          border: '1px solid rgba(56, 189, 248, 0.35)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 20px auto',
          color: 'var(--accent-cyan)',
          boxShadow: 'var(--glow-cyan)'
        }}>
          <Compass size={34} />
        </div>

        <div style={{
          fontFamily: 'var(--font-mono)',
          fontSize: '0.85rem',
          color: 'var(--accent-cyan)',
          fontWeight: 700,
          letterSpacing: '0.05em',
          marginBottom: '8px'
        }}>
          CODE HTTP 404 • RESSOURCE INTROUVABLE
        </div>

        <h1 style={{ fontSize: '1.8rem', fontWeight: 800, marginBottom: '14px', letterSpacing: '-0.02em' }}>
          Page Introuvable
        </h1>

        <p style={{ color: 'var(--text-muted)', fontSize: '0.925rem', lineHeight: '1.6', marginBottom: '28px' }}>
          L'URL demandée n'existe pas ou a été déplacée dans le cadre de la politique de sécurité.
        </p>

        <Link to="/" className="btn-secondary" style={{ display: 'inline-flex', padding: '11px 24px' }}>
          <ArrowLeft size={16} />
          Retourner à l'accueil
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
