package com.securetech.categories.model;

/**
 * Document Firestore de la collection "categories".
 * "nameLower" garantit l'unicité insensible à la casse.
 */
public class CategoryDocument {

    private String id;
    private String name;
    private String nameLower;
    private long createdAt;

    public CategoryDocument() {
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getNameLower() { return nameLower; }
    public void setNameLower(String nameLower) { this.nameLower = nameLower; }
    public long getCreatedAt() { return createdAt; }
    public void setCreatedAt(long createdAt) { this.createdAt = createdAt; }
}
