import React from 'react';
import { ArrowRight, ChevronRight } from 'lucide-react';

/**
 * Hero Showcase Officiel Style Adidas — Pleine Largeur (Edge-to-Edge 100%).
 * L'image d'arrière-plan haute définition prend l'intégralité de la section.
 */
export const ElectronicsHero = ({ onExploreClick, onSelectProduct, featuredProduct }) => {
  return (
    <section className="adidas-hero">
      {/* 1. Image de fond pleine section prenant toute la surface de la section */}
      <div className="adidas-hero-bg" aria-hidden="true" />

      {/* 2. Rayures emblématiques Adidas en filigrane */}
      <div className="adidas-hero-stripes" aria-hidden="true">
        <div className="adidas-stripe-bar adidas-hero-stripe" />
        <div className="adidas-stripe-bar adidas-hero-stripe" />
        <div className="adidas-stripe-bar adidas-hero-stripe" />
      </div>

      {/* 3. Conteneur intérieur aligné avec la grille du site (1280px) */}
      <div className="adidas-hero-inner">
        <div className="adidas-hero-content">
          <span className="adidas-hero-kicker">
            COLLECTION HIGH-TECH 2026
          </span>

          <h1 className="adidas-hero-title">
            PERFORMANCE ABSOLUE SANS COMPROMIS.
          </h1>

          <p className="adidas-hero-subtitle">
            Découvrez la nouvelle génération d'équipements électroniques : smartphones 5G d'élite, stations de travail portables et imprimantes laser certifiées avec garantie constructeur de 2 ans.
          </p>

          <div className="adidas-hero-actions">
            <button
              onClick={onExploreClick}
              className="adidas-btn-primary"
            >
              <span>Acheter maintenant</span>
              <ArrowRight size={16} />
            </button>

            {featuredProduct && (
              <button
                onClick={() => onSelectProduct && onSelectProduct(featuredProduct)}
                className="adidas-btn-secondary"
              >
                <span>Découvrir {featuredProduct.name}</span>
                <ChevronRight size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default ElectronicsHero;
