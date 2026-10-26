import React, { useState, useEffect } from 'react';
import { Users, Shield, UserCheck, UserX, AlertCircle, CheckCircle, Search, RefreshCw, Edit3, Key, AlertTriangle, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';

/**
 * Console d'administration RBAC (Phase 5).
 * - Gestion des privilèges d'accès et des statuts des comptes
 * - Protection atomique du dernier administrateur (invariante de sécurité)
 * - Filtrage multicritères et recherche dynamique
 * - Modal d'attribution de rôle sécurisée
 */
export const UsersManagement = () => {
  const { user: currentAdmin } = useAuth();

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

  const fetchUsers = async () => {
    try {
      setLoading(true);
      setError(null);
      const params = {};
      if (roleFilter) params.role = roleFilter;
      if (statusFilter) params.status = statusFilter;
      params.limit = 50;

      const res = await api.get('/admin/users', { params });
      setUsers(res.data.users || []);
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
    <div className="animate-fade-in-up" style={{ maxWidth: '1120px', margin: '30px auto', padding: '0 20px' }}>
      {/* Header */}
      <div className="glass-card" style={{ padding: '30px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
            <div style={{
              width: '54px',
              height: '54px',
              borderRadius: '16px',
              background: 'linear-gradient(135deg, #f43f5e 0%, #fb7185 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 24px rgba(244, 63, 94, 0.45)'
            }}>
              <Shield size={28} color="#ffffff" />
            </div>
            <div>
              <h1 style={{ fontSize: '1.5rem', fontWeight: 800, letterSpacing: '-0.02em', marginBottom: '4px' }}>
                Console d'Administration des Utilisateurs
              </h1>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                Contrôle des privilèges RBAC, statuts de compte et audit conforme OWASP
              </p>
            </div>
          </div>

          <button
            onClick={fetchUsers}
            disabled={loading}
            className="btn-secondary"
            style={{ padding: '9px 18px', fontSize: '0.85rem' }}
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            Actualiser
          </button>
        </div>

        {/* Protection dernier admin banner */}
        <div style={{
          marginTop: '22px',
          padding: '12px 18px',
          borderRadius: 'var(--radius-sm)',
          background: 'rgba(56, 189, 248, 0.08)',
          border: '1px solid rgba(56, 189, 248, 0.2)',
          fontSize: '0.825rem',
          color: 'var(--accent-cyan)',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <Key size={18} style={{ flexShrink: 0 }} />
          <span>
            <strong>Invariante de résilience AppSec :</strong> Le système empêche atomiquement la rétrogradation ou suspension du dernier administrateur actif ({activeAdminCount} admin(s) actuellement actif(s)).
          </span>
        </div>
      </div>

      {/* Notifications */}
      {success && (
        <div className="alert alert-success animate-fade-in-up">
          <CheckCircle size={18} />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div className="alert alert-error animate-fade-in-up">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <div style={{ fontWeight: 600 }}>{error.message}</div>
            {error.correlationId && (
              <div style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', marginTop: '4px', opacity: 0.8 }}>
                ID Corrélation : {error.correlationId}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="glass-card" style={{ padding: '16px 20px', marginBottom: '22px', display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
          <input
            type="text"
            placeholder="Rechercher par nom, prénom ou email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="form-input"
            style={{ paddingLeft: '38px', fontSize: '0.875rem' }}
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="form-input"
          style={{ width: 'auto', minWidth: '170px', fontSize: '0.875rem', cursor: 'pointer' }}
        >
          <option value="">Tous les rôles</option>
          <option value="ROLE_ADMIN">Administrateurs (ROLE_ADMIN)</option>
          <option value="ROLE_CLIENT">Clients (ROLE_CLIENT)</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="form-input"
          style={{ width: 'auto', minWidth: '150px', fontSize: '0.875rem', cursor: 'pointer' }}
        >
          <option value="">Tous les statuts</option>
          <option value="ACTIVE">Actif</option>
          <option value="SUSPENDED">Suspendu</option>
          <option value="DISABLED">Désactivé</option>
        </select>
      </div>

      {/* Users Table */}
      <div className="glass-card" style={{ padding: '0', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.875rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-subtle)', background: 'rgba(0, 0, 0, 0.25)' }}>
              <th style={{ padding: '16px 22px', fontWeight: 600, color: 'var(--text-muted)' }}>Utilisateur</th>
              <th style={{ padding: '16px 22px', fontWeight: 600, color: 'var(--text-muted)' }}>Email</th>
              <th style={{ padding: '16px 22px', fontWeight: 600, color: 'var(--text-muted)' }}>Téléphone</th>
              <th style={{ padding: '16px 22px', fontWeight: 600, color: 'var(--text-muted)' }}>Rôle</th>
              <th style={{ padding: '16px 22px', fontWeight: 600, color: 'var(--text-muted)' }}>Statut</th>
              <th style={{ padding: '16px 22px', fontWeight: 600, color: 'var(--text-muted)', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  {loading ? 'Chargement des utilisateurs...' : 'Aucun utilisateur correspondant trouvé.'}
                </td>
              </tr>
            ) : (
              filteredUsers.map((u) => {
                const isTargetLastAdmin = u.role === 'ROLE_ADMIN' && activeAdminCount <= 1;

                return (
                  <tr key={u.id} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.04)', transition: 'background 0.15s' }}>
                    <td style={{ padding: '16px 22px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                        <div style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '10px',
                          background: u.role === 'ROLE_ADMIN'
                            ? 'linear-gradient(135deg, #f43f5e 0%, #fb7185 100%)'
                            : 'linear-gradient(135deg, #0284c7 0%, #38bdf8 100%)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: '0.85rem',
                          color: '#fff'
                        }}>
                          {u.firstName ? u.firstName.charAt(0).toUpperCase() : 'U'}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600 }}>{u.firstName} {u.lastName}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
                            ID: {u.id.substring(0, 8)}...
                          </div>
                        </div>
                      </div>
                    </td>

                    <td style={{ padding: '16px 22px', color: 'var(--text-muted)' }}>
                      {u.email}
                    </td>

                    <td style={{ padding: '16px 22px', color: 'var(--text-muted)' }}>
                      {u.phoneNumber || '—'}
                    </td>

                    <td style={{ padding: '16px 22px' }}>
                      <span className={`badge-role ${u.role === 'ROLE_ADMIN' ? 'badge-role-admin' : 'badge-role-client'}`}>
                        {u.role === 'ROLE_ADMIN' ? 'ADMIN' : 'CLIENT'}
                      </span>
                    </td>

                    <td style={{ padding: '16px 22px' }}>
                      <span style={{
                        padding: '3px 9px',
                        borderRadius: '6px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        background: u.status === 'ACTIVE' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                        color: u.status === 'ACTIVE' ? '#34d399' : '#fbbf24',
                        border: `1px solid ${u.status === 'ACTIVE' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`
                      }}>
                        {u.status}
                      </span>
                    </td>

                    <td style={{ padding: '16px 22px', textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                        {/* Bouton Modifier Rôle */}
                        <button
                          onClick={() => {
                            setSelectedUser(u);
                            setTargetRole(u.role);
                            setModalError(null);
                          }}
                          className="btn-secondary"
                          style={{ padding: '6px 12px', fontSize: '0.775rem' }}
                          title="Modifier le rôle RBAC"
                        >
                          <Edit3 size={13} />
                          Rôle
                        </button>

                        {/* Bouton Toggle Statut */}
                        <button
                          onClick={() => setStatusModalUser(u)}
                          disabled={isTargetLastAdmin && u.status === 'ACTIVE'}
                          className={u.status === 'ACTIVE' ? 'btn-danger' : 'btn-secondary'}
                          style={{
                            padding: '6px 12px',
                            fontSize: '0.775rem',
                            opacity: (isTargetLastAdmin && u.status === 'ACTIVE') ? 0.4 : 1,
                            cursor: (isTargetLastAdmin && u.status === 'ACTIVE') ? 'not-allowed' : 'pointer'
                          }}
                          title={(isTargetLastAdmin && u.status === 'ACTIVE') ? 'Impossible de suspendre le dernier admin' : undefined}
                        >
                          {u.status === 'ACTIVE' ? <UserX size={13} /> : <UserCheck size={13} />}
                          {u.status === 'ACTIVE' ? 'Suspendre' : 'Activer'}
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

      {/* Modal Changement de Rôle */}
      {selectedUser && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.8)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div className="glass-card animate-scale-in" style={{ maxWidth: '440px', width: '100%', padding: '30px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800 }}>
                Modifier le Rôle RBAC
              </h3>
              <button
                onClick={() => setSelectedUser(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '20px', lineHeight: '1.5' }}>
              Utilisateur cible : <strong style={{ color: 'var(--text-main)' }}>{selectedUser.email}</strong>
            </p>

            {modalError && (
              <div className="alert alert-error" style={{ marginBottom: '18px' }}>
                <AlertCircle size={16} />
                <span>{modalError.message}</span>
              </div>
            )}

            <div style={{ marginBottom: '24px' }}>
              <label className="form-label">Attribuer le rôle :</label>
              <select
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="form-input"
              >
                <option value="ROLE_CLIENT">Client standard (ROLE_CLIENT)</option>
                <option value="ROLE_ADMIN">Administrateur (ROLE_ADMIN)</option>
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                onClick={() => setSelectedUser(null)}
                className="btn-secondary"
                style={{ padding: '8px 16px', fontSize: '0.85rem' }}
              >
                Annuler
              </button>
              <button
                onClick={handleUpdateRole}
                disabled={modalLoading}
                className="btn-primary"
                style={{ padding: '8px 20px', fontSize: '0.85rem' }}
              >
                {modalLoading ? 'Modification...' : 'Confirmer le rôle'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Changement Statut */}
      {statusModalUser && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.8)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div className="glass-card animate-scale-in" style={{ maxWidth: '440px', width: '100%', padding: '30px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <div style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: statusModalUser.status === 'ACTIVE' ? 'rgba(244, 63, 94, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: statusModalUser.status === 'ACTIVE' ? '#fb7185' : '#34d399'
              }}>
                <AlertTriangle size={22} />
              </div>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800 }}>
                {statusModalUser.status === 'ACTIVE' ? 'Suspendre le compte ?' : 'Réactiver le compte ?'}
              </h3>
            </div>

            <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '22px', lineHeight: '1.6' }}>
              Êtes-vous certain de vouloir modifier le statut de l'utilisateur <strong style={{ color: 'var(--text-main)' }}>{statusModalUser.email}</strong> ?
              {statusModalUser.status === 'ACTIVE'
                ? " Une fois suspendu, l'utilisateur ne pourra plus s'authentifier ni rafraîchir son jeton de session."
                : " Le compte sera réactivé et l'utilisateur retrouvera ses accès."}
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                onClick={() => setStatusModalUser(null)}
                className="btn-secondary"
                style={{ padding: '8px 16px', fontSize: '0.85rem' }}
              >
                Annuler
              </button>
              <button
                onClick={handleToggleStatus}
                disabled={statusModalLoading}
                className={statusModalUser.status === 'ACTIVE' ? 'btn-danger' : 'btn-primary'}
                style={{ padding: '8px 20px', fontSize: '0.85rem' }}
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
