package com.securetech.security;

import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.Optional;

/**
 * Utilitaire transversal permettant à tous les modules (Auth, Users, Products, Orders, etc.)
 * d'accéder de manière sécurisée et typée au contexte de l'utilisateur actuellement authentifié.
 */
@Component
public class CurrentUser {

    public Optional<Authentication> getAuthentication() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
            return Optional.empty();
        }
        return Optional.of(auth);
    }

    public boolean isAuthenticated() {
        return getAuthentication().isPresent();
    }

    public Optional<String> getEmail() {
        return getAuthentication().map(Authentication::getName);
    }

    public Optional<String> getUserId() {
        return getAuthentication().map(auth -> {
            Object principal = auth.getPrincipal();
            if (principal instanceof UserPrincipal up) {
                return up.id();
            }
            return auth.getName();
        });
    }

    public String getId() {
        return getUserId().orElseThrow(() -> new com.securetech.exception.AppException("Utilisateur non authentifié.", org.springframework.http.HttpStatus.UNAUTHORIZED));
    }

    public boolean hasRole(String role) {
        String roleWithPrefix = role.startsWith("ROLE_") ? role : "ROLE_" + role;
        return getAuthentication()
                .map(auth -> auth.getAuthorities().stream()
                        .map(GrantedAuthority::getAuthority)
                        .anyMatch(r -> r.equals(roleWithPrefix)))
                .orElse(false);
    }

    public boolean isAdmin() {
        return hasRole("ROLE_ADMIN");
    }

    public boolean isClient() {
        return hasRole("ROLE_CLIENT");
    }

    /**
     * Représentation minimale du principal d'authentification dans le SecurityContext.
     */
    public record UserPrincipal(String id, String email, String role) {}
}
