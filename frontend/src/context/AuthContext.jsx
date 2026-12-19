import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getAccessToken, logoutSession, refreshSession, submitAuthentication } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const logout = useCallback(async () => {
    setUser(null);
    try {
      await logoutSession();
    } catch {
      // La session locale est déjà fermée.
    }
  }, []);

  useEffect(() => {
    let active = true;
    const handleExpired = () => setUser(null);
    window.addEventListener('auth:expired', handleExpired);

    void refreshSession()
      .then((data) => {
        if (active && data.accessToken === getAccessToken()) {
          setUser(data.user);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      window.removeEventListener('auth:expired', handleExpired);
    };
  }, []);

  async function authenticate(path, payload) {
    const data = await submitAuthentication(path, payload);
    if (data.accessToken && data.accessToken === getAccessToken()) {
      setUser(data.user);
    }
    return data.user;
  }

  const value = {
    user,
    isAuthenticated: user !== null,
    isLoading,
    login: (credentials) => authenticate('/auth/login', credentials),
    register: (userData) => authenticate('/auth/register', userData),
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
