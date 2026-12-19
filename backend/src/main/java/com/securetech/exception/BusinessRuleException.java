package com.securetech.exception;

import org.springframework.http.HttpStatus;

/**
 * Déclenchée lors de la violation d'une règle métier critique de sécurité
 * (ex: rétrogradation du dernier admin, email déjà utilisé).
 */
public class BusinessRuleException extends AppException {

    public BusinessRuleException(String message) {
        super(message, HttpStatus.UNPROCESSABLE_ENTITY);
    }

    public BusinessRuleException(String message, HttpStatus status) {
        super(message, status);
    }
}
