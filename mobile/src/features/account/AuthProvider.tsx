import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from 'react';
import { configuredSessionOrigin, createAuthApi } from './auth-api';
import { createSessionManager, type SessionManager } from './session';

const AuthContext = createContext<SessionManager | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [manager] = useState(() => createSessionManager(createAuthApi(configuredSessionOrigin())));
  return <AuthContext.Provider value={manager}>{children}</AuthContext.Provider>;
}

export function useAccountSession() {
  const manager = useContext(AuthContext);
  if (!manager) throw new Error('AuthProvider manquant.');
  return { manager, state: useSyncExternalStore(manager.subscribe, manager.state, manager.state) };
}
