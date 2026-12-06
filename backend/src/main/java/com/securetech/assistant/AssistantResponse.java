package com.securetech.assistant;

import com.securetech.products.dto.ProductDto;

import java.util.List;

/** Réponse : texte (à afficher comme texte brut) et produits issus du catalogue. source = "gemini" ou "local". */
public record AssistantResponse(String answer, List<ProductDto> products, String source) {}
