package com.securetech.products.repository;

import com.securetech.products.model.ProductDocument;

import java.util.List;

/**
 * Page de résultats avec curseur (identifiant du dernier document parcouru).
 */
public record ProductPage(List<ProductDocument> items, String nextCursor) {}
