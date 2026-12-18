package com.securetech.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/** Emits the observable facts of a request without bodies, queries or credentials. */
public class RequestAuditFilter extends OncePerRequestFilter {
    private static final Logger AUDIT = LoggerFactory.getLogger("securetech.audit");

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                   FilterChain chain) throws ServletException, IOException {
        String outcome = "COMPLETED";
        try {
            chain.doFilter(request, response);
        } catch (ServletException | IOException | RuntimeException error) {
            outcome = "UNHANDLED_ERROR";
            throw error;
        } finally {
            Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
            String actor = authentication == null ? "ANONYMOUS" : authentication.getName();
            int status = "UNHANDLED_ERROR".equals(outcome) ? 500 : response.getStatus();
            String reason = switch (status) {
                case 401 -> "AUTHENTICATION_REQUIRED_OR_INVALID";
                case 403 -> "ACCESS_FORBIDDEN";
                case 429 -> "RATE_LIMITED";
                default -> outcome;
            };
            AUDIT.atInfo().addKeyValue("event_kind", "http_audit")
                    .addKeyValue("who", actor)
                    .addKeyValue("what", request.getMethod())
                    .addKeyValue("where", request.getRequestURI())
                    .addKeyValue("why", reason)
                    .addKeyValue("status", status)
                    .addKeyValue("peer", request.getRemoteAddr())
                    .log("HTTP request completed");
        }
    }
}
