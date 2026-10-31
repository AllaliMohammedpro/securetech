import React, { useState, useEffect } from 'react';
import {
  User,
  Shield,
  Lock,
  Phone,
  Mail,
  AlertCircle,
  CheckCircle,
  Trash2,
  Key,
  RefreshCw,
  Calendar,
  Clock,
  Check,
  X,
  Eye,
  EyeOff,
  AlertTriangle,
  RotateCcw
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { checkPasswordPolicy } from '../../utils/security';

/**
 * Page de gestion du profil utilisateur — Style Sneat UI Dashboard.
 * - Consultation et mise à jour des infos personnelles
 * - Changement de mot de passe avec politique OWASP ASVS v4.0 & révocation de session
 * - Suppression de compte (Droit à l'oubli / RGPD) avec ré-authentification obligatoire
 */
export const Profile = () => {
  const { user, logout } = useAuth();

  const [activeTab, setActiveTab] = useState('info'); // 'info' | 'security' | 'danger'
  const [loading, setLoading] = useState(false);
  const [profileData, setProfileData] = useState({
    firstName: '',
    lastName: '',
    phoneNumber: '',
    email: '',
    role: '',
    status: '',
    createdAt: '',
    lastLoginAt: '',
  });

  // Sauvegarde des données initiales pour bouton Réinitialiser
  const [originalData, setOriginalData] = useState(null);

  const [profileSuccess, setProfileSuccess] = useState(null);
  const [profileError, setProfileError] = useState(null);

  // Password state & visibility toggles
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmNewPassword: '',
  });
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [passwordSuccess, setPasswordSuccess] = useState(null);
  const [passwordError, setPasswordError] = useState(null);

  // Delete account state
  const [confirmDeleteCheck, setConfirmDeleteCheck] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const passwordStatus = checkPasswordPolicy(passwordForm.newPassword);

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

  const strengthScore = calculateStrengthScore(passwordForm.newPassword);

  const getStrengthMeta = (score) => {
    switch (score) {
      case 0:
      case 1:
        return { label: 'Très faible', color: '#ff3e1d', percent: 20 };
      case 2:
        return { label: 'Faible', color: '#ffab00', percent: 40 };
      case 3:
        return { label: 'Moyen', color: '#ffab00', percent: 60 };
      case 4:
        return { label: 'Bon', color: '#03c3ec', percent: 80 };
      case 5:
        return { label: 'Robuste (OWASP ASVS)', color: '#71dd37', percent: 100 };
      default:
        return { label: '', color: 'transparent', percent: 0 };
    }
  };
  const strengthMeta = getStrengthMeta(strengthScore);

  const fetchProfile = async () => {
    try {
      setLoading(true);
      const res = await api.get('/users/profile');
      const loaded = {
        firstName: res.data.firstName || '',
        lastName: res.data.lastName || '',
        phoneNumber: res.data.phoneNumber || '',
        email: res.data.email || '',
        role: res.data.role || '',
        status: res.data.status || '',
        createdAt: res.data.createdAt || '',
        lastLoginAt: res.data.lastLoginAt || '',
      };
      setProfileData(loaded);
      setOriginalData(loaded);
    } catch (err) {
      setProfileError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleResetForm = () => {
    if (originalData) {
      setProfileData(originalData);
      setProfileSuccess(null);
      setProfileError(null);
    }
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setProfileSuccess(null);
    setProfileError(null);

    try {
      setLoading(true);
      const res = await api.put('/users/profile', {
        firstName: profileData.firstName.trim(),
        lastName: profileData.lastName.trim(),
        phoneNumber: profileData.phoneNumber.trim() || null,
      });
      setProfileSuccess('Profil mis à jour avec succès.');
      const updated = {
        ...profileData,
        firstName: res.data.firstName,
        lastName: res.data.lastName,
        phoneNumber: res.data.phoneNumber || '',
      };
      setProfileData(updated);
      setOriginalData(updated);
    } catch (err) {
      setProfileError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordSuccess(null);
    setPasswordError(null);

    if (!passwordStatus.isValid) {
      setPasswordError({ message: 'Le mot de passe ne respecte pas les critères de sécurité exigés.' });
      return;
    }

    if (passwordForm.newPassword !== passwordForm.confirmNewPassword) {
      setPasswordError({ message: 'Les deux nouveaux mots de passe ne sont pas identiques.' });
      return;
    }

    try {
      setLoading(true);
      await api.post('/users/change-password', {
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
        confirmNewPassword: passwordForm.confirmNewPassword,
      });
      setPasswordSuccess('Mot de passe modifié avec succès ! Toutes les sessions actives ont été révoquées.');
      setPasswordForm({ currentPassword: '', newPassword: '', confirmNewPassword: '' });
    } catch (err) {
      setPasswordError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleteError(null);
    try {
      setLoading(true);
      await api.delete('/users/me', {
        data: { password: deletePassword },
      });
      logout();
    } catch (err) {
      setDeleteError(err);
      setLoading(false);
    }
  };

  const formatDate = (isoString) => {
    if (!isoString) return 'Non renseigné';
    try {
      const date = new Date(isoString);
      return new Intl.DateTimeFormat('fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
    } catch {
      return isoString;
    }
  };

  const userInitial = profileData.firstName
    ? profileData.firstName.charAt(0).toUpperCase()
    : (profileData.email ? profileData.email.charAt(0).toUpperCase() : 'U');

  return (
    <div className="animate-fade-in-up" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* En-tête de la page */}
      <div>
        <h1 style={{ fontSize: '1.375rem', fontWeight: 600, color: '#566a7f', marginBottom: '4px' }}>
          Paramètres du Compte
        </h1>
        <p style={{ fontSize: '0.875rem', color: '#8295a9' }}>
          Consultez et personnalisez vos informations personnelles ainsi que vos options de sécurité.
        </p>
      </div>

      {/* Carte d'Aperçu du Profil (Header Card) */}
      <div className="sneat-card" style={{ padding: '24px 28px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
            {/* Avatar carré aux coins arrondis Sneat */}
            <div style={{
              width: '74px',
              height: '74px',
              borderRadius: '8px',
              backgroundColor: 'rgba(105, 108, 255, 0.12)',
              color: '#696cff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.875rem',
              fontWeight: 700,
              flexShrink: 0,
            }}>
              {userInitial}
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '4px' }}>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 600, color: '#566a7f', margin: 0 }}>
                  {profileData.firstName || profileData.lastName
                    ? `${profileData.firstName} ${profileData.lastName}`.trim()
                    : 'Utilisateur'}
                </h2>
                <span className={`sneat-badge ${profileData.role === 'ROLE_ADMIN' ? 'sneat-badge-danger' : 'sneat-badge-primary'}`}>
                  {profileData.role === 'ROLE_ADMIN' ? 'ADMINISTRATEUR' : 'CLIENT'}
                </span>
                <span className="sneat-badge sneat-badge-success">
                  {profileData.status || 'ACTIF'}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', fontSize: '0.8125rem', color: '#8295a9' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Mail size={14} color="#696cff" />
                  {profileData.email || 'Chargement...'}
                </span>
                {profileData.phoneNumber && (
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Phone size={14} color="#71dd37" />
                    {profileData.phoneNumber}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={fetchProfile}
            disabled={loading}
            className="sneat-btn-outline"
            title="Rafraîchir les informations depuis le serveur"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Actualiser</span>
          </button>
        </div>

        {/* Barre de métadonnées de sécurité */}
        <div style={{
          marginTop: '20px',
          paddingTop: '16px',
          borderTop: '1px solid #d9dee3',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
          fontSize: '0.8125rem',
          color: '#8295a9',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Calendar size={15} color="#696cff" />
            <span>Membre depuis : <strong style={{ color: '#566a7f' }}>{formatDate(profileData.createdAt)}</strong></span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Clock size={15} color="#71dd37" />
            <span>Dernière connexion : <strong style={{ color: '#566a7f' }}>{formatDate(profileData.lastLoginAt)}</strong></span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Shield size={15} color="#03c3ec" />
            <span className="sneat-badge sneat-badge-info" style={{ fontSize: '0.7rem' }}>
              Jeton de session en mémoire
            </span>
          </div>
        </div>
      </div>

      {/* Onglets Pill Style Sneat */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <button
          onClick={() => setActiveTab('info')}
          className={`sneat-tab-pill ${activeTab === 'info' ? 'active' : ''}`}
        >
          <User size={16} />
          <span>Informations Personnelles</span>
        </button>

        <button
          onClick={() => setActiveTab('security')}
          className={`sneat-tab-pill ${activeTab === 'security' ? 'active' : ''}`}
        >
          <Lock size={16} />
          <span>Sécurité & Mot de Passe</span>
        </button>

        <button
          onClick={() => setActiveTab('danger')}
          className={`sneat-tab-pill ${activeTab === 'danger' ? 'active' : ''}`}
          style={{
            color: activeTab === 'danger' ? '#ffffff' : '#ff3e1d',
            backgroundColor: activeTab === 'danger' ? '#ff3e1d' : 'transparent',
            boxShadow: activeTab === 'danger' ? '0 2px 4px 0 rgba(255, 62, 29, 0.4)' : 'none',
          }}
        >
          <Trash2 size={16} />
          <span>Suppression du Compte</span>
        </button>
      </div>

      {/* ==================== Onglet 1: Informations Personnelles ==================== */}
      {activeTab === 'info' && (
        <div className="sneat-card animate-fade-in-up" style={{ padding: '28px' }}>
          <div style={{ marginBottom: '22px' }}>
            <h2 style={{ fontSize: '1.125rem', fontWeight: 600, color: '#566a7f', marginBottom: '4px' }}>
              Détails du Profil
            </h2>
            <p style={{ fontSize: '0.8125rem', color: '#8295a9' }}>
              Modifiez vos données personnelles. Les modifications sont sauvegardées immédiatement.
            </p>
          </div>

          {profileSuccess && (
            <div className="sneat-alert-success">
              <CheckCircle size={18} flexShrink={0} />
              <span>{profileSuccess}</span>
            </div>
          )}

          {profileError && (
            <div className="sneat-alert-error">
              <AlertCircle size={18} flexShrink={0} />
              <span>{profileError.message || 'Une erreur est survenue lors de la mise à jour.'}</span>
            </div>
          )}

          <form onSubmit={handleUpdateProfile} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px' }}>
              <div>
                <label className="sneat-label" style={{ display: 'block', marginBottom: '6px' }}>
                  Prénom <span style={{ color: '#ff3e1d' }}>*</span>
                </label>
                <input
                  type="text"
                  value={profileData.firstName}
                  onChange={(e) => setProfileData({ ...profileData, firstName: e.target.value })}
                  placeholder="Jean"
                  required
                  className="sneat-input"
                />
              </div>

              <div>
                <label className="sneat-label" style={{ display: 'block', marginBottom: '6px' }}>
                  Nom <span style={{ color: '#ff3e1d' }}>*</span>
                </label>
                <input
                  type="text"
                  value={profileData.lastName}
                  onChange={(e) => setProfileData({ ...profileData, lastName: e.target.value })}
                  placeholder="Dupont"
                  required
                  className="sneat-input"
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px' }}>
              <div>
                <label className="sneat-label" style={{ display: 'block', marginBottom: '6px' }}>
                  Adresse Email (Pivot Immuable)
                </label>
                <input
                  type="email"
                  value={profileData.email}
                  disabled
                  className="sneat-input"
                  style={{
                    backgroundColor: '#f5f5f9',
                    cursor: 'not-allowed',
                    color: '#8295a9',
                    borderColor: '#e7e7e8',
                  }}
                />
                <span style={{ fontSize: '0.75rem', color: '#8295a9', marginTop: '6px', display: 'block' }}>
                  Identifiant immuable protégé contre l'usurpation d'identité et les attaques par altération d'identifiant.
                </span>
              </div>

              <div>
                <label className="sneat-label" style={{ display: 'block', marginBottom: '6px' }}>
                  Numéro de Téléphone
                </label>
                <input
                  type="tel"
                  value={profileData.phoneNumber}
                  onChange={(e) => setProfileData({ ...profileData, phoneNumber: e.target.value })}
                  placeholder="+212 600-000000"
                  className="sneat-input"
                />
                <span style={{ fontSize: '0.75rem', color: '#8295a9', marginTop: '6px', display: 'block' }}>
                  Format recommandé : standard international (ex: +212 600-000000 ou +33 600000000).
                </span>
              </div>
            </div>

            {/* Boutons d'action */}
            <div style={{ display: 'flex', gap: '12px', marginTop: '10px', flexWrap: 'wrap' }}>
              <button
                type="submit"
                disabled={loading}
                className="sneat-btn-primary"
                style={{ width: 'auto', padding: '0 24px', margin: 0 }}
              >
                {loading ? 'Enregistrement...' : 'Enregistrer les modifications'}
              </button>

              <button
                type="button"
                onClick={handleResetForm}
                disabled={loading}
                className="sneat-btn-outline"
              >
                <RotateCcw size={14} />
                <span>Réinitialiser</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== Onglet 2: Sécurité & Mot de Passe ==================== */}
      {activeTab === 'security' && (
        <div className="sneat-card animate-fade-in-up" style={{ padding: '28px' }}>
          <div style={{ marginBottom: '20px' }}>
            <h2 style={{ fontSize: '1.125rem', fontWeight: 600, color: '#566a7f', marginBottom: '4px' }}>
              Sécurité & Changement de Mot de Passe
            </h2>
            <p style={{ fontSize: '0.8125rem', color: '#8295a9' }}>
              Configurez un mot de passe robuste conforme aux recommandations OWASP ASVS v4.0.
            </p>
          </div>

          {/* Bannière informative sécurité */}
          <div className="sneat-alert-info" style={{ marginBottom: '22px' }}>
            <Shield size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ lineHeight: '1.5' }}>
              <strong style={{ display: 'block', marginBottom: '2px' }}>Révocation Atomique des Sessions</strong>
              Par mesure de protection stricte, la mise à jour de votre mot de passe invalide instantanément tous les refresh tokens existants et termine les sessions ouvertes sur vos autres navigateurs.
            </div>
          </div>

          {passwordSuccess && (
            <div className="sneat-alert-success">
              <CheckCircle size={18} flexShrink={0} />
              <span>{passwordSuccess}</span>
            </div>
          )}

          {passwordError && (
            <div className="sneat-alert-error">
              <AlertCircle size={18} flexShrink={0} />
              <span>{passwordError.message || 'Une erreur est survenue lors de la mise à jour du mot de passe.'}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Mot de passe actuel */}
            <div style={{ maxWidth: '480px' }}>
              <label className="sneat-label" style={{ display: 'block', marginBottom: '6px' }}>
                Mot de passe actuel <span style={{ color: '#ff3e1d' }}>*</span>
              </label>
              <div className="sneat-input-wrapper">
                <input
                  type={showCurrentPassword ? 'text' : 'password'}
                  value={passwordForm.currentPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                  placeholder="••••••••••••"
                  required
                  className="sneat-input"
                  style={{ paddingRight: '40px' }}
                />
                <button
                  type="button"
                  className="sneat-input-icon-btn"
                  onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                  tabIndex={-1}
                >
                  {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Nouveau mot de passe */}
            <div style={{ maxWidth: '480px' }}>
              <label className="sneat-label" style={{ display: 'block', marginBottom: '6px' }}>
                Nouveau mot de passe (12 à 64 caractères) <span style={{ color: '#ff3e1d' }}>*</span>
              </label>
              <div className="sneat-input-wrapper">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  value={passwordForm.newPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                  placeholder="••••••••••••"
                  required
                  maxLength={64}
                  className="sneat-input"
                  style={{ paddingRight: '40px' }}
                />
                <button
                  type="button"
                  className="sneat-input-icon-btn"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  tabIndex={-1}
                >
                  {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              {/* Jauge interactive de robustesse Sneat */}
              {passwordForm.newPassword && (
                <div className="animate-fade-in-up" style={{
                  marginTop: '12px',
                  padding: '14px',
                  borderRadius: '6px',
                  backgroundColor: '#f5f5f9',
                  border: '1px solid #d9dee3',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '0.8125rem', color: '#566a7f', fontWeight: 500 }}>
                      Niveau de sécurité :
                    </span>
                    <span style={{
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: strengthMeta.color,
                      textTransform: 'uppercase',
                      letterSpacing: '0.03em'
                    }}>
                      {strengthMeta.label}
                    </span>
                  </div>

                  {/* Barre de progression Sneat */}
                  <div style={{
                    height: '6px',
                    borderRadius: '999px',
                    backgroundColor: '#eceef1',
                    overflow: 'hidden',
                    marginBottom: '12px'
                  }}>
                    <div style={{
                      height: '100%',
                      width: `${strengthMeta.percent}%`,
                      backgroundColor: strengthMeta.color,
                      transition: 'all 0.3s ease-in-out'
                    }} />
                  </div>

                  {/* Checklist des exigences */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', fontSize: '0.75rem' }}>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      color: passwordForm.newPassword.length >= 12 && passwordForm.newPassword.length <= 64 ? '#71dd37' : '#8295a9',
                      fontWeight: passwordForm.newPassword.length >= 12 ? 600 : 400,
                    }}>
                      {passwordForm.newPassword.length >= 12 && passwordForm.newPassword.length <= 64
                        ? <Check size={14} color="#71dd37" />
                        : <X size={14} color="#8295a9" />}
                      12 à 64 caractères
                    </div>

                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      color: (/[A-Z]/.test(passwordForm.newPassword) && /[a-z]/.test(passwordForm.newPassword)) ? '#71dd37' : '#8295a9',
                      fontWeight: (/[A-Z]/.test(passwordForm.newPassword) && /[a-z]/.test(passwordForm.newPassword)) ? 600 : 400,
                    }}>
                      {(/[A-Z]/.test(passwordForm.newPassword) && /[a-z]/.test(passwordForm.newPassword))
                        ? <Check size={14} color="#71dd37" />
                        : <X size={14} color="#8295a9" />}
                      Majuscule & minuscule
                    </div>

                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      color: /[0-9]/.test(passwordForm.newPassword) ? '#71dd37' : '#8295a9',
                      fontWeight: /[0-9]/.test(passwordForm.newPassword) ? 600 : 400,
                    }}>
                      {/[0-9]/.test(passwordForm.newPassword)
                        ? <Check size={14} color="#71dd37" />
                        : <X size={14} color="#8295a9" />}
                      Au moins un chiffre
                    </div>

                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      color: /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(passwordForm.newPassword) ? '#71dd37' : '#8295a9',
                      fontWeight: /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(passwordForm.newPassword) ? 600 : 400,
                    }}>
                      {/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(passwordForm.newPassword)
                        ? <Check size={14} color="#71dd37" />
                        : <X size={14} color="#8295a9" />}
                      Caractère spécial (!@#$...)
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Confirmation du nouveau mot de passe */}
            <div style={{ maxWidth: '480px' }}>
              <label htmlFor="confirmNewPassword" className="sneat-label" style={{ display: 'block', marginBottom: '6px' }}>
                Confirmer le nouveau mot de passe <span style={{ color: '#ff3e1d' }}>*</span>
              </label>
              <div className="sneat-input-wrapper">
                <input
                  id="confirmNewPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={passwordForm.confirmNewPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, confirmNewPassword: e.target.value })}
                  placeholder="••••••••••••"
                  required
                  maxLength={64}
                  className="sneat-input"
                  style={{ paddingRight: '40px' }}
                />
                <button
                  type="button"
                  className="sneat-input-icon-btn"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  tabIndex={-1}
                >
                  {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              {passwordForm.confirmNewPassword && (
                <div style={{
                  marginTop: '6px',
                  fontSize: '0.75rem',
                  color: passwordForm.newPassword === passwordForm.confirmNewPassword ? '#71dd37' : '#ff3e1d',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontWeight: 500,
                }}>
                  {passwordForm.newPassword === passwordForm.confirmNewPassword ? (
                    <>
                      <Check size={14} color="#71dd37" />
                      <span>Les mots de passe correspondent parfaitement</span>
                    </>
                  ) : (
                    <>
                      <X size={14} color="#ff3e1d" />
                      <span>Les mots de passe ne correspondent pas</span>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Bouton de soumission */}
            <div style={{ marginTop: '6px' }}>
              <button
                type="submit"
                disabled={loading || (passwordForm.newPassword && !passwordStatus.isValid)}
                className="sneat-btn-primary"
                style={{ width: 'auto', padding: '0 26px', margin: 0 }}
              >
                {loading ? 'Mise à jour en cours...' : 'Mettre à jour le mot de passe'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== Onglet 3: Suppression du Compte ==================== */}
      {activeTab === 'danger' && (
        <div className="sneat-card animate-fade-in-up" style={{ padding: '28px', border: '1px solid rgba(255, 62, 29, 0.25)' }}>
          <div style={{ marginBottom: '18px' }}>
            <h2 style={{ fontSize: '1.125rem', fontWeight: 600, color: '#ff3e1d', marginBottom: '4px' }}>
              Suppression Définitive du Compte (Droit à l'oubli / RGPD)
            </h2>
            <p style={{ fontSize: '0.8125rem', color: '#8295a9' }}>
              Vous pouvez demander l'effacement irréversible et immédiat de votre compte et de toutes vos informations personnelles.
            </p>
          </div>

          {/* Bannière d'avertissement Sneat */}
          <div className="sneat-alert-warning" style={{ marginBottom: '22px' }}>
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: '2px', color: '#ffab00' }} />
            <div style={{ lineHeight: '1.5', color: '#855e00' }}>
              <strong style={{ display: 'block', marginBottom: '2px', color: '#855e00' }}>
                Action Irréversible et Immédiate
              </strong>
              Une fois votre compte supprimé, il sera impossible de récupérer vos données personnelles, historiques de commandes ou préférences. Vous devrez vous réinscrire si vous souhaitez utiliser à nouveau la plateforme.
            </div>
          </div>

          {/* Checkbox de confirmation préalable */}
          <div style={{ marginBottom: '22px' }}>
            <label className="sneat-checkbox-label">
              <input
                type="checkbox"
                checked={confirmDeleteCheck}
                onChange={(e) => setConfirmDeleteCheck(e.target.checked)}
                className="sneat-checkbox"
              />
              <span>Je confirme vouloir supprimer définitivement mon compte et l'ensemble de mes données.</span>
            </label>
          </div>

          <button
            onClick={() => setShowDeleteModal(true)}
            disabled={!confirmDeleteCheck}
            className="sneat-btn-danger"
          >
            <Trash2 size={16} />
            <span>Supprimer mon compte</span>
          </button>

          {/* Modal de Confirmation Sneat UI */}
          {showDeleteModal && (
            <div className="sneat-modal-backdrop">
              <div className="sneat-modal-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                  <div style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '8px',
                    backgroundColor: 'rgba(255, 62, 29, 0.12)',
                    color: '#ff3e1d',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    <AlertTriangle size={22} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.125rem', fontWeight: 600, color: '#566a7f', margin: 0 }}>
                      Confirmation Requise
                    </h3>
                    <span style={{ fontSize: '0.75rem', color: '#8295a9' }}>
                      Protocole de sécurité RGPD — Ré-authentification
                    </span>
                  </div>
                </div>

                <p style={{ fontSize: '0.875rem', color: '#566a7f', marginBottom: '18px', lineHeight: '1.5' }}>
                  Par mesure de sécurité anti-usurpation, veuillez saisir votre mot de passe pour autoriser la destruction définitive de votre compte :
                </p>

                {deleteError && (
                  <div className="sneat-alert-error" style={{ marginBottom: '16px' }}>
                    <AlertCircle size={16} flexShrink={0} />
                    <span>{deleteError.message || 'Mot de passe invalide. Impossible de supprimer le compte.'}</span>
                  </div>
                )}

                <div className="sneat-input-wrapper" style={{ marginBottom: '22px' }}>
                  <input
                    type={showDeletePassword ? 'text' : 'password'}
                    placeholder="Saisissez votre mot de passe actuel"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    className="sneat-input"
                    style={{ paddingRight: '40px' }}
                  />
                  <button
                    type="button"
                    className="sneat-input-icon-btn"
                    onClick={() => setShowDeletePassword(!showDeletePassword)}
                    tabIndex={-1}
                  >
                    {showDeletePassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button
                    onClick={() => {
                      setShowDeleteModal(false);
                      setDeletePassword('');
                      setDeleteError(null);
                    }}
                    className="sneat-btn-outline"
                  >
                    Annuler
                  </button>
                  <button
                    onClick={handleDeleteAccount}
                    disabled={loading || !deletePassword}
                    className="sneat-btn-danger"
                  >
                    {loading ? 'Suppression...' : 'Confirmer la suppression'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Profile;
