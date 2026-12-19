import { randomUUID } from 'expo-crypto';
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { useAccountSession } from '../account/AuthProvider';
import { AuthFailure } from '../account/auth-api';
import { getProduct } from '../catalog/catalog-api';
import { createPurchaseApi } from './purchase-api';
import { createPurchaseStore, type PurchaseStore } from './purchase-store';

type PurchaseSession = {
  store: PurchaseStore;
  revision: number;
  signedIn: boolean;
  orders: () => ReturnType<ReturnType<typeof createPurchaseApi>['orders']>;
  order: (id: string) => ReturnType<ReturnType<typeof createPurchaseApi>['order']>;
  cancel: (id: string) => ReturnType<ReturnType<typeof createPurchaseApi>['cancel']>;
};

const Context = createContext<PurchaseSession | null>(null);

export function PurchaseProvider({ children }: { children: ReactNode }) {
  const { manager, state } = useAccountSession();
  const revision = manager.sessionRevision();
  const owner = state.kind === 'signedIn' ? state.user.id : undefined;
  const session = useMemo<PurchaseSession>(() => {
    const api = createPurchaseApi();
    const signedIn = owner !== undefined;
    const isCurrent = () => signedIn && manager.sessionRevision() === revision;
    function authorized<T>(operation: (token: string) => Promise<T>, retry = true) {
      return isCurrent() ? manager.authorized(operation, retry) : Promise.reject(new AuthFailure(401));
    }
    const store = createPurchaseStore({
      cart: () => authorized(api.cart),
      setQuantity: (id, quantity) => authorized(token => api.setQuantity(token, id, quantity), false),
      remove: id => authorized(token => api.remove(token, id), false),
      product: getProduct,
      create: (address, key) => authorized(token => api.create(token, address, key), false),
    }, isCurrent, randomUUID);
    return {
      signedIn, revision, store,
      orders: () => authorized(api.orders),
      order: id => authorized(token => api.order(token, id)),
      cancel: id => authorized(token => api.cancel(token, id), false),
    };
  }, [manager, revision, owner]);

  useEffect(() => { void manager.restore(); }, [manager]);
  return <Context.Provider value={session}>{children}</Context.Provider>;
}

export function useOptionalPurchase() { return useContext(Context); }

export function usePurchase() {
  const session = useOptionalPurchase();
  if (!session) throw new Error('PurchaseProvider manquant.');
  return { ...session, data: useSyncExternalStore(session.store.subscribe, session.store.snapshot, session.store.snapshot) };
}
