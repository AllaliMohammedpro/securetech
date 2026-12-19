import { useCallback, useEffect, useRef, useState } from 'react';
import { type Filters, catalogErrorMessage, getProducts } from './catalog-api';
import type { Product, ProductPage } from './contracts';

type PageMode = 'initial' | 'refresh' | 'more';
type PageState = {
  products: Product[];
  nextCursor: string | null;
  seenCursors: ReadonlySet<string>;
  repeatedCursor: boolean;
};
type CatalogState = PageState & {
  pending: PageMode | null;
  error: string | null;
};

const emptyPage: PageState = {
  products: [],
  nextCursor: null,
  seenCursors: new Set(),
  repeatedCursor: false,
};

export function combinePages(previous: PageState, incoming: ProductPage): PageState {
  const products = new Map(previous.products.map((product) => [product.id, product]));
  for (const product of incoming.products) {
    products.set(product.id, product);
  }

  const seenCursors = new Set(previous.seenCursors);
  const cursor = incoming.nextCursor;
  const repeatedCursor = cursor !== null && seenCursors.has(cursor);
  if (cursor !== null) {
    seenCursors.add(cursor);
  }
  return {
    products: [...products.values()],
    nextCursor: repeatedCursor ? null : cursor,
    seenCursors,
    repeatedCursor,
  };
}

export function useCatalog(filters: Filters, limit = 12) {
  const [state, setState] = useState<CatalogState>({ ...emptyPage, pending: 'initial', error: null });
  const inFlight = useRef<AbortController | null>(null);
  const requestedCursor = useRef<string | undefined>(undefined);

  const load = useCallback((mode: PageMode, cursor?: string) => {
    if (mode === 'more' && (inFlight.current || requestedCursor.current === cursor)) {
      return;
    }
    requestedCursor.current = mode === 'more' ? cursor : undefined;
    inFlight.current?.abort();
    const request = new AbortController();
    inFlight.current = request;
    setState((current) => ({
      ...(mode === 'initial' ? emptyPage : current),
      pending: mode,
      error: null,
    }));

    void getProducts(filters, limit, cursor, request.signal)
      .then((response) => {
        if (!request.signal.aborted) {
          setState((current) => ({
            ...combinePages(mode === 'more' ? current : emptyPage, response),
            pending: null,
            error: null,
          }));
        }
      })
      .catch((error: unknown) => {
        if (!request.signal.aborted) {
          requestedCursor.current = undefined;
          setState((current) => ({ ...current, pending: null, error: catalogErrorMessage(error) }));
        }
      })
      .finally(() => {
        if (inFlight.current === request) {
          inFlight.current = null;
        }
      });
  }, [filters, limit]);

  useEffect(() => {
    load('initial');
    return () => inFlight.current?.abort();
  }, [load]);

  return {
    ...state,
    refresh: () => load('refresh'),
    loadMore: () => {
      if (state.nextCursor !== null) {
        load('more', state.nextCursor);
      }
    },
  };
}

export function useResource<T>(loader: (signal: AbortSignal) => Promise<T>, errorMessage = catalogErrorMessage) {
  const [state, setState] = useState<{
    loader: typeof loader;
    attempt: number;
    data: T | null;
    error: string | null;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    void loader(request.signal).then(
      (data) => {
        if (!request.signal.aborted) {
          setState({ loader, attempt, data, error: null });
        }
      },
      (error: unknown) => {
        if (!request.signal.aborted) {
          setState({ loader, attempt, data: null, error: errorMessage(error) });
        }
      },
    );
    return () => request.abort();
  }, [loader, attempt, errorMessage]);

  const reload = useCallback(() => setAttempt((previous) => previous + 1), []);
  const current = state?.loader === loader ? state : null;
  const loading = current?.attempt !== attempt;
  return {
    data: current?.data ?? null,
    loading,
    error: !loading ? current?.error ?? null : null,
    reload,
  };
}
