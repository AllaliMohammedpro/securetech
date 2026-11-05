package com.securetech.products.model;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.annotation.IgnoreExtraProperties;

import java.util.HashMap;
import java.util.Map;

/**
 * Modèle de document NoSQL pour les produits électroniques stockés dans Firestore.
 * Conçu pour les smartphones, ordinateurs, imprimantes, accessoires et équipements tech.
 */
@IgnoreExtraProperties
public class ProductDocument {

    private String id;
    private String name;
    private String brand;
    private String category;
    private String description;
    private Double price;
    private Double originalPrice;
    private int stockQuantity;
    private String imageUrl;
    private Double rating;
    private int reviewCount;
    private String badge;
    private boolean featured;
    private Map<String, String> specs = new HashMap<>();
    private String warranty;
    private Timestamp createdAt;
    private Timestamp updatedAt;

    public ProductDocument() {
    }

    public ProductDocument(String id, String name, String brand, String category,
                           String description, Double price, Double originalPrice,
                           int stockQuantity, String imageUrl, Double rating,
                           int reviewCount, String badge, boolean featured,
                           Map<String, String> specs, String warranty,
                           Timestamp createdAt, Timestamp updatedAt) {
        this.id = id;
        this.name = name;
        this.brand = brand;
        this.category = category;
        this.description = description;
        this.price = price;
        this.originalPrice = originalPrice;
        this.stockQuantity = stockQuantity;
        this.imageUrl = imageUrl;
        this.rating = rating;
        this.reviewCount = reviewCount;
        this.badge = badge;
        this.featured = featured;
        this.specs = specs != null ? specs : new HashMap<>();
        this.warranty = warranty;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getBrand() {
        return brand;
    }

    public void setBrand(String brand) {
        this.brand = brand;
    }

    public String getCategory() {
        return category;
    }

    public void setCategory(String category) {
        this.category = category;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public Double getPrice() {
        return price;
    }

    public void setPrice(Double price) {
        this.price = price;
    }

    public Double getOriginalPrice() {
        return originalPrice;
    }

    public void setOriginalPrice(Double originalPrice) {
        this.originalPrice = originalPrice;
    }

    public int getStockQuantity() {
        return stockQuantity;
    }

    public void setStockQuantity(int stockQuantity) {
        this.stockQuantity = stockQuantity;
    }

    public String getImageUrl() {
        return imageUrl;
    }

    public void setImageUrl(String imageUrl) {
        this.imageUrl = imageUrl;
    }

    public Double getRating() {
        return rating;
    }

    public void setRating(Double rating) {
        this.rating = rating;
    }

    public int getReviewCount() {
        return reviewCount;
    }

    public void setReviewCount(int reviewCount) {
        this.reviewCount = reviewCount;
    }

    public String getBadge() {
        return badge;
    }

    public void setBadge(String badge) {
        this.badge = badge;
    }

    public boolean isFeatured() {
        return featured;
    }

    public void setFeatured(boolean featured) {
        this.featured = featured;
    }

    public Map<String, String> getSpecs() {
        return specs;
    }

    public void setSpecs(Map<String, String> specs) {
        this.specs = specs != null ? specs : new HashMap<>();
    }

    public String getWarranty() {
        return warranty;
    }

    public void setWarranty(String warranty) {
        this.warranty = warranty;
    }

    public Timestamp getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Timestamp createdAt) {
        this.createdAt = createdAt;
    }

    public Timestamp getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Timestamp updatedAt) {
        this.updatedAt = updatedAt;
    }
}

