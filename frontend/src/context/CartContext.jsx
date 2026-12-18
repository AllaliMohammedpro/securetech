import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import cartApi from '../services/cartApi';
import productsApi from '../services/productsApi';

const CartContext = createContext(null);
const STORAGE_KEY = 'securetech_cart';

const readGuestCart = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    const parsed = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const productIdOf = (item) => String(item?.productId || item?.id || '');

export const CartProvider = ({ children }) => {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [cartItems, setCartItems] = useState(readGuestCart);
  const [toast, setToast] = useState(null);
  const [isCartLoading, setIsCartLoading] = useState(false);
  const productsById = useRef(new Map());
  const previousAuth = useRef(null);
  const authGeneration = useRef(0);

  const showToast = useCallback((title, message, type = 'success') => {
    setToast({ id: Date.now(), title, message, type });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  const rememberProduct = useCallback((product) => {
    const id = productIdOf(product);
    if (id) productsById.current.set(id, { ...product, id, productId: id });
  }, []);

  const hydrate = useCallback(async (response, shouldCommit = () => true) => {
    const rows = response?.items || [];
    const hydrated = await Promise.all(rows.map(async (row) => {
      const id = productIdOf(row);
      let product = productsById.current.get(id);
      if (!product) {
        try {
          product = await productsApi.getProductById(id);
          rememberProduct(product);
        } catch {
          product = { id, productId: id, name: `Produit ${id}`, price: 0, imageUrl: '' };
        }
      }
      return { ...product, id, productId: id, quantity: Number(row.quantity) || 1 };
    }));
    if (shouldCommit()) setCartItems(hydrated);
    return hydrated;
  }, [rememberProduct]);

  const refreshCart = useCallback(async () => {
    if (!isAuthenticated) return cartItems;
    return hydrate(await cartApi.getCart());
  }, [cartItems, hydrate, isAuthenticated]);

  useEffect(() => {
    if (authLoading || previousAuth.current === isAuthenticated) return;
    previousAuth.current = isAuthenticated;
    authGeneration.current += 1;
    const generation = authGeneration.current;

    if (!isAuthenticated) {
      setIsCartLoading(false);
      setCartItems(readGuestCart());
      return;
    }

    setIsCartLoading(true);
    const syncCart = async () => {
      const guestItems = readGuestCart();
      try {
        let serverCart = await cartApi.getCart();
        const serverQuantities = new Map((serverCart.items || []).map((item) => [item.productId, item.quantity]));

        for (const guestItem of guestItems) {
          const productId = productIdOf(guestItem);
          if (!productId) continue;
          rememberProduct(guestItem);
          await cartApi.setItem(productId, (serverQuantities.get(productId) || 0) + (Number(guestItem.quantity) || 1));
        }

        serverCart = guestItems.length ? await cartApi.getCart() : serverCart;
        await hydrate(serverCart, () => authGeneration.current === generation);
        if (authGeneration.current === generation) localStorage.removeItem(STORAGE_KEY);
      } catch (error) {
        if (authGeneration.current === generation) {
          setCartItems(guestItems);
          showToast('Panier non synchronisé', error.message || 'Réessayez après avoir vérifié la connexion.', 'error');
        }
      } finally {
        if (authGeneration.current === generation) setIsCartLoading(false);
      }
    };
    syncCart();
  }, [authLoading, hydrate, isAuthenticated, rememberProduct, showToast]);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cartItems)); } catch { /* stockage local indisponible */ }
    }
  }, [authLoading, cartItems, isAuthenticated]);

  const addToCart = useCallback(async (product, quantity = 1) => {
    const id = productIdOf(product);
    if (!id) return;
    rememberProduct(product);
    try {
      if (isAuthenticated) {
        const current = cartItems.find((item) => productIdOf(item) === id)?.quantity || 0;
        await hydrate(await cartApi.setItem(id, current + quantity));
      } else {
        setCartItems((items) => {
          const current = items.find((item) => productIdOf(item) === id);
          return current
            ? items.map((item) => productIdOf(item) === id ? { ...item, ...product, quantity: item.quantity + quantity } : item)
            : [...items, { ...product, id, productId: id, quantity }];
        });
      }
      showToast('Ajouté au panier', `${product.name} a été ajouté à votre panier.`);
    } catch (error) {
      showToast('Ajout impossible', error.message || 'Le panier n’a pas pu être mis à jour.', 'error');
    }
  }, [cartItems, hydrate, isAuthenticated, rememberProduct, showToast]);

  const setQuantity = useCallback(async (productId, quantity) => {
    if (!Number.isInteger(quantity) || quantity < 1) return;
    try {
      if (isAuthenticated) await hydrate(await cartApi.setItem(productId, quantity));
      else setCartItems((items) => items.map((item) => productIdOf(item) === productId ? { ...item, quantity } : item));
    } catch (error) {
      showToast('Modification impossible', error.message || 'La quantité n’a pas pu être modifiée.', 'error');
    }
  }, [hydrate, isAuthenticated, showToast]);

  const removeFromCart = useCallback(async (productId) => {
    try {
      if (isAuthenticated) await hydrate(await cartApi.removeItem(productId));
      else setCartItems((items) => items.filter((item) => productIdOf(item) !== productId));
    } catch (error) {
      showToast('Suppression impossible', error.message || 'L’article n’a pas pu être retiré.', 'error');
    }
  }, [hydrate, isAuthenticated, showToast]);

  const clearCart = useCallback(async () => {
    try {
      if (isAuthenticated) await hydrate(await cartApi.clearCart());
      else setCartItems([]);
    } catch (error) {
      showToast('Panier non vidé', error.message || 'Le panier n’a pas pu être vidé.', 'error');
    }
  }, [hydrate, isAuthenticated, showToast]);

  const cartCount = cartItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const cartTotal = cartItems.reduce((sum, item) => sum + ((Number(item.price) || 0) * (Number(item.quantity) || 0)), 0);

  return (
    <CartContext.Provider value={{
      cartItems, addToCart, setQuantity, removeFromCart, clearCart, refreshCart, isCartLoading,
      cartCount, cartTotal, toast, closeToast: () => setToast(null),
    }}>
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart doit être utilisé au sein d’un CartProvider');
  return context;
};

export default CartContext;
