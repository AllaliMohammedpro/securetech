package com.securetech.config;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Map;

/**
 * Endpoint public simple de vérification du squelette commun.
 */
@RestController
@RequestMapping("/api/public")
public class HealthProbeController {

    @GetMapping("/ping")
    public ResponseEntity<Map<String, Object>> ping() {
        return ResponseEntity.ok(Map.of(
                "status", "UP",
                "service", "securetech-backend",
                "timestamp", Instant.now().toString()
        ));
    }
}
