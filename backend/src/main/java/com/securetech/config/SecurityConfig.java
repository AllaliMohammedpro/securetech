package com.securetech.config;

import com.securetech.security.CorrelationIdFilter;
import com.securetech.security.CustomAccessDeniedHandler;
import com.securetech.security.CustomAuthenticationEntryPoint;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.web.cors.CorsConfigurationSource;

/**
 * Configuration Spring Security 6 durcie (AppSec Exemplaire).
 * Principes clés :
 * 1. DENY-BY-DEFAULT : toute URL non explicitement publique requiert une authentification valide.
 * 2. STATELESS : aucune session côté serveur, architecture basée sur JWT.
 * 3. En-têtes HTTP de sécurité renforcés (HSTS, CSP, X-Frame-Options, etc.).
 * 4. Gestion d'erreurs 401/403 uniforme sans stack trace.
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity(prePostEnabled = true)
@SuppressWarnings("java:S4502")
public class SecurityConfig {

    private final CorsConfigurationSource corsConfigurationSource;
    private final CustomAuthenticationEntryPoint authenticationEntryPoint;
    private final CustomAccessDeniedHandler accessDeniedHandler;
    private final CorrelationIdFilter correlationIdFilter;
    private final com.securetech.security.JwtAuthenticationFilter jwtAuthenticationFilter;

    @Value("${securetech.security.bcrypt.cost:12}")
    private int bcryptCost;

    public SecurityConfig(CorsConfigurationSource corsConfigurationSource,
                          CustomAuthenticationEntryPoint authenticationEntryPoint,
                          CustomAccessDeniedHandler accessDeniedHandler,
                          CorrelationIdFilter correlationIdFilter,
                          com.securetech.security.JwtAuthenticationFilter jwtAuthenticationFilter) {
        this.corsConfigurationSource = corsConfigurationSource;
        this.authenticationEntryPoint = authenticationEntryPoint;
        this.accessDeniedHandler = accessDeniedHandler;
        this.correlationIdFilter = correlationIdFilter;
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
    }

    @Bean
    @org.springframework.core.annotation.Order(1)
    @org.springframework.context.annotation.Profile("v4")
    public SecurityFilterChain monitoringSecurity(HttpSecurity http) throws Exception {
        return http.securityMatcher(request -> request.getLocalPort() == 9090)
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/actuator/prometheus", "/actuator/health").permitAll()
                        .anyRequest().denyAll())
                .build();
    }

    @Bean
    @org.springframework.core.annotation.Order(2)
    @SuppressWarnings("java:S4502")
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
                // 1. Corrélation des requêtes en première position
                .addFilterBefore(correlationIdFilter, UsernamePasswordAuthenticationFilter.class)

                // 2. Filtre d'authentification JWT
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterAfter(new com.securetech.security.RequestAuditFilter(),
                        com.securetech.security.JwtAuthenticationFilter.class)

                // 2. CORS restrictif
                .cors(cors -> cors.configurationSource(corsConfigurationSource))

                // 3. CSRF désactivé : Architecture Stateless avec JWT et Cookie SameSite=Strict
                .csrf(AbstractHttpConfigurer::disable)

                // 4. Gestion de session Stateless (pas de HttpSession)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))

                // 5. En-têtes HTTP de sécurité stricts (OWASP ASVS 14.4)
                .headers(headers -> headers
                        .contentSecurityPolicy(csp -> csp
                                .policyDirectives("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self';"))
                        .frameOptions(frame -> frame.deny())
                        .httpStrictTransportSecurity(hsts -> hsts
                                .includeSubDomains(true)
                                .maxAgeInSeconds(31536000)
                                .preload(true))
                        .xssProtection(xss -> xss.disable()) // Remplacé par CSP selon les standards modernes OWASP
                        .contentTypeOptions(contentType -> {}) // X-Content-Type-Options: nosniff par défaut
                        .referrerPolicy(referrer -> referrer.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
                        .permissionsPolicy(permissions -> permissions.policy("camera=(), microphone=(), geolocation=(), payment=()"))
                )

                // 6. Gestion centralisée des erreurs 401 et 403
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(authenticationEntryPoint)
                        .accessDeniedHandler(accessDeniedHandler)
                )

                // 7. Autorisation : DENY-BY-DEFAULT
                .authorizeHttpRequests(auth -> auth
                        // Endpoints publics d'authentification
                        .requestMatchers(
                                "/api/auth/register",
                                "/api/auth/login",
                                "/api/auth/refresh",
                                "/api/auth/logout",
                                "/api/auth/verify-email",
                                "/api/auth/resend-verification",
                                "/api/auth/forgot-password",
                                "/api/auth/reset-password"
                        ).permitAll()

                        // Endpoints Actuator restreints (Health / Info uniquement)
                        .requestMatchers("/actuator/health", "/actuator/info").permitAll()

                        // Documentation Swagger / OpenAPI (actif en dev/test uniquement)
                        .requestMatchers(
                                "/v3/api-docs/**",
                                "/swagger-ui/**",
                                "/swagger-ui.html"
                        ).permitAll()

                        // Endpoint public de vérification de statut de l'API
                        .requestMatchers("/api/status", "/api/public/**").permitAll()

                        // Consultation publique du catalogue (lecture seule, l'écriture reste réservée à l'ADMIN)
                        .requestMatchers(HttpMethod.GET, "/api/products", "/api/products/**", "/api/categories", "/api/reviews/*").permitAll()

                        // TOUT LE RESTE EST STRICTEMENT AUTHENTIFIE (DENY-BY-DEFAULT)
                        .anyRequest().authenticated()
                )
                .build();
    }

    /**
     * Encodeur de mot de passe BCrypt avec facteur de coût paramétrable (>= 12).
     */
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(Math.max(bcryptCost, 12));
    }
}
