import React from 'react';

export const CategoryTabs = ({ categories, activeCategory, onSelectCategory, totalCount }) => {
  return (
    <nav className="adidas-cat-bar" role="tablist" aria-label="Catégories Adidas">
      {/* Tab Tous les produits */}
      <button
        role="tab"
        aria-selected={activeCategory === 'all'}
        onClick={() => onSelectCategory('all')}
        className={`adidas-cat-tab ${activeCategory === 'all' ? 'active' : ''}`}
      >
        <span>Tous les Produits</span>
        <span className="adidas-cat-count">({totalCount || 0})</span>
      </button>

      {/* Tabs Catégories dynamiques */}
      {categories && categories.map((cat) => (
        <button
          key={cat.id}
          role="tab"
          aria-selected={activeCategory === cat.id}
          onClick={() => onSelectCategory(cat.id)}
          className={`adidas-cat-tab ${activeCategory === cat.id ? 'active' : ''}`}
        >
          <span>{cat.name}</span>
          <span className="adidas-cat-count">({cat.productCount})</span>
        </button>
      ))}
    </nav>
  );
};

export default CategoryTabs;
