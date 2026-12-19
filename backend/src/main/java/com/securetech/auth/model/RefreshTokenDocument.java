package com.securetech.auth.model;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.annotation.IgnoreExtraProperties;
import com.google.cloud.firestore.annotation.PropertyName;

/**
 * Modèle de jeton de rafraîchissement stocké dans '/refresh_tokens'.
 * Règle d'or AppSec : Le jeton brut n'est JAMAIS stocké en clair.
 * Seul le hash cryptographique SHA-256 est persisté en base.
 */
@IgnoreExtraProperties
public class RefreshTokenDocument {

    public static final String REVOKED_FIELD = "revoked";

    private String id;
    private String userId;
    private String tokenHash; // SHA-256 du refresh token envoyé au client
    private String familyId; // Identifiant de la session pour la détection de rejeu
    private boolean revoked;
    private Timestamp expiresAt;
    private Timestamp createdAt;
    private String replacedByTokenHash; // Chaînage de rotation
    private String clientIp;
    private String userAgent;

    public RefreshTokenDocument() {}

    public RefreshTokenDocument(String id, String userId, String tokenHash, String familyId,
                                boolean isRevoked, Timestamp expiresAt, Timestamp createdAt,
                                String replacedByTokenHash, String clientIp, String userAgent) {
        this.id = id;
        this.userId = userId;
        this.tokenHash = tokenHash;
        this.familyId = familyId;
        this.revoked = isRevoked;
        this.expiresAt = expiresAt;
        this.createdAt = createdAt;
        this.replacedByTokenHash = replacedByTokenHash;
        this.clientIp = clientIp;
        this.userAgent = userAgent;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }

    public String getTokenHash() { return tokenHash; }
    public void setTokenHash(String tokenHash) { this.tokenHash = tokenHash; }

    public String getFamilyId() { return familyId; }
    public void setFamilyId(String familyId) { this.familyId = familyId; }

    @PropertyName(REVOKED_FIELD)
    public boolean isRevoked() { return revoked; }

    @PropertyName(REVOKED_FIELD)
    public void setRevoked(boolean revoked) { this.revoked = revoked; }

    public Timestamp getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Timestamp expiresAt) { this.expiresAt = expiresAt; }

    public Timestamp getCreatedAt() { return createdAt; }
    public void setCreatedAt(Timestamp createdAt) { this.createdAt = createdAt; }

    public String getReplacedByTokenHash() { return replacedByTokenHash; }
    public void setReplacedByTokenHash(String replacedByTokenHash) { this.replacedByTokenHash = replacedByTokenHash; }

    public String getClientIp() { return clientIp; }
    public void setClientIp(String clientIp) { this.clientIp = clientIp; }

    public String getUserAgent() { return userAgent; }
    public void setUserAgent(String userAgent) { this.userAgent = userAgent; }
}
