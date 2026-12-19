package com.securetech.security;

import com.securetech.auth.repository.FirestoreUserRepository;
import com.securetech.auth.service.EmailVerificationPolicy;
import com.securetech.exception.AppException;
import com.securetech.security.CurrentUser.UserPrincipal;
import org.springframework.beans.factory.annotation.Value;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.Optional;

/**
 * Filtre d'authentification interceptant les jetons Bearer JWT.
 * Valide cryptographiquement le jeton et alimente le SecurityContext de Spring Security.
 */
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    public static final String AUTHORIZATION_HEADER = "Authorization";
    public static final String BEARER_PREFIX = "Bearer ";

    private final JwtService jwtService;

    private final FirestoreUserRepository userRepository;
    private final boolean requireEmailVerification;

    public JwtAuthenticationFilter(JwtService jwtService, FirestoreUserRepository userRepository,
            @Value("${securetech.mail.require-for-login:true}") boolean requireEmailVerification) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
        this.requireEmailVerification = requireEmailVerification;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String authHeader = request.getHeader(AUTHORIZATION_HEADER);

        if (authHeader != null && authHeader.startsWith(BEARER_PREFIX)) {
            String token = authHeader.substring(BEARER_PREFIX.length()).trim();

            if (!token.isEmpty() && SecurityContextHolder.getContext().getAuthentication() == null) {
                Optional<UserPrincipal> principalOpt = jwtService.extractUserPrincipal(token);

                if (principalOpt.isPresent() && permitsAuthentication(principalOpt.get())) {
                    UserPrincipal principal = principalOpt.get();
                    String role = principal.role().startsWith("ROLE_") ? principal.role() : "ROLE_" + principal.role();

                    UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                            principal,
                            null,
                            List.of(new SimpleGrantedAuthority(role))
                    );
                    authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));

                    SecurityContextHolder.getContext().setAuthentication(authentication);
                }
            }
        }

        filterChain.doFilter(request, response);
    }

    private boolean permitsAuthentication(UserPrincipal principal) {
        if (!requireEmailVerification) {
            return true;
        }
        try {
            return userRepository.findForAuthentication(principal.id())
                    .filter(EmailVerificationPolicy::permits)
                    .isPresent();
        } catch (AppException unavailable) {
            return false;
        }
    }
}
