package com.securetech.exception;

import org.springframework.http.HttpStatus;

/**
 * Déclenchée lorsqu'une ressource demandée n'existe pas.
 */
public class ResourceNotFoundException extends AppException {

    public ResourceNotFoundException(String resourceName, String identifier) {
        super(String.format("La ressource '%s' identifiée par '%s' est introuvable.", resourceName, identifier), HttpStatus.NOT_FOUND);
    }

    public ResourceNotFoundException(String message) {
        super(message, HttpStatus.NOT_FOUND);
    }
}
