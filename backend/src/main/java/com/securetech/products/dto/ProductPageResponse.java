package com.securetech.products.dto;

import java.util.List;

/**
 * Réponse paginée par curseur pour la liste des produits.
 */
public record ProductPageResponse(
        List<ProductDto> products,
        String nextCursor,
        boolean hasMore,
        int count
) {}
