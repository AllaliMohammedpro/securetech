import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api, { setAccessToken, clearAccessToken } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Déconnexion propre
  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignorer l'erreur côté serveur pour garantir la déconnexion locale
    } finally {
      clearAccessToken();
      setUser(null);
      setIsAuthenticated(false);
    }
  }, []);

  // Renouvellement silencieux de session au chargement initial de l'application
  const initAuth = useCallback(async () => {
    try {
      const response = await api.post('/auth/refresh');
      if (response.data && response.data.accessToken) {
        setAccessToken(response.data.accessToken);
        setUser(response.data.user);
        setIsAuthenticated(true);
      }
    } catch {
      // L'utilisateur n'a pas de session active valide, état non authentifié normal
      clearAccessToken();
      setUser(null);
      setIsAuthenticated(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    initAuth();

    // Écoute de l'événement d'expiration de session émis par l'intercepteur Axios
    const handleExpired = () => {
      logout();
    };

    window.addEventListener('auth:expired', handleExpired);
    return () => window.removeEventListener('auth:expired', handleExpired);
  }, [initAuth, logout]);

  // Connexion
  const login = async (credentials) => {
    const response = await api.post('/auth/login', credentials);
    const { accessToken, user: userData } = response.data;
    setAccessToken(accessToken);
    setUser(userData);
    setIsAuthenticated(true);
    return userData;
  };

  // Inscription
  const register = async (userData) => {
    const response = await api.post('/auth/register', userData);
    const { accessToken, user: registeredUser } = response.data;
    setAccessToken(accessToken);
    setUser(registeredUser);
    setIsAuthenticated(true);
    return registeredUser;
  };

  const value = {
    user,
    isAuthenticated,
    isLoading,
    login,
    register,
    logout,
    isAdmin: user?.role === 'ROLE_ADMIN',
    isClient: user?.role === 'ROLE_CLIENT',
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth doit être utilisé au sein d\'un AuthProvider');
  }
  return context;
};
