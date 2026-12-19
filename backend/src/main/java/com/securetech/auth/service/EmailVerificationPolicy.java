package com.securetech.auth.service;

import com.securetech.auth.model.UserDocument;

/** Politique partagée par la connexion, le renouvellement et les accès avec JWT. */
public final class EmailVerificationPolicy {

    private EmailVerificationPolicy() {}

    public static boolean permits(UserDocument user) {
        return user.isEmailVerified() || "ROLE_ADMIN".equalsIgnoreCase(user.getRole());
    }
}
