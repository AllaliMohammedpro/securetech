import React, { useState, useEffect, useRef } from 'react';
import { Search, SlidersHorizontal, ArrowRight, ShieldCheck, Truck, RotateCcw, Headphones, X, Check, ChevronRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useNavigate, useSearchParams } from 'react-router-dom';
import productsApi from '../services/productsApi';
import { apiErrorMessage } from '../utils/format';
import ElectronicsHero from '../features/products/ElectronicsHero';
import CategoryTabs from '../features/products/CategoryTabs';
import ProductCard from '../features/products/ProductCard';
import '../features/products/products.css';

/**
 * Page d'Accueil & Dashboard — Style Officiel Adidas Website.
 * - Hero pleine largeur (Edge-to-Edge 100%) : l'image prend toute la section.
 * - Grille de produits 3 colonnes avec images prenant toute la zone carte (aspect-ratio 1/1).
 * - Spotlight des univers électroniques avec visuels pleine section.
 * - Palette monochrome : Noir, Blanc, Gris #ebedee, Rouge promo #e32b2b.
 */
const UNIVERS_KEYWORDS = {
  smartphones: ['smartphone', 'téléphone', 'phone'],
  ordinateurs: ['ordinateur', 'portable', 'laptop', 'computer'],
  imprimantes: ['imprimante', 'printer'],
};

