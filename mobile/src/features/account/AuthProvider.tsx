import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createAuthApi } from './auth-api';
import { createSessionManager, type SessionManager } from './session';

const AuthContext = createContext<SessionManager | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [manager] = useState(() => createSessionManager(createAuthApi(
    __DEV__ ? process.env.EXPO_PUBLIC_AUTH_API_ORIGIN || process.env.EXPO_PUBLIC_HTTPS_PROBE_URL
      : process.env.EXPO_PUBLIC_AUTH_API_ORIGIN,
  )));
  return <AuthContext.Provider value={manager}>{children}</AuthContext.Provider>;
}

export function useAccountSession() {
  const manager = useContext(AuthContext);
  if (!manager) throw new Error('AuthProvider manquant.');
  return { manager, state: useSyncExternalStore(manager.subscribe, manager.state, manager.state) };
}
