import React from 'react';

/**
 * Pied de page épuré style Sneat UI Dashboard.
 */
export const Footer = () => {
  return (
    <footer style={{
      borderTop: '1px solid #d9dee3',
      background: '#ffffff',
      padding: '20px 0',
      marginTop: 'auto',
      textAlign: 'center',
      color: '#a1acb8',
      fontSize: '0.85rem'
    }}>
      <div className="container" style={{ maxWidth: '1240px', padding: '0 20px' }}>
        © 2026 SecureTech. All rights reserved.
      </div>
    </footer>
  );
};

export default Footer;
