package com.securetech.auth.model;

import com.google.cloud.Timestamp;

/**
 * Modèle de document Firestore stocké dans la collection '/email_verification_tokens'.
 * Stocke le hachage sécurisé SHA-256 du token de vérification avec date d'expiration.
 */
public class EmailVerificationTokenDocument {

    private String id;
    private String userId;
    private String userEmail;
    private String tokenHash;
    private boolean used;
    private Timestamp expiresAt;
    private Timestamp createdAt;

    public EmailVerificationTokenDocument() {}

    public EmailVerificationTokenDocument(String id, String userId, String userEmail, String tokenHash,
                                          boolean used, Timestamp expiresAt, Timestamp createdAt) {
        this.id = id;
        this.userId = userId;
        this.userEmail = userEmail;
        this.tokenHash = tokenHash;
        this.used = used;
        this.expiresAt = expiresAt;
        this.createdAt = createdAt;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }

    public String getUserEmail() { return userEmail; }
    public void setUserEmail(String userEmail) { this.userEmail = userEmail; }

    public String getTokenHash() { return tokenHash; }
    public void setTokenHash(String tokenHash) { this.tokenHash = tokenHash; }

    public boolean isUsed() { return used; }
    public void setUsed(boolean used) { this.used = used; }

    public Timestamp getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Timestamp expiresAt) { this.expiresAt = expiresAt; }

    public Timestamp getCreatedAt() { return createdAt; }
    public void setCreatedAt(Timestamp createdAt) { this.createdAt = createdAt; }
}
