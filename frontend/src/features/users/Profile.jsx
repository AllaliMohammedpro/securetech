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
import './profile.css';

/**
 * Page de gestion du profil utilisateur — même design que le reste du site (blanc, noir, majuscules).
 * - Consultation et mise à jour des infos personnelles
 * - Changement de mot de passe avec politique OWASP ASVS v4.0 & révocation de session
 * - Suppression de compte (Droit à l'oubli / RGPD) avec ré-authentification obligatoire
 */

const SPECIAL_CHARS = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/;

/** Champ mot de passe avec bouton afficher/masquer. */
const PasswordField = ({ id, label, value, onChange, visible, onToggle, placeholder, maxLength, required = true, children }) => (
  <div className="profile-field">
    {label && (
      <label htmlFor={id} className="profile-label">
        {label} {required && <span className="profile-required">*</span>}
      </label>
    )}
    <div className="profile-input-wrap">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        maxLength={maxLength}
        className="profile-input"
      />
      <button
        type="button"
        className="profile-eye"
        onClick={onToggle}
        tabIndex={-1}
        aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
      >
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
    {children}
  </div>
);

export const Profile = () => {
  const { logout } = useAuth();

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
  const newPwd = passwordForm.newPassword;

  const calculateStrengthScore = (pwd) => {
    if (!pwd) return 0;
    let score = 0;
    if (pwd.length >= 12) score += 1;
    if (pwd.length <= 64 && pwd.length >= 12) score += 1;
    if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score += 1;
    if (/[0-9]/.test(pwd)) score += 1;
    if (SPECIAL_CHARS.test(pwd)) score += 1;
    return score;
  };

  const strengthScore = calculateStrengthScore(newPwd);

  const getStrengthMeta = (score) => {
    switch (score) {
      case 0:
      case 1:
        return { label: 'Très faible', color: '#e32b2b', percent: 20 };
      case 2:
        return { label: 'Faible', color: '#e8a100', percent: 40 };
      case 3:
        return { label: 'Moyen', color: '#e8a100', percent: 60 };
      case 4:
        return { label: 'Bon', color: '#111111', percent: 80 };
      case 5:
        return { label: 'Robuste (OWASP ASVS)', color: '#1a7f37', percent: 100 };
      default:
        return { label: '', color: 'transparent', percent: 0 };
    }
  };
  const strengthMeta = getStrengthMeta(strengthScore);

  const passwordRules = [
    { ok: newPwd.length >= 12 && newPwd.length <= 64, label: '12 à 64 caractères' },
    { ok: /[A-Z]/.test(newPwd) && /[a-z]/.test(newPwd), label: 'Majuscule & minuscule' },
    { ok: /[0-9]/.test(newPwd), label: 'Au moins un chiffre' },
    { ok: SPECIAL_CHARS.test(newPwd), label: 'Caractère spécial (!@#$...)' },
  ];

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

  const isAdmin = profileData.role === 'ROLE_ADMIN';

  return (
    <div className="profile-page">
      {/* En-tête de la page */}
      <header className="profile-header">
        <p className="profile-eyebrow">Mon compte</p>
        <h1>Paramètres du compte</h1>
        <p>Consultez et personnalisez vos informations personnelles ainsi que vos options de sécurité.</p>
      </header>

      {/* Carte d'aperçu du profil */}
      <section className="profile-card" aria-label="Aperçu du profil">
        <div className="profile-summary">
          <div className="profile-identity">
            <div className="profile-avatar" aria-hidden="true">{userInitial}</div>
            <div>
              <div className="profile-name-row">
                <h2 className="profile-name">
                  {profileData.firstName || profileData.lastName
                    ? `${profileData.firstName} ${profileData.lastName}`.trim()
                    : 'Utilisateur'}
                </h2>
                <span className="profile-badge profile-badge-solid">{isAdmin ? 'Administrateur' : 'Client'}</span>
                <span className="profile-badge profile-badge-ok">{profileData.status || 'ACTIF'}</span>
              </div>
              <div className="profile-contact">
                <span>
                  <Mail size={14} />
                  {profileData.email || 'Chargement...'}
                </span>
                {profileData.phoneNumber && (
                  <span>
                    <Phone size={14} />
                    {profileData.phoneNumber}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={fetchProfile}
            disabled={loading}
            className="profile-btn profile-btn-outline"
            title="Rafraîchir les informations depuis le serveur"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Actualiser</span>
          </button>
        </div>

        {/* Métadonnées de sécurité */}
        <div className="profile-meta">
          <div>
            <Calendar size={15} />
            <span>Membre depuis : <strong>{formatDate(profileData.createdAt)}</strong></span>
          </div>
          <div>
            <Clock size={15} />
            <span>Dernière connexion : <strong>{formatDate(profileData.lastLoginAt)}</strong></span>
          </div>
          <div>
            <Shield size={15} />
            <span className="profile-badge">Jeton de session en mémoire</span>
          </div>
        </div>
      </section>

      {/* Onglets */}
      <div className="profile-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'info'}
          onClick={() => setActiveTab('info')}
          className={`profile-tab ${activeTab === 'info' ? 'active' : ''}`}
        >
          <User size={16} />
          <span>Informations personnelles</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'security'}
          onClick={() => setActiveTab('security')}
          className={`profile-tab ${activeTab === 'security' ? 'active' : ''}`}
        >
          <Lock size={16} />
          <span>Sécurité & mot de passe</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'danger'}
          onClick={() => setActiveTab('danger')}
          className={`profile-tab profile-tab-danger ${activeTab === 'danger' ? 'active' : ''}`}
        >
          <Trash2 size={16} />
          <span>Suppression du compte</span>
        </button>
      </div>

      {/* ==================== Onglet 1 : Informations personnelles ==================== */}
      {activeTab === 'info' && (
        <section className="profile-panel">
          <div className="profile-panel-head">
            <h2>Détails du profil</h2>
            <p>Modifiez vos données personnelles. Les modifications sont sauvegardées immédiatement.</p>
          </div>

          {profileSuccess && (
            <div className="profile-alert profile-alert-success" role="status">
              <CheckCircle size={18} />
              <span>{profileSuccess}</span>
            </div>
          )}

          {profileError && (
            <div className="profile-alert profile-alert-error" role="alert">
              <AlertCircle size={18} />
              <span>{profileError.message || 'Une erreur est survenue lors de la mise à jour.'}</span>
            </div>
          )}

          <form onSubmit={handleUpdateProfile} className="profile-form">
            <div className="profile-grid">
              <div className="profile-field">
                <label htmlFor="profile-first-name" className="profile-label">
                  Prénom <span className="profile-required">*</span>
                </label>
                <input
                  id="profile-first-name"
                  type="text"
                  value={profileData.firstName}
                  onChange={(e) => setProfileData({ ...profileData, firstName: e.target.value })}
                  placeholder="Jean"
                  required
                  className="profile-input"
                />
              </div>

              <div className="profile-field">
                <label htmlFor="profile-last-name" className="profile-label">
                  Nom <span className="profile-required">*</span>
                </label>
                <input
                  id="profile-last-name"
                  type="text"
                  value={profileData.lastName}
                  onChange={(e) => setProfileData({ ...profileData, lastName: e.target.value })}
                  placeholder="Dupont"
                  required
                  className="profile-input"
                />
              </div>
            </div>

            <div className="profile-grid">
              <div className="profile-field">
                <label htmlFor="profile-email" className="profile-label">Adresse email (identifiant immuable)</label>
                <input
                  id="profile-email"
                  type="email"
                  value={profileData.email}
                  disabled
                  className="profile-input"
                />
                <span className="profile-hint">
                  Identifiant immuable protégé contre l'usurpation d'identité et les attaques par altération d'identifiant.
                </span>
              </div>

              <div className="profile-field">
                <label htmlFor="profile-phone" className="profile-label">Numéro de téléphone</label>
                <input
                  id="profile-phone"
                  type="tel"
                  value={profileData.phoneNumber}
                  onChange={(e) => setProfileData({ ...profileData, phoneNumber: e.target.value })}
                  placeholder="+212 600-000000"
                  className="profile-input"
                />
                <span className="profile-hint">
                  Format recommandé : standard international (ex : +212 600-000000 ou +33 600000000).
                </span>
              </div>
            </div>

            <div className="profile-actions">
              <button type="submit" disabled={loading} className="profile-btn">
                {loading ? 'Enregistrement...' : 'Enregistrer les modifications'}
              </button>

              <button
                type="button"
                onClick={handleResetForm}
                disabled={loading}
                className="profile-btn profile-btn-outline"
              >
                <RotateCcw size={14} />
                <span>Réinitialiser</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* ==================== Onglet 2 : Sécurité & mot de passe ==================== */}
      {activeTab === 'security' && (
        <section className="profile-panel">
          <div className="profile-panel-head">
            <h2>Sécurité & changement de mot de passe</h2>
            <p>Configurez un mot de passe robuste conforme aux recommandations OWASP ASVS v4.0.</p>
          </div>

          <div className="profile-alert profile-alert-info">
            <Shield size={18} />
            <div>
              <strong>Révocation atomique des sessions</strong>
              Par mesure de protection stricte, la mise à jour de votre mot de passe invalide instantanément tous les refresh tokens existants et termine les sessions ouvertes sur vos autres navigateurs.
            </div>
          </div>

          {passwordSuccess && (
            <div className="profile-alert profile-alert-success" role="status">
              <CheckCircle size={18} />
              <span>{passwordSuccess}</span>
            </div>
          )}

          {passwordError && (
            <div className="profile-alert profile-alert-error" role="alert">
              <AlertCircle size={18} />
              <span>{passwordError.message || 'Une erreur est survenue lors de la mise à jour du mot de passe.'}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="profile-form">
            <PasswordField
              id="profile-current-password"
              label="Mot de passe actuel"
              value={passwordForm.currentPassword}
              onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
              visible={showCurrentPassword}
              onToggle={() => setShowCurrentPassword(!showCurrentPassword)}
              placeholder="••••••••••••"
            />

            <PasswordField
              id="profile-new-password"
              label="Nouveau mot de passe (12 à 64 caractères)"
              value={passwordForm.newPassword}
              onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
              visible={showNewPassword}
              onToggle={() => setShowNewPassword(!showNewPassword)}
              placeholder="••••••••••••"
              maxLength={64}
            >
              {newPwd && (
                <div className="profile-strength">
                  <div className="profile-strength-head">
                    <span>Niveau de sécurité :</span>
                    <span className="profile-strength-label" style={{ color: strengthMeta.color }}>
                      {strengthMeta.label}
                    </span>
                  </div>

                  <div className="profile-strength-bar">
                    <div
                      className="profile-strength-fill"
                      style={{ width: `${strengthMeta.percent}%`, backgroundColor: strengthMeta.color }}
                    />
                  </div>

                  <div className="profile-rules">
                    {passwordRules.map((rule) => (
                      <div key={rule.label} className={`profile-rule ${rule.ok ? 'ok' : ''}`}>
                        {rule.ok ? <Check size={14} /> : <X size={14} />}
                        {rule.label}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </PasswordField>

            <PasswordField
              id="confirmNewPassword"
              label="Confirmer le nouveau mot de passe"
              value={passwordForm.confirmNewPassword}
              onChange={(e) => setPasswordForm({ ...passwordForm, confirmNewPassword: e.target.value })}
              visible={showConfirmPassword}
              onToggle={() => setShowConfirmPassword(!showConfirmPassword)}
              placeholder="••••••••••••"
              maxLength={64}
            >
              {passwordForm.confirmNewPassword && (
                passwordForm.newPassword === passwordForm.confirmNewPassword ? (
                  <div className="profile-match ok">
                    <Check size={14} />
                    <span>Les mots de passe correspondent parfaitement</span>
                  </div>
                ) : (
                  <div className="profile-match ko">
                    <X size={14} />
                    <span>Les mots de passe ne correspondent pas</span>
                  </div>
                )
              )}
            </PasswordField>

            <div className="profile-actions">
              <button
                type="submit"
                disabled={loading || (passwordForm.newPassword && !passwordStatus.isValid)}
                className="profile-btn"
              >
                {loading ? 'Mise à jour en cours...' : 'Mettre à jour le mot de passe'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* ==================== Onglet 3 : Suppression du compte ==================== */}
      {activeTab === 'danger' && (
        <section className="profile-panel profile-panel-danger">
          <div className="profile-panel-head">
            <h2 className="danger">Suppression définitive du compte (droit à l'oubli / RGPD)</h2>
            <p>Vous pouvez demander l'effacement irréversible et immédiat de votre compte et de toutes vos informations personnelles.</p>
          </div>

          <div className="profile-alert profile-alert-warning">
            <AlertTriangle size={18} />
            <div>
              <strong>Action irréversible et immédiate</strong>
              Une fois votre compte supprimé, il sera impossible de récupérer vos données personnelles, historiques de commandes ou préférences. Vous devrez vous réinscrire si vous souhaitez utiliser à nouveau la plateforme.
            </div>
          </div>

          <div className="profile-form">
            <label className="profile-check">
              <input
                type="checkbox"
                checked={confirmDeleteCheck}
                onChange={(e) => setConfirmDeleteCheck(e.target.checked)}
              />
              <span>Je confirme vouloir supprimer définitivement mon compte et l'ensemble de mes données.</span>
            </label>

            <div className="profile-actions">
              <button
                type="button"
                onClick={() => setShowDeleteModal(true)}
                disabled={!confirmDeleteCheck}
                className="profile-btn profile-btn-danger"
              >
                <Trash2 size={16} />
                <span>Supprimer mon compte</span>
              </button>
            </div>
          </div>

          {/* Fenêtre de confirmation */}
          {showDeleteModal && (
            <div className="profile-modal-backdrop">
              <div className="profile-modal" role="dialog" aria-modal="true" aria-labelledby="profile-delete-title">
                <div className="profile-modal-head">
                  <div className="profile-modal-icon">
                    <AlertTriangle size={22} />
                  </div>
                  <div>
                    <h3 id="profile-delete-title">Confirmation requise</h3>
                    <span>Protocole de sécurité RGPD — ré-authentification</span>
                  </div>
                </div>

                <p>
                  Par mesure de sécurité anti-usurpation, veuillez saisir votre mot de passe pour autoriser la destruction définitive de votre compte :
                </p>

                {deleteError && (
                  <div className="profile-alert profile-alert-error" role="alert">
                    <AlertCircle size={16} />
                    <span>{deleteError.message || 'Mot de passe invalide. Impossible de supprimer le compte.'}</span>
                  </div>
                )}

                <PasswordField
                  id="profile-delete-password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  visible={showDeletePassword}
                  onToggle={() => setShowDeletePassword(!showDeletePassword)}
                  placeholder="Saisissez votre mot de passe actuel"
                  required={false}
                />

                <div className="profile-modal-actions">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeleteModal(false);
                      setDeletePassword('');
                      setDeleteError(null);
                    }}
                    className="profile-btn profile-btn-outline"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteAccount}
                    disabled={loading || !deletePassword}
                    className="profile-btn profile-btn-danger"
                  >
                    {loading ? 'Suppression...' : 'Confirmer la suppression'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export default Profile;
