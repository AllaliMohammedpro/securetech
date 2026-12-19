import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle, CheckCircle, ArrowRight } from 'lucide-react';
import api from '../../services/api';
import './auth.css';

/**
 * Choix d'un nouveau mot de passe avec le jeton reçu par email (usage unique, valable 30 minutes).
 * Le serveur applique la même politique que l'inscription (12 à 64 caractères, majuscule, minuscule, chiffre, caractère spécial).
 */
export const ResetPassword = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (password.length < 12 || password.length > 64) {
      setError({ message: 'Le mot de passe doit comporter entre 12 et 64 caractères.' });
      return;
    }
    if (password !== confirm) {
      setError({ message: 'Les deux mots de passe ne sont pas identiques.' });
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { token, newPassword: password });
      setDone(true);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="adidas-auth-page">
      <header className="adidas-auth-header">
        <Link to="/" className="adidas-auth-logo" title="Accueil SecureTech"><span>SECURETECH</span></Link>
      </header>

      <main className="adidas-auth-main">
        <div className="adidas-auth-grid">
          <section className="adidas-form-section">
            <h1 className="adidas-form-title">NOUVEAU MOT DE PASSE</h1>

            {!token && (
              <div className="adidas-alert-error" role="alert">
                <AlertCircle size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>Lien invalide. <Link to="/forgot-password" style={{ color: '#000', fontWeight: 700 }}>Demander un nouveau lien</Link></div>
              </div>
            )}

            {error && (
              <div className="adidas-alert-error" role="alert">
                <AlertCircle size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
                <div style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{error.message}</div>
              </div>
            )}

            {done ? (
              <>
                <div className="adidas-alert-success" role="status">
                  <CheckCircle size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Mot de passe modifié. Vous pouvez vous connecter.
                  </div>
                </div>
                <Link to="/login" className="adidas-submit-btn" style={{ textDecoration: 'none', marginTop: '16px' }}>
                  <span>Se connecter</span>
                  <ArrowRight size={18} />
                </Link>
              </>
            ) : token && (
              <form onSubmit={handleSubmit} noValidate>
                <div className="adidas-input-group">
                  <label className="adidas-label" htmlFor="reset-password">NOUVEAU MOT DE PASSE *</label>
                  <div className="adidas-input-row">
                    <input
                      id="reset-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); setError(null); }}
                      required
                      maxLength={64}
                      autoComplete="new-password"
                      className="adidas-input"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      className="adidas-eye-btn"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
                <div className="adidas-input-group">
                  <label className="adidas-label" htmlFor="reset-confirm">CONFIRMER LE MOT DE PASSE *</label>
                  <div className="adidas-input-row">
                    <input
                      id="reset-confirm"
                      type={showPassword ? 'text' : 'password'}
                      value={confirm}
                      onChange={(e) => { setConfirm(e.target.value); setError(null); }}
                      required
                      maxLength={64}
                      autoComplete="new-password"
                      className="adidas-input"
                    />
                  </div>
                </div>
                <p className="adidas-form-subtitle">
                  12 à 64 caractères avec au moins une majuscule, une minuscule, un chiffre et un caractère spécial.
                </p>
                <button type="submit" disabled={loading} className="adidas-submit-btn">
                  <span>{loading ? 'Modification...' : 'Changer le mot de passe'}</span>
                  <ArrowRight size={18} />
                </button>
              </form>
            )}
          </section>
        </div>
      </main>
    </div>
  );
};

export default ResetPassword;
