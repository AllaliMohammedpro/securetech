import React from 'react';
import { Link } from 'react-router-dom';

/**
 * Pied de page officiel style Adidas — Fond noir, typographie majuscule épurée.
 */
export const Footer = () => {
  return (
    <footer style={{
      backgroundColor: '#000000',
      color: '#ffffff',
      marginTop: 'auto',
      borderTop: '1px solid #222222'
    }}>
      <div className="container" style={{
        maxWidth: '1280px',
        margin: '0 auto',
        padding: '56px 20px 40px 20px',
        boxSizing: 'border-box'
      }}>
        {/* 4 Colonnes Adidas */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '36px',
          marginBottom: '48px'
        }}>
          {/* Colonne 1 : PRODUITS */}
          <div>
            <h4 style={{ fontSize: '0.85rem', fontWeight: 900, letterSpacing: '1.5px', textTransform: 'uppercase', marginBottom: '18px', color: '#ffffff' }}>
              PRODUITS
            </h4>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.8125rem' }}>
              <li><Link to="/" style={{ color: '#c3c5c8', textDecoration: 'none' }}>Smartphones & Téléphones 5G</Link></li>
              <li><Link to="/" style={{ color: '#c3c5c8', textDecoration: 'none' }}>Ordinateurs & Portables Pro</Link></li>
              <li><Link to="/" style={{ color: '#c3c5c8', textDecoration: 'none' }}>Imprimantes Laser & Réservoirs</Link></li>
              <li><Link to="/" style={{ color: '#c3c5c8', textDecoration: 'none' }}>Casques & Audio Haute Résolution</Link></li>
              <li><Link to="/" style={{ color: '#c3c5c8', textDecoration: 'none' }}>Accessoires & Chargeurs Rapides</Link></li>
            </ul>
          </div>

          {/* Colonne 2 : ASSISTANCE */}
          <div>
            <h4 style={{ fontSize: '0.85rem', fontWeight: 900, letterSpacing: '1.5px', textTransform: 'uppercase', marginBottom: '18px', color: '#ffffff' }}>
              ASSISTANCE
            </h4>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.8125rem' }}>
              <li><span style={{ color: '#c3c5c8' }}>Livraison standard gratuite</span></li>
              <li><span style={{ color: '#c3c5c8' }}>Suivi d'expédition 24h</span></li>
              <li><span style={{ color: '#c3c5c8' }}>Retours sous 30 jours sans frais</span></li>
              <li><span style={{ color: '#c3c5c8' }}>Support client : abdoachehrour@gmail.com</span></li>
            </ul>
          </div>

          {/* Colonne 3 : SÉCURITÉ & ENGAGEMENTS */}
          <div>
            <h4 style={{ fontSize: '0.85rem', fontWeight: 900, letterSpacing: '1.5px', textTransform: 'uppercase', marginBottom: '18px', color: '#ffffff' }}>
              ENGAGEMENTS
            </h4>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.8125rem' }}>
              <li><span style={{ color: '#c3c5c8' }}>100% Matériel officiel neuf sous scellé</span></li>
              <li><span style={{ color: '#c3c5c8' }}>Garantie constructeur de 2 ans</span></li>
              <li><span style={{ color: '#c3c5c8' }}>Architecture Zero-Trust (OWASP)</span></li>
              <li><span style={{ color: '#c3c5c8' }}>Paiement certifié haute sécurité</span></li>
            </ul>
          </div>

          {/* Colonne 4 : LE CLUB */}
          <div>
            <h4 style={{ fontSize: '0.85rem', fontWeight: 900, letterSpacing: '1.5px', textTransform: 'uppercase', marginBottom: '18px', color: '#ffffff' }}>
              CLUB SECURETECH
            </h4>
            <p style={{ color: '#c3c5c8', fontSize: '0.8125rem', lineHeight: '1.5', margin: '0 0 16px 0' }}>
              Rejoignez le Club pour recevoir les alertes sur les nouveaux flagships et bénéficier de remises exclusives.
            </p>
            <Link
              to="/register"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: '#ffffff',
                color: '#000000',
                padding: '10px 18px',
                fontSize: '0.75rem',
                fontWeight: 800,
                letterSpacing: '1.5px',
                textTransform: 'uppercase',
                textDecoration: 'none'
              }}
            >
              Créer un compte
            </Link>
          </div>
        </div>

        {/* Ligne inférieure de Copyright */}
        <div style={{
          borderTop: '1px solid #222222',
          paddingTop: '24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          color: '#767677',
          fontSize: '0.75rem'
        }}>
          <div>
            &copy; 2026 SecureTech Electronics. Tous droits réservés.
          </div>
          <div style={{ display: 'flex', gap: '20px' }}>
            <span>Conditions générales de vente</span>
            <span>Données personnelles</span>
            <span>Mentions légales</span>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
