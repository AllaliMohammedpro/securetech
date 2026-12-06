package com.securetech.products.model;

/**
 * Document Firestore de la collection "products".
 * Le prix est stocké en centimes (long) pour éviter les erreurs d'arrondi flottant.
 * "nameLower" sert à la recherche par préfixe (Firestore n'a pas de recherche plein texte).
 * "price" (unité majeure), "currency" et "available" forment le contrat de lecture du module commandes
 * (voir docs/api/personne-3-backend.md) ; "priceCents" reste la valeur de référence du catalogue.
 */
public class ProductDocument {

    private String id;
    private String name;
    private String nameLower;
    private String description;
    private String category;
    private String brand;
    private long priceCents;
    /** Ancien prix (barré dans le catalogue) ; absent si le produit n'est pas en promotion. */
    private Long originalPriceCents;
    // Contrat de lecture du module commandes (docs/api/personne-3-backend.md) : prix en unité majeure.
    private double price;
    private String currency = "MAD";
    private boolean available = true;
    private int stock;
    private String imageUrl;
    private double ratingAverage;
    private int ratingCount;
    private long createdAt;
    private long updatedAt;

    public ProductDocument() {
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getNameLower() { return nameLower; }
    public void setNameLower(String nameLower) { this.nameLower = nameLower; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getBrand() { return brand; }
    public void setBrand(String brand) { this.brand = brand; }
    public long getPriceCents() { return priceCents; }
    public void setPriceCents(long priceCents) { this.priceCents = priceCents; }
    public Long getOriginalPriceCents() { return originalPriceCents; }
    public void setOriginalPriceCents(Long originalPriceCents) { this.originalPriceCents = originalPriceCents; }
    public double getPrice() { return price; }
    public void setPrice(double price) { this.price = price; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public boolean isAvailable() { return available; }
    public void setAvailable(boolean available) { this.available = available; }
    public int getStock() { return stock; }
    public void setStock(int stock) { this.stock = stock; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public double getRatingAverage() { return ratingAverage; }
    public void setRatingAverage(double ratingAverage) { this.ratingAverage = ratingAverage; }
    public int getRatingCount() { return ratingCount; }
    public void setRatingCount(int ratingCount) { this.ratingCount = ratingCount; }
    public long getCreatedAt() { return createdAt; }
    public void setCreatedAt(long createdAt) { this.createdAt = createdAt; }
    public long getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(long updatedAt) { this.updatedAt = updatedAt; }
}
