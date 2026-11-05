import React, { useState, useEffect, useRef } from 'react';
import { Search, SlidersHorizontal, ArrowRight, ShieldCheck, Truck, RotateCcw, Headphones, X, Check, ChevronRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import productsApi from '../services/productsApi';
import ElectronicsHero from '../features/products/ElectronicsHero';
import CategoryTabs from '../features/products/CategoryTabs';
import ProductCard from '../features/products/ProductCard';
import ProductSpecsModal from '../features/products/ProductSpecsModal';
import '../features/products/products.css';

/**
 * Page d'Accueil & Dashboard — Style Officiel Adidas Website.
 * - Hero pleine largeur (Edge-to-Edge 100%) : l'image prend toute la section.
 * - Grille de produits 3 colonnes avec images prenant toute la zone carte (aspect-ratio 1/1).
 * - Spotlight des univers électroniques avec visuels pleine section.
 * - Palette monochrome : Noir, Blanc, Gris #ebedee, Rouge promo #e32b2b.
 */
export const Home = () => {
  const { isAuthenticated, user, isAdmin } = useAuth();
  const { toast, closeToast } = useCart();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('featured');
  const [loading, setLoading] = useState(true);
  const [selectedProduct, setSelectedProduct] = useState(null);

  const catalogRef = useRef(null);

  // Chargement initial
  useEffect(() => {
    const loadInitialData = async () => {
      setLoading(true);
      try {
        const [cats, prods] = await Promise.all([
          productsApi.getCategories(),
          productsApi.getProducts({ sortBy })
        ]);
        setCategories(cats);
        setProducts(prods);
      } catch (err) {
        console.error('Erreur chargement données produits :', err);
      } finally {
        setLoading(false);
      }
    };
    loadInitialData();
  }, []);

  // Filtrage réactif
  useEffect(() => {
    const fetchFilteredProducts = async () => {
      try {
        const prods = await productsApi.getProducts({
          category: activeCategory,
          search: searchQuery,
          sortBy
        });
        setProducts(prods);
      } catch (err) {
        console.error('Erreur filtrage produits :', err);
      }
    };

    const timer = setTimeout(() => {
      fetchFilteredProducts();
    }, 200);

    return () => clearTimeout(timer);
  }, [activeCategory, searchQuery, sortBy]);

  const scrollToCatalog = () => {
    if (catalogRef.current) {
      catalogRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectSpotlightCategory = (catId) => {
    setActiveCategory(catId);
    scrollToCatalog();
  };

  const handleResetFilters = () => {
    setActiveCategory('all');
    setSearchQuery('');
    setSortBy('featured');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', backgroundColor: '#ffffff', minHeight: '100vh', width: '100%' }}>
      
      {/* 1. Hero Showcase Pleine Largeur (L'image prend TOUTE la section sans marge) */}
      <ElectronicsHero
        onExploreClick={scrollToCatalog}
        onSelectProduct={(p) => setSelectedProduct(p)}
        featuredProduct={products.find((p) => p.featured)}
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
              onClick={() => handleSelectSpotlightCategory('phones')}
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
              onClick={() => handleSelectSpotlightCategory('computers')}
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
              onClick={() => handleSelectSpotlightCategory('printers')}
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
            totalCount={products.length}
          />

          {/* Contrôles de Recherche et Tri */}
          <div className="adidas-controls">
            <div className="adidas-search-wrap">
              <Search className="adidas-search-icon" size={18} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="RECHERCHER PAR MODÈLE (IPHONE, MACBOOK, HP...), MARQUE..."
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
              <span style={{ fontSize: '0.75rem', fontWeight: 800, letterSpacing: '1px', textTransform: 'uppercase', color: '#000000', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <SlidersHorizontal size={14} />
                TRIER :
              </span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="adidas-sort-select"
              >
                <option value="featured">EN VEDETTE & POPULAIRES</option>
                <option value="price_asc">PRIX CROISSANT (MAD ↗)</option>
                <option value="price_desc">PRIX DÉCROISSANT (MAD ↘)</option>
                <option value="rating">MEILLEURES ÉVALUATIONS</option>
              </select>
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
          ) : products.length > 0 ? (
            <div className="adidas-products-grid">
              {products.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onQuickView={(p) => setSelectedProduct(p)}
                />
              ))}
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

        {/* 5. Modale Quick Specs */}
        {selectedProduct && (
          <ProductSpecsModal
            product={selectedProduct}
            onClose={() => setSelectedProduct(null)}
          />
        )}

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
