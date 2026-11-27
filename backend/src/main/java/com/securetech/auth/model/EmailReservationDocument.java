package com.securetech.auth.model;

import com.google.cloud.Timestamp;

/**
 * Document stocké dans la collection Firestore '/email_reservations'.
 * L'identifiant du document est SHA-256(email_normalisé).
 * Permet de garantir l'unicité stricte de l'email via une transaction atomique.
 */
public class EmailReservationDocument {

    private String userId;
    private Timestamp createdAt;

    public EmailReservationDocument() {}

    public EmailReservationDocument(String userId, Timestamp createdAt) {
        this.userId = userId;
        this.createdAt = createdAt;
    }

    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }

    public Timestamp getCreatedAt() { return createdAt; }
    public void setCreatedAt(Timestamp createdAt) { this.createdAt = createdAt; }
}
