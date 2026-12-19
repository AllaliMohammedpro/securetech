package com.securetech.auth.repository;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.Firestore;
import com.securetech.auth.model.SecurityAuditLogDocument;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.stereotype.Repository;

import java.util.Map;
import java.util.UUID;

/**
 * Référentiel d'enregistrement de la piste d'audit immuable ('security_audit_logs').
 */
@Repository
public class FirestoreAuditLogRepository {

    private static final Logger log = LoggerFactory.getLogger(FirestoreAuditLogRepository.class);
    private static final String AUDIT_COLLECTION = "security_audit_logs";

    private final Firestore firestore;

    public FirestoreAuditLogRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    public void logSecurityEvent(String eventType, String actorId, String targetUserId, String ipAddress, Map<String, Object> metadata) {
        String eventId = UUID.randomUUID().toString();
        log.atInfo().addKeyValue("event_kind", "security_audit")
                .addKeyValue("who", actorId == null ? "ANONYMOUS" : actorId)
                .addKeyValue("what", eventType)
                .addKeyValue("where", "backend")
                .addKeyValue("why", eventType)
                .addKeyValue("event_id", eventId)
                .log("Security event observed");
        String correlationId = MDC.get("correlationId");
        if (correlationId == null) correlationId = "SYSTEM";

        SecurityAuditLogDocument auditLog = new SecurityAuditLogDocument(
                eventId,
                correlationId,
                eventType,
                actorId != null ? actorId : "ANONYMOUS",
                targetUserId,
                ipAddress,
                Timestamp.now(),
                metadata
        );

        try {
            firestore.collection(AUDIT_COLLECTION).document(eventId).set(auditLog);
            log.info("[AppSec AUDIT] Événement [{}] enregistré pour l'utilisateur cible {} par {} (IP={})",
                    eventType, targetUserId, actorId, ipAddress);
        } catch (Exception e) {
            log.error("[AppSec] Échec de l'enregistrement de l'audit log : {}", e.getMessage());
        }
    }

    public void recordEvent(String eventType, String targetUserId, String actorId, String description, Map<String, ?> metadata) {
        java.util.Map<String, Object> meta = metadata != null ? new java.util.HashMap<>(metadata) : new java.util.HashMap<>();
        if (description != null) {
            meta.put("description", description);
        }
        logSecurityEvent(eventType, actorId, targetUserId, "INTERNAL", meta);
    }
}
