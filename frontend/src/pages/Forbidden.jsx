import React from 'react';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

/**
 * Page 403 Forbidden (Phase 5).
 * Avertissement d'accès non autorisé par RBAC.
 */
export const Forbidden = () => {
  return (
    <div className="animate-fade-in-up" style={{ maxWidth: '580px', margin: '40px auto', padding: '0 20px' }}>
      <div className="glass-card" style={{ padding: '48px 36px', textAlign: 'center', borderColor: 'rgba(244, 63, 94, 0.4)' }}>
        <div style={{
          width: '68px',
          height: '68px',
          borderRadius: '20px',
          background: 'rgba(244, 63, 94, 0.15)',
          border: '1px solid rgba(244, 63, 94, 0.35)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 20px auto',
          color: '#fb7185',
          boxShadow: '0 0 24px rgba(244, 63, 94, 0.35)'
        }}>
          <ShieldAlert size={34} />
        </div>

        <div style={{
          fontFamily: 'var(--font-mono)',
          fontSize: '0.85rem',
          color: '#fb7185',
          fontWeight: 700,
          letterSpacing: '0.05em',
          marginBottom: '8px'
        }}>
          CODE HTTP 403 • ACCÈS RESTREINT
        </div>

        <h1 style={{ fontSize: '1.8rem', fontWeight: 800, marginBottom: '14px', letterSpacing: '-0.02em' }}>
          Privilèges Insuffisants
        </h1>

        <p style={{ color: 'var(--text-muted)', fontSize: '0.925rem', lineHeight: '1.6', marginBottom: '28px' }}>
          Conformément au modèle de contrôle d'accès <strong>Role-Based Access Control (RBAC)</strong>, votre compte ne dispose pas des privilèges requis pour accéder à cette console ou action.
        </p>

        <Link to="/" className="btn-secondary" style={{ display: 'inline-flex', padding: '11px 24px' }}>
          <ArrowLeft size={16} />
          Retourner à l'accueil
        </Link>
      </div>
    </div>
  );
};

export default Forbidden;