export const Home = () => {
  const { isAuthenticated, user, isAdmin } = useAuth();
  const { toast, closeToast } = useCart();

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [brand, setBrand] = useState('');
  const [brands, setBrands] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  const catalogRef = useRef(null);

  useEffect(() => {
    productsApi.getBrands().then(setBrands).catch(() => setBrands([]));
  }, []);

  // Catégories (publiques) : le nom sert de valeur de filtre côté API
  useEffect(() => {
    productsApi
      .getCategories()
      .then((cats) => setCategories(cats.map((c) => ({ id: c.name, name: c.name }))))
      .catch(() => setCategories([]));
  }, []);

  const currentFilters = () => ({
    q: searchQuery,
    category: activeCategory === 'all' ? undefined : activeCategory,
    brand: brand || undefined,
    minPrice,
    maxPrice,
  });

  // Recherche et filtres : requêtes serveur (préfixe du nom, catégorie, fourchette de prix), avec anti-rebond
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const page = await productsApi.getProducts(currentFilters());
        if (!cancelled) {
          setProducts(page.products);
          setNextCursor(page.hasMore ? page.nextCursor : null);
        }
      } catch (err) {
        if (!cancelled) {
          setProducts([]);
          setNextCursor(null);
          setError(apiErrorMessage(err, 'Le catalogue est momentanément indisponible.'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategory, searchQuery, brand, minPrice, maxPrice]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await productsApi.getProducts({ ...currentFilters(), cursor: nextCursor });
      setProducts((prev) => [...prev, ...page.products]);
      setNextCursor(page.hasMore ? page.nextCursor : null);
    } catch (err) {
      setError(apiErrorMessage(err, 'Impossible de charger la suite du catalogue.'));
    } finally {
      setLoadingMore(false);
    }
  };

  const scrollToCatalog = () => {
    if (catalogRef.current) {
      catalogRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Les univers mis en avant pointent vers la catégorie dont le nom contient l'un des mots-clés (si elle existe)
  const handleSelectSpotlightCategory = (keywords) => {
    const match = categories.find((c) => keywords.some((k) => c.name.toLowerCase().includes(k)));
    if (match) setActiveCategory(match.id);
    scrollToCatalog();
  };

  // Liens de la barre de navigation (/?univers=smartphones) : la valeur est une clé d'une liste blanche,
  // jamais envoyée telle quelle à l'API.
  const univers = searchParams.get('univers');
  useEffect(() => {
    if (!univers) setActiveCategory('all'); // « Tout le high-tech » : retour à tous les produits
  }, [univers]);

  useEffect(() => {
    const keywords = UNIVERS_KEYWORDS[univers];
    if (!keywords || categories.length === 0) return;
    handleSelectSpotlightCategory(keywords);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [univers, categories]);

  const handleResetFilters = () => {
    setActiveCategory('all');
    setSearchQuery('');
    setMinPrice('');
    setMaxPrice('');
    setBrand('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', backgroundColor: '#ffffff', minHeight: '100vh', width: '100%' }}>
      
      {/* 1. Hero Showcase Pleine Largeur (L'image prend TOUTE la section sans marge) */}
      <ElectronicsHero
        onExploreClick={scrollToCatalog}
        onSelectProduct={(p) => navigate(`/products/${p.id}`)}
        featuredProduct={products[0]}
      />

      {/* 2. Section Spotlight Univers — Images prenant toute la zone (Style Adidas Categories) */}
      <section className="adidas-spotlight-section">
        <div className="adidas-spotlight-container">
          <div className="adidas-spotlight-header">
            <h2 className="adidas-spotlight-title">UNIVERS HIGH-TECH PHARES</h2>
            <span className="adidas-spotlight-subtitle">SÉLECTION D'ÉLITE MATÉRIEL HOMOLOGUÉ SECURETECH</span>
          </div>

          <div className="adidas-spotlight-grid">
            {/* Univers 1 : Smartphones */}
            <div
              className="adidas-spotlight-card"
              onClick={() => handleSelectSpotlightCategory(['smartphone', 'téléphone', 'phone'])}
              role="button"
              tabIndex={0}
            >
              <img
                src="https://images.unsplash.com/photo-1592899677977-9c10ca588bbd?auto=format&fit=crop&w=900&q=80"
                alt="Smartphones 5G"
                className="adidas-spotlight-img"
              />
              <div className="adidas-spotlight-overlay">
                <span className="adidas-spotlight-tag">ORIGINALS TECH</span>
                <h3 className="adidas-spotlight-card-title">SMARTPHONES 5G</h3>
                <p className="adidas-spotlight-desc">iPhone 16 Pro Max, Galaxy S25 Ultra, Pixel 9 Pro XL</p>
                <div className="adidas-spotlight-link">
                  <span>DÉCOUVRIR</span>
                  <ChevronRight size={16} />
                </div>
              </div>
            </div>

            {/* Univers 2 : Ordinateurs & Stations */}
            <div
              className="adidas-spotlight-card"
              onClick={() => handleSelectSpotlightCategory(['ordinateur', 'portable', 'laptop', 'computer'])}
              role="button"
              tabIndex={0}
            >
              <img
                src="https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=900&q=80"
                alt="Ordinateurs Portables"
                className="adidas-spotlight-img"
              />
              <div className="adidas-spotlight-overlay">
                <span className="adidas-spotlight-tag">PERFORMANCE PRO</span>
                <h3 className="adidas-spotlight-card-title">ORDINATEURS</h3>
                <p className="adidas-spotlight-desc">MacBook Pro 16" M4 Max, Dell XPS 16, ThinkPad X1</p>
                <div className="adidas-spotlight-link">
                  <span>DÉCOUVRIR</span>
                  <ChevronRight size={16} />
                </div>
              </div>
            </div>

            {/* Univers 3 : Imprimantes Professionnelles */}
            <div
              className="adidas-spotlight-card"
              onClick={() => handleSelectSpotlightCategory(['imprimante', 'printer'])}
              role="button"
              tabIndex={0}
            >
              <img
                src="https://images.unsplash.com/photo-1612815154858-60aa4c59eaa6?auto=format&fit=crop&w=900&q=80"
                alt="Imprimantes Laser"
                className="adidas-spotlight-img"
              />
              <div className="adidas-spotlight-overlay">
                <span className="adidas-spotlight-tag">BUREAUTIQUE HAUT RENDEMENT</span>
                <h3 className="adidas-spotlight-card-title">IMPRIMANTES</h3>
                <p className="adidas-spotlight-desc">HP LaserJet Pro, Canon MegaTank, Epson EcoTank</p>
                <div className="adidas-spotlight-link">
                  <span>DÉCOUVRIR</span>
                  <ChevronRight size={16} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Section Catalogue Principal (Conteneur aligné 1280px) */}
      <div className="container" style={{ maxWidth: '1280px', margin: '0 auto', padding: '32px 20px 60px 20px', width: '100%', boxSizing: 'border-box' }}>
        
        <div ref={catalogRef} style={{ scrollMarginTop: '80px' }}>
          
          {/* Navigation par Onglets de Catégories (Style Adidas) */}
          <CategoryTabs
            categories={categories}
            activeCategory={activeCategory}
            onSelectCategory={(catId) => setActiveCategory(catId)}
          />

          {/* Contrôles de Recherche et Tri */}
          <div className="adidas-controls">
            <div className="adidas-search-wrap">
              <Search className="adidas-search-icon" size={18} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="RECHERCHER PAR DÉBUT DE NOM (IPHONE, MACBOOK...)"
                maxLength={50}
                aria-label="Rechercher un produit"
                className="adidas-search-input"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#000000'
                  }}
                  aria-label="Effacer recherche"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <div className="adidas-sort-wrap">
              <select
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                aria-label="Filtrer par marque"
                className="adidas-sort-select"
              >
                <option value="">TOUTES LES MARQUES</option>
                {brands.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>
            <div className="adidas-sort-wrap">
              <span style={{ fontSize: '0.75rem', fontWeight: 800, letterSpacing: '1px', textTransform: 'uppercase', color: '#000000', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <SlidersHorizontal size={14} />
                PRIX (MAD) :
              </span>
              <input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="MIN"
                aria-label="Prix minimum"
                className="adidas-sort-select"
                style={{ width: '90px' }}
              />
              <input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="MAX"
                aria-label="Prix maximum"
                className="adidas-sort-select"
                style={{ width: '90px' }}
              />
            </div>
          </div>

          {/* Grille de Produits Électroniques (L'image prend toute la boîte aspect 1/1) */}
          {loading ? (
            <div style={{ textAlign: 'center', padding: '80px 0', color: '#767677' }}>
              <div style={{
                width: '36px',
                height: '36px',
                border: '3px solid #ebedee',
                borderTopColor: '#000000',
                borderRadius: '50%',
                animation: 'spin 0.8s linear infinite',
                margin: '0 auto 16px auto'
              }} />
              <p style={{ fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1.5px', fontSize: '0.8125rem', color: '#000000' }}>
                CHARGEMENT DES PRODUITS...
              </p>
              <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            </div>
          ) : error ? (
            <div role="alert" style={{ backgroundColor: '#f5f5f5', padding: '48px 20px', textAlign: 'center', marginBottom: '40px' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 900, textTransform: 'uppercase', color: '#e32b2b', margin: '0 0 8px 0' }}>
                CATALOGUE INDISPONIBLE
              </h3>
              <p style={{ color: '#767677', fontSize: '0.875rem', margin: 0 }}>{error}</p>
            </div>
          ) : products.length > 0 ? (
            <div>
            <div className="adidas-products-grid">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
            {nextCursor && (
              <div style={{ textAlign: 'center', margin: '32px 0' }}>
                <button
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="adidas-btn-primary"
                  style={{ backgroundColor: '#000000', color: '#ffffff', borderColor: '#000000', display: 'inline-flex' }}
                >
                  <span>{loadingMore ? 'Chargement...' : 'Charger plus de produits'}</span>
                </button>
              </div>
            )}
            </div>
          ) : (
            <div style={{
              backgroundColor: '#f5f5f5',
              padding: '60px 20px',
              textAlign: 'center',
              marginBottom: '40px'
            }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 900, textTransform: 'uppercase', color: '#000000', margin: '0 0 8px 0' }}>
                AUCUN PRODUIT TROUVÉ
              </h3>
              <p style={{ color: '#767677', fontSize: '0.875rem', marginBottom: '24px' }}>
                Nous n'avons trouvé aucun équipement correspondant à vos critères de recherche.
              </p>
              <button
                onClick={handleResetFilters}
                className="adidas-btn-primary"
                style={{ backgroundColor: '#000000', color: '#ffffff', borderColor: '#000000', display: 'inline-flex' }}
              >
                <span>Réinitialiser les filtres</span>
                <ArrowRight size={14} />
              </button>
            </div>
          )}
        </div>

        {/* 4. Bandeau de Réassurance & Avantages Adidas (4 colonnes épurées) */}
        <section className="adidas-trust-grid">
          <div className="adidas-trust-item">
            <Truck className="adidas-trust-icon" size={26} />
            <div>
              <h4 className="adidas-trust-heading">LIVRAISON GRATUITE</h4>
              <p className="adidas-trust-desc">Sur toutes les commandes au Maroc, expédition sécurisée sous 24h.</p>
            </div>
          </div>

          <div className="adidas-trust-item">
            <RotateCcw className="adidas-trust-icon" size={26} />
            <div>
              <h4 className="adidas-trust-heading">RETOURS SOUS 30 JOURS</h4>
              <p className="adidas-trust-desc">Retournez votre équipement sans frais sous 30 jours.</p>
            </div>
          </div>

          <div className="adidas-trust-item">
            <ShieldCheck className="adidas-trust-icon" size={26} />
            <div>
              <h4 className="adidas-trust-heading">GARANTIE OFFICIELLE 2 ANS</h4>
              <p className="adidas-trust-desc">Tous nos appareils sont neufs et certifiés par les constructeurs.</p>
            </div>
          </div>

          <div className="adidas-trust-item">
            <Headphones className="adidas-trust-icon" size={26} />
            <div>
              <h4 className="adidas-trust-heading">SUPPORT CLIENT DÉDIÉ</h4>
              <p className="adidas-trust-desc">Des experts hardware à votre écoute du lundi au samedi.</p>
            </div>
          </div>
        </section>

        {/* 6. Notification Toast Adidas */}
        {toast && (
          <div className="adidas-toast">
            <Check size={20} color="#ffffff" />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', fontSize: '0.8125rem' }}>
                {toast.title}
              </div>
              <div style={{ fontSize: '0.75rem', opacity: 0.9 }}>
                {toast.message}
              </div>
            </div>
            <button
              onClick={closeToast}
              style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer', padding: '4px' }}
            >
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Home;
