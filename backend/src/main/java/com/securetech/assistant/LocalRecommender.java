package com.securetech.assistant;

import com.securetech.products.dto.ProductDto;

import java.math.BigDecimal;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Sélection des produits pertinents dans le catalogue public (budget, catégorie, marque).
 * Sert de contexte au modèle (RAG simplifié) et de repli quand aucun modèle n'est disponible.
 */
final class LocalRecommender {

    private static final Pattern BUDGET_BEFORE = Pattern.compile(
            "(?:moins de|maximum|max|budget(?: de)?|jusqu'?a|sous|<)\\s*(\\d{2,7})");
    private static final Pattern BUDGET_CURRENCY = Pattern.compile("(\\d{2,7})\\s*(?:mad|dhs?|dirhams?)\\b");

    /** Mot saisi (sans accent) vers nom de catégorie normalisé. */
    private static final Map<String, String> SYNONYMS = new LinkedHashMap<>();

    static {
        add("smartphones", "smartphone", "telephone", "iphone", "gsm");
        add("ordinateurs", "ordinateur", "laptop", "pc", "macbook");
        add("audio", "casque", "ecouteur", "enceinte", "audio");
        add("tablettes", "tablette", "ipad");
        add("montres connectees", "montre");
        add("ecrans", "ecran", "moniteur");
        add("imprimantes", "imprimante");
        add("appareils photo", "appareil photo", "camera", "objectif");
        add("consoles", "console", "playstation");
        add("videoprojecteurs", "projecteur", "videoprojecteur");
        add("accessoires", "souris", "clavier", "chargeur", "accessoire");
        add("scanners", "scanner");
    }

    private LocalRecommender() {
    }

    private static void add(String category, String... words) {
        for (String word : words) {
            SYNONYMS.put(word, category);
        }
    }

    static List<ProductDto> select(String question, List<ProductDto> catalogue, int limit) {
        String q = PromptGuard.normalize(question);
        BigDecimal budget = budget(q);
        Set<String> categories = SYNONYMS.entrySet().stream()
                .filter(e -> containsWord(q, e.getKey()))
                .map(Map.Entry::getValue).collect(Collectors.toSet());
        Set<String> brands = catalogue.stream().map(p -> PromptGuard.normalize(p.brand()))
                .filter(b -> containsWord(q, b)).collect(Collectors.toSet());

        return catalogue.stream()
                .filter(p -> p.stock() > 0)
                .filter(p -> budget == null || p.price().compareTo(budget) <= 0)
                .filter(p -> categories.isEmpty() || categories.contains(PromptGuard.normalize(p.category())))
                .filter(p -> brands.isEmpty() || brands.contains(PromptGuard.normalize(p.brand())))
                .sorted(Comparator.comparingDouble(ProductDto::ratingAverage).reversed()
                        .thenComparing(Comparator.comparingInt(ProductDto::ratingCount).reversed())
                        .thenComparing(ProductDto::price))
                .limit(limit)
                .toList();
    }

    private static boolean containsWord(String text, String word) {
        return !word.isBlank() && Pattern.compile("\\b" + Pattern.quote(word) + "s?\\b").matcher(text).find();
    }

    static BigDecimal budget(String normalizedQuestion) {
        String compact = normalizedQuestion.replaceAll("(?<=\\d)[ .](?=\\d{3}\\b)", "");
        for (Pattern pattern : List.of(BUDGET_BEFORE, BUDGET_CURRENCY)) {
            Matcher m = pattern.matcher(compact);
            if (m.find()) {
                return new BigDecimal(m.group(1));
            }
        }
        return null;
    }
}
