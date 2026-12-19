import React, { useState, useEffect } from 'react';
import { UserCheck, UserX, AlertCircle, CheckCircle, Search, RefreshCw, Edit3, Key, AlertTriangle, X, Trash2 } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import '../users/profile.css';
import './admin-users.css';

/**
 * Console d'administration RBAC (Phase 5).
 * - Gestion des privilèges d'accès et des statuts des comptes
 * - Protection atomique du dernier administrateur (invariante de sécurité)
 * - Filtrage multicritères et recherche dynamique
 * - Modal d'attribution de rôle sécurisée
 * Design : même charte que le reste du site (blanc, noir, majuscules).
 */
export const UsersManagement = () => {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Filters
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Role Modal state
  const [selectedUser, setSelectedUser] = useState(null);
  const [targetRole, setTargetRole] = useState('ROLE_CLIENT');
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState(null);

  // Status Confirmation Modal state
  const [statusModalUser, setStatusModalUser] = useState(null);
  const [statusModalLoading, setStatusModalLoading] = useState(false);

  // Delete Confirmation Modal state
  const [deleteModalUser, setDeleteModalUser] = useState(null);
  const [deleteModalLoading, setDeleteModalLoading] = useState(false);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      setError(null);
      const params = {};
      if (roleFilter) params.role = roleFilter;
      if (statusFilter) params.status = statusFilter;
      params.limit = 50;

      const res = await api.get('/admin/users', { params });
      setUsers((res.data.users || []).filter((u) => u.status !== 'DELETED'));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [roleFilter, statusFilter]);

  const handleUpdateRole = async () => {
    if (!selectedUser) return;
    setModalLoading(true);
    setModalError(null);

    try {
      await api.patch(`/admin/users/${selectedUser.id}/role`, {
        role: targetRole,
      });
      setSuccess(`Le rôle de l'utilisateur ${selectedUser.email} a été mis à jour avec succès.`);
      setSelectedUser(null);
      fetchUsers();
    } catch (err) {
      setModalError(err);
    } finally {
      setModalLoading(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!statusModalUser) return;
    const newStatus = statusModalUser.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';

    try {
      setStatusModalLoading(true);
      setError(null);
      await api.patch(`/admin/users/${statusModalUser.id}/status`, {
        status: newStatus,
      });
      setSuccess(`Statut de ${statusModalUser.email} mis à jour en [${newStatus}].`);
      setStatusModalUser(null);
      fetchUsers();
    } catch (err) {
      setError(err);
    } finally {
      setStatusModalLoading(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteModalUser) return;
    try {
      setDeleteModalLoading(true);
      setError(null);
      await api.delete(`/admin/users/${deleteModalUser.id}`);
      setSuccess(`Le compte ${deleteModalUser.email} a été supprimé.`);
      setDeleteModalUser(null);
      fetchUsers();
    } catch (err) {
      setError(err);
      setDeleteModalUser(null);
    } finally {
      setDeleteModalLoading(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (u.firstName && u.firstName.toLowerCase().includes(q)) ||
      (u.lastName && u.lastName.toLowerCase().includes(q)) ||
      (u.email && u.email.toLowerCase().includes(q))
    );
  });

  const activeAdminCount = users.filter((u) => u.role === 'ROLE_ADMIN' && u.status === 'ACTIVE').length;

  return (
    <div className="users-page">
      {/* En-tête */}
      <div className="users-header">
        <header className="profile-header">
          <p className="profile-eyebrow">Administration</p>
          <h1>Gestion des utilisateurs</h1>
          <p>Contrôle des privilèges RBAC, statuts de compte et audit conforme OWASP.</p>
        </header>

        <button
          type="button"
          onClick={fetchUsers}
          disabled={loading}
          className="profile-btn profile-btn-outline"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          <span>Actualiser</span>
        </button>
      </div>

      {/* Protection du dernier admin */}
      <div className="profile-alert profile-alert-info">
        <Key size={18} />
        <div>
          <strong>Invariante de résilience AppSec</strong>
          Le système empêche atomiquement la rétrogradation ou la suspension du dernier administrateur actif ({activeAdminCount} admin(s) actuellement actif(s)).
        </div>
      </div>

      {/* Notifications */}
      {success && (
        <div className="profile-alert profile-alert-success" role="status">
          <CheckCircle size={18} />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div className="profile-alert profile-alert-error" role="alert">
          <AlertCircle size={18} />
          <span>{error.message}</span>
        </div>
      )}

      {/* Recherche et filtres */}
      <div className="users-toolbar">
        <div className="users-search">
          <Search size={16} />
          <input
            type="text"
            placeholder="Rechercher par nom, prénom ou email..."
            aria-label="Rechercher un utilisateur"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="profile-input"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          aria-label="Filtrer par rôle"
          className="profile-input"
        >
          <option value="">Tous les rôles</option>
          <option value="ROLE_ADMIN">Administrateurs (ROLE_ADMIN)</option>
          <option value="ROLE_CLIENT">Clients (ROLE_CLIENT)</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filtrer par statut"
          className="profile-input"
        >
          <option value="">Tous les statuts</option>
          <option value="ACTIVE">Actif</option>
          <option value="SUSPENDED">Suspendu</option>
          <option value="DISABLED">Désactivé</option>
        </select>
      </div>

      <p className="users-count">{filteredUsers.length} utilisateur(s)</p>

      {/* Tableau des utilisateurs */}
      <div className="users-table-wrap">
        <table className="users-table">
          <thead>
            <tr>
              <th>Utilisateur</th>
              <th>Email</th>
              <th>Téléphone</th>
              <th>Rôle</th>
              <th>Statut</th>
              <th className="users-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={6} className="users-empty">
                  {loading ? 'Chargement des utilisateurs...' : 'Aucun utilisateur correspondant trouvé.'}
                </td>
              </tr>
            ) : (
              filteredUsers.map((u) => {
                const isAdmin = u.role === 'ROLE_ADMIN';
                const isTargetLastAdmin = isAdmin && activeAdminCount <= 1;
                const isActive = u.status === 'ACTIVE';
                const blocked = isTargetLastAdmin && isActive;

                return (
                  <tr key={u.id}>
                    <td>
                      <div className="users-person">
                        <div className={`users-avatar ${isAdmin ? 'users-avatar-admin' : ''}`} aria-hidden="true">
                          {u.firstName ? u.firstName.charAt(0).toUpperCase() : 'U'}
                        </div>
                        <div>
                          <div className="users-name">{u.firstName} {u.lastName}</div>
                          <div className="users-id">ID : {u.id.substring(0, 8)}...</div>
                        </div>
                      </div>
                    </td>

                    <td className="users-muted">{u.email}</td>

                    <td className="users-muted">{u.phoneNumber || '—'}</td>

                    <td>
                      <span className={`profile-badge ${isAdmin ? 'profile-badge-solid' : ''}`}>
                        {isAdmin ? 'Admin' : 'Client'}
                      </span>
                    </td>

                    <td>
                      <span className={`profile-badge ${isActive ? 'users-status-active' : 'users-status-off'}`}>
                        {u.status}
                      </span>
                    </td>

                    <td>
                      <div className="users-actions">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUser(u);
                            setTargetRole(u.role);
                            setModalError(null);
                          }}
                          className="profile-btn profile-btn-outline profile-btn-sm"
                          title="Modifier le rôle RBAC"
                        >
                          <Edit3 size={13} />
                          <span>Rôle</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setStatusModalUser(u)}
                          disabled={blocked}
                          className={`profile-btn profile-btn-sm ${isActive ? 'profile-btn-danger' : 'profile-btn-outline'}`}
                          title={blocked ? 'Impossible de suspendre le dernier admin' : undefined}
                        >
                          {isActive ? <UserX size={13} /> : <UserCheck size={13} />}
                          <span>{isActive ? 'Suspendre' : 'Activer'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteModalUser(u)}
                          disabled={blocked || u.id === currentUser?.id}
                          className="profile-btn profile-btn-danger profile-btn-sm"
                          title={u.id === currentUser?.id
                            ? 'Vous ne pouvez pas supprimer votre propre compte ici'
                            : (blocked ? 'Impossible de supprimer le dernier admin' : 'Supprimer le compte')}
                        >
                          <Trash2 size={13} />
                          <span>Supprimer</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Fenêtre : changement de rôle */}
      {selectedUser && (
        <div className="profile-modal-backdrop">
          <div className="profile-modal" role="dialog" aria-modal="true" aria-labelledby="users-role-title">
            <div className="profile-modal-title-row">
              <h3 id="users-role-title">Modifier le rôle RBAC</h3>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="profile-modal-close"
                aria-label="Fermer"
              >
                <X size={18} />
              </button>
            </div>

            <p>
              Utilisateur cible : <strong>{selectedUser.email}</strong>
            </p>

            {modalError && (
              <div className="profile-alert profile-alert-error" role="alert">
                <AlertCircle size={16} />
                <span>{modalError.message}</span>
              </div>
            )}

            <div className="profile-field">
              <label htmlFor="users-target-role" className="profile-label">Attribuer le rôle</label>
              <select
                id="users-target-role"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="profile-input"
              >
                <option value="ROLE_CLIENT">Client standard (ROLE_CLIENT)</option>
                <option value="ROLE_ADMIN">Administrateur (ROLE_ADMIN)</option>
              </select>
            </div>

            <div className="profile-modal-actions">
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="profile-btn profile-btn-outline"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleUpdateRole}
                disabled={modalLoading}
                className="profile-btn"
              >
                {modalLoading ? 'Modification...' : 'Confirmer le rôle'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fenêtre : suppression d'un compte */}
      {deleteModalUser && (
        <div className="profile-modal-backdrop">
          <div className="profile-modal" role="dialog" aria-modal="true" aria-labelledby="users-delete-title">
            <div className="profile-modal-head">
              <div className="profile-modal-icon">
                <Trash2 size={22} />
              </div>
              <h3 id="users-delete-title">Supprimer ce compte ?</h3>
            </div>

            <p>
              Le compte <strong>{deleteModalUser.email}</strong> sera supprimé : ses sessions sont fermées,
              ses données personnelles sont effacées et son adresse email redevient disponible. Cette action est définitive.
            </p>

            <div className="profile-modal-actions">
              <button
                type="button"
                onClick={() => setDeleteModalUser(null)}
                className="profile-btn profile-btn-outline"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleDeleteUser}
                disabled={deleteModalLoading}
                className="profile-btn profile-btn-danger"
              >
                {deleteModalLoading ? 'Suppression...' : 'Confirmer la suppression'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fenêtre : changement de statut */}
      {statusModalUser && (
        <div className="profile-modal-backdrop">
          <div className="profile-modal" role="dialog" aria-modal="true" aria-labelledby="users-status-title">
            <div className="profile-modal-head">
              <div className={`profile-modal-icon ${statusModalUser.status === 'ACTIVE' ? '' : 'profile-modal-icon-ok'}`}>
                <AlertTriangle size={22} />
              </div>
              <h3 id="users-status-title">
                {statusModalUser.status === 'ACTIVE' ? 'Suspendre le compte ?' : 'Réactiver le compte ?'}
              </h3>
            </div>

            <p>
              Êtes-vous certain de vouloir modifier le statut de l'utilisateur <strong>{statusModalUser.email}</strong> ?
              {statusModalUser.status === 'ACTIVE'
                ? " Une fois suspendu, l'utilisateur ne pourra plus s'authentifier ni rafraîchir son jeton de session."
                : " Le compte sera réactivé et l'utilisateur retrouvera ses accès."}
            </p>

            <div className="profile-modal-actions">
              <button
                type="button"
                onClick={() => setStatusModalUser(null)}
                className="profile-btn profile-btn-outline"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleToggleStatus}
                disabled={statusModalLoading}
                className={`profile-btn ${statusModalUser.status === 'ACTIVE' ? 'profile-btn-danger' : ''}`}
              >
                {statusModalLoading ? 'Action en cours...' : (statusModalUser.status === 'ACTIVE' ? 'Confirmer la suspension' : 'Confirmer la réactivation')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UsersManagement;
