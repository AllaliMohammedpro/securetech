package com.securetech.products.repository;

/**
 * Critères de recherche déjà validés et normalisés par la couche service.
 * Les valeurs ne sont jamais concaténées dans une requête : elles passent par l'API typée Firestore.
 */
public record ProductSearchCriteria(
        String queryPrefix,
        String category,
        String brand,
        Long minPriceCents,
        Long maxPriceCents
) {}
