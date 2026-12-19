package com.securetech.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Configuration Swagger / OpenAPI 3.
 * Règle d'or AppSec : Actif en DEV et TEST, désactivé en PRODUCTION pour limiter l'exposition de l'API.
 */
@Configuration
@ConditionalOnProperty(name = "springdoc.api-docs.enabled", havingValue = "true", matchIfMissing = true)
public class OpenApiConfig {

    public static final String BEARER_AUTH_SECURITY_SCHEME = "bearerAuth";

    @Bean
    public OpenAPI secureTechOpenAPI() {
        return new OpenAPI()
                .info(new Info()
                        .title("SecureTech API — Documentation Sécurisée")
                        .description("Architecture d'API E-Commerce exemplaire en sécurité logicielle (AppSec / OWASP ASVS).")
                        .version("1.0.0")
                        .contact(new Contact().name("Équipe AppSec SecureTech").email("security@securetech.local")))
                .addSecurityItem(new SecurityRequirement().addList(BEARER_AUTH_SECURITY_SCHEME))
                .components(new Components()
                        .addSecuritySchemes(BEARER_AUTH_SECURITY_SCHEME,
                                new SecurityScheme()
                                        .name(BEARER_AUTH_SECURITY_SCHEME)
                                        .type(SecurityScheme.Type.HTTP)
                                        .scheme("bearer")
                                        .bearerFormat("JWT")
                                        .description("Jeton d'accès JWT délivré lors de l'authentification.")));
    }
}
