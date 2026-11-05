import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle, CheckCircle, Check, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { checkPasswordPolicy, isValidEmail } from '../../utils/security';
import './auth.css';

/**
 * Page d'Inscription — Style Officiel Adidas.
 * - Structure épurée à fort contraste noir et blanc.
 * - Typographie majuscule percutante (AdihausDIN / Helvetica / Inter).
 * - Robustesse OWASP ASVS v4.0 (12 à 64 car., min/maj, chiffre, spécial).
 */
export const Register = () => {
  const navigate = useNavigate();
  const { register } = useAuth();

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  const [termsAgreed, setTermsAgreed] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState(null);
  const [success, setSuccess] = useState(false);

  const passwordStatus = checkPasswordPolicy(formData.password);

  const calculateStrengthScore = (pwd) => {
    if (!pwd) return 0;
    let score = 0;
    if (pwd.length >= 12) score += 1;
    if (pwd.length <= 64 && pwd.length >= 12) score += 1;
    if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score += 1;
    if (/[0-9]/.test(pwd)) score += 1;
    if (/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pwd)) score += 1;
    return score;
  };

  const strengthScore = calculateStrengthScore(formData.password);

  const getStrengthMeta = (score) => {
    switch (score) {
      case 0:
      case 1:
        return { label: 'Très faible', color: '#e32b2b', percent: 20 };
      case 2:
        return { label: 'Faible', color: '#f59e0b', percent: 40 };
      case 3:
        return { label: 'Moyen', color: '#3b82f6', percent: 60 };
      case 4:
        return { label: 'Bon', color: '#6366f1', percent: 80 };
      case 5:
        return { label: 'Robuste (OWASP)', color: '#10b981', percent: 100 };
      default:
        return { label: '', color: 'transparent', percent: 0 };
    }
  };

  const strengthMeta = getStrengthMeta(strengthScore);

  const handleChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
    setServerError(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError(null);

    if (!formData.firstName.trim() || !formData.lastName.trim()) {
      setServerError({ message: 'Veuillez renseigner votre prénom et votre nom.' });
      return;
    }

    if (!isValidEmail(formData.email)) {
      setServerError({ message: 'Veuillez saisir une adresse email valide.' });
      return;
    }

    if (!passwordStatus.isValid) {
      setServerError({ message: 'Le mot de passe ne respecte pas les critères de sécurité exigés (OWASP 12+ car.).' });
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setServerError({ message: 'Les mots de passe saisis ne sont pas identiques.' });
      return;
    }

    if (!termsAgreed) {
      setServerError({ message: 'Veuillez accepter les conditions générales du Club SecureTech.' });
      return;
    }

    setLoading(true);
    try {
      await register({
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
      });
      setSuccess(true);
    } catch (err) {
      setServerError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="adidas-auth-page">
      {/* 1. Ticker Promo Noir Supérieur */}
      <div className="adidas-auth-ticker">
        <span>LIVRAISON GRATUITE SUR TOUTES LES COMMANDES &bull; RETOURS SOUS 30 JOURS</span>
      </div>

      {/* 2. En-tête Monochrome */}
      <header className="adidas-auth-header">
        <Link to="/" className="adidas-auth-logo" title="Accueil SecureTech">
          <span>SECURETECH</span>
        </Link>
        <span className="adidas-auth-slogan">Électronique &bull; Performance &bull; Sécurité</span>
      </header>

      {/* 3. Contenu Principal */}
      <main className="adidas-auth-main">
        <div className="adidas-auth-grid">
          
          {/* Colonne Gauche : Formulaire de Création de Compte */}
          <section className="adidas-form-section">
            <h1 className="adidas-form-title">
              CRÉER UN COMPTE
            </h1>
            <p className="adidas-form-subtitle">
              Rejoignez le Club SecureTech pour bénéficier de la livraison gratuite et d'avantages exclusifs sur vos commandes de matériel électronique.
            </p>

            {/* Notification Succès Inscription */}
            {success ? (
              <div className="adidas-alert-success" role="status" style={{ flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <CheckCircle size={24} style={{ color: '#10b981' }} />
                  <div style={{ fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', fontSize: '0.95rem' }}>
                    Compte créé avec succès !
                  </div>
                </div>
                <p style={{ margin: 0, fontSize: '0.875rem', lineHeight: '1.5', color: '#1f2937' }}>
                  Un email de confirmation contenant votre lien d'activation a été expédié à l'adresse <strong>{formData.email}</strong> (depuis <em>abdoachehrour@gmail.com</em>).
                </p>
                <Link
                  to="/login"
                  className="adidas-submit-btn"
                  style={{ textDecoration: 'none', marginTop: '8px' }}
                >
                  <span>Accéder à la connexion</span>
                  <ArrowRight size={18} />
                </Link>
              </div>
            ) : (
              <>
                {/* Alerte Erreur */}
                {serverError && (
                  <div className="adidas-alert-error" role="alert">
                    <AlertCircle size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
                    <div style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      {serverError.message}
                    </div>
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate>
                  {/* Prénom & Nom */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                    <div className="adidas-input-group">
                      <label className="adidas-label" htmlFor="firstName">
                        PRÉNOM *
                      </label>
                      <input
                        id="firstName"
                        name="firstName"
                        type="text"
                        value={formData.firstName}
                        onChange={handleChange}
                        placeholder="Karim"
                        required
                        className="adidas-input"
                      />
                    </div>
                    <div className="adidas-input-group">
                      <label className="adidas-label" htmlFor="lastName">
                        NOM *
                      </label>
                      <input
                        id="lastName"
                        name="lastName"
                        type="text"
                        value={formData.lastName}
                        onChange={handleChange}
                        placeholder="Alami"
                        required
                        className="adidas-input"
                      />
                    </div>
                  </div>

                  {/* Email */}
                  <div className="adidas-input-group">
                    <label className="adidas-label" htmlFor="email">
                      ADRESSE EMAIL *
                    </label>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      value={formData.email}
                      onChange={handleChange}
                      placeholder="karim.alami@gmail.com"
                      required
                      autoComplete="email"
                      className="adidas-input"
                    />
                  </div>

                  {/* Mot de passe */}
                  <div className="adidas-input-group">
                    <label className="adidas-label" htmlFor="password">
                      MOT DE PASSE (MIN. 12 CARACTÈRES) *
                    </label>
                    <div className="adidas-input-row">
                      <input
                        id="password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        value={formData.password}
                        onChange={handleChange}
                        placeholder="••••••••••••"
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

                    {/* Jauge de Robustesse du Mot de passe */}
                    {formData.password && (
                      <div>
                        <div className="adidas-strength-track">
                          <div
                            className="adidas-strength-fill"
                            style={{
                              width: `${strengthMeta.percent}%`,
                              backgroundColor: strengthMeta.color,
                            }}
                          />
                        </div>
                        <div className="adidas-strength-text" style={{ color: strengthMeta.color }}>
                          Force : {strengthMeta.label}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Confirmation Mot de passe */}
                  <div className="adidas-input-group">
                    <label className="adidas-label" htmlFor="confirmPassword">
                      CONFIRMER LE MOT DE PASSE *
                    </label>
                    <div className="adidas-input-row">
                      <input
                        id="confirmPassword"
                        name="confirmPassword"
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={formData.confirmPassword}
                        onChange={handleChange}
                        placeholder="••••••••••••"
                        required
                        maxLength={64}
                        autoComplete="new-password"
                        className="adidas-input"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        aria-label={showConfirmPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                        className="adidas-eye-btn"
                      >
                        {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>

                  {/* Acceptation des conditions */}
                  <label className="adidas-checkbox-container">
                    <input
                      type="checkbox"
                      checked={termsAgreed}
                      onChange={(e) => setTermsAgreed(e.target.checked)}
                      className="adidas-checkbox"
                    />
                    <span>
                      J'accepte les conditions générales du Club SecureTech et la politique de confidentialité.
                    </span>
                  </label>

                  {/* Bouton Créer un compte */}
                  <button
                    type="submit"
                    disabled={loading}
                    className="adidas-submit-btn"
                  >
                    <span>{loading ? 'Création en cours...' : "S'inscrire"}</span>
                    <ArrowRight size={18} />
                  </button>
                </form>
              </>
            )}
          </section>

          {/* Colonne Droite : Vous avez déjà un compte ? */}
          <section className="adidas-club-box">
            <h2 className="adidas-club-title">
              VOUS AVEZ DÉJÀ UN COMPTE SECURETECH ?
            </h2>
            <p className="adidas-club-text">
              Connectez-vous pour retrouver vos paniers enregistrés, vos commandes en cours et vos avantages adhérents :
            </p>

            <ul className="adidas-club-checklist">
              <li className="adidas-club-item">
                <Check className="adidas-club-check" size={18} />
                <div>Accès immédiat à votre tableau de bord personnel.</div>
              </li>
              <li className="adidas-club-item">
                <Check className="adidas-club-check" size={18} />
                <div>Suivi d'expédition en direct de vos smartphones et PC.</div>
              </li>
              <li className="adidas-club-item">
                <Check className="adidas-club-check" size={18} />
                <div>Factures certifiées et certificats de garantie 2 ans.</div>
              </li>
            </ul>

            <Link to="/login" className="adidas-secondary-btn">
              <span>Se connecter</span>
              <ArrowRight size={18} />
            </Link>
          </section>

        </div>
      </main>

      {/* 4. Pied de page Monochrome */}
      <footer className="adidas-auth-footer">
        &copy; 2026 SecureTech Electronics. Tous droits réservés. Conforme aux standards OWASP ASVS v4.0.
      </footer>
    </div>
  );
};

export default Register;
