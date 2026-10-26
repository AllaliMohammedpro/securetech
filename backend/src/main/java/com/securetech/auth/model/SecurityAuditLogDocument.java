package com.securetech.auth.model;

import com.google.cloud.Timestamp;

import java.util.Map;

/**
 * Modèle de journalisation immuable dans '/security_audit_logs'.
 * Enregistre les événements de sécurité critiques sans données sensibles.
 */
public class SecurityAuditLogDocument {

    public static final String EVENT_PROFILE_UPDATED = "USER_PROFILE_UPDATED";
    public static final String EVENT_PASSWORD_CHANGED = "AUTH_PASSWORD_CHANGED";
    public static final String EVENT_ACCOUNT_DELETED = "USER_ACCOUNT_DELETED";
    public static final String EVENT_ROLE_MODIFIED = "ADMIN_USER_ROLE_MODIFIED";
    public static final String EVENT_STATUS_MODIFIED = "ADMIN_USER_STATUS_MODIFIED";

    private String eventId;
    private String correlationId;
    private String eventType; // AUTH_LOGIN_SUCCESS, AUTH_LOGIN_FAILED, ACCOUNT_LOCKED, TOKEN_ROTATED, etc.
    private String actorId;
    private String targetUserId;
    private String ipAddress;
    private Timestamp timestamp;
    private Map<String, Object> metadata;

    public SecurityAuditLogDocument() {}

    public SecurityAuditLogDocument(String eventId, String correlationId, String eventType,
                                    String actorId, String targetUserId, String ipAddress,
                                    Timestamp timestamp, Map<String, Object> metadata) {
        this.eventId = eventId;
        this.correlationId = correlationId;
        this.eventType = eventType;
        this.actorId = actorId;
        this.targetUserId = targetUserId;
        this.ipAddress = ipAddress;
        this.timestamp = timestamp;
        this.metadata = metadata;
    }

    public String getEventId() { return eventId; }
    public void setEventId(String eventId) { this.eventId = eventId; }

    public String getCorrelationId() { return correlationId; }
    public void setCorrelationId(String correlationId) { this.correlationId = correlationId; }

    public String getEventType() { return eventType; }
    public void setEventType(String eventType) { this.eventType = eventType; }

    public String getActorId() { return actorId; }
    public void setActorId(String actorId) { this.actorId = actorId; }

    public String getTargetUserId() { return targetUserId; }
    public void setTargetUserId(String targetUserId) { this.targetUserId = targetUserId; }

    public String getIpAddress() { return ipAddress; }
    public void setIpAddress(String ipAddress) { this.ipAddress = ipAddress; }

    public Timestamp getTimestamp() { return timestamp; }
    public void setTimestamp(Timestamp timestamp) { this.timestamp = timestamp; }

    public Map<String, Object> getMetadata() { return metadata; }
    public void setMetadata(Map<String, Object> metadata) { this.metadata = metadata; }
}
