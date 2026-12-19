package com.securetech.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.api.core.ApiFutures;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.FieldValue;
import com.google.cloud.firestore.Firestore;
import com.securetech.auth.model.RefreshTokenDocument;
import com.securetech.auth.model.UserDocument;
import com.securetech.auth.repository.FirestoreRefreshTokenRepository;
import com.securetech.auth.repository.FirestoreRefreshTokenRepository.RotationResult;
import com.securetech.auth.service.RateLimiterService;
import com.securetech.config.FirestoreConfig;
import jakarta.mail.Session;
import jakarta.mail.Part;
import jakarta.mail.Multipart;
import java.util.regex.Pattern;
import com.securetech.security.JwtService;
import jakarta.mail.internet.MimeMessage;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

@EnabledIfSystemProperty(named = "securetech.refresh.emulator.tests", matches = "true")
@SpringBootTest(properties = {
        "firebase.project-id=demo-securetech-refresh-regression",
        "firebase.emulator-host=127.0.0.1:18086",
        "securetech.security.cookie.secure=true",
        "securetech.mail.require-for-login=true",
        "logging.level.com.securetech.auth.service.EmailService=OFF"
})
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class RefreshRotationEmulatorTest {

    @MockitoSpyBean
    private Firestore firestore;

    @MockitoBean
    private JavaMailSender mailSender;

    @Autowired
    private FirestoreRefreshTokenRepository repository;
    @Autowired
    private RateLimiterService rateLimiter;
    @Autowired
    private MockMvc mvc;
    @Autowired
    private ObjectMapper json;
    @Autowired
    private JwtService jwt;

    private record Fixture(String raw, RefreshTokenDocument token) {
        DocumentReference ref(Firestore firestore) {
            return firestore.collection("refresh_tokens").document(token.getId());
        }
    }

    @BeforeEach
    void requireLocalEmulator() {
        assertFalse(FirestoreConfig.isOfflineMode());
        assertEquals("127.0.0.1:18086", firestore.getOptions().getEmulatorHost());
        assertEquals("demo-securetech-refresh-regression", firestore.getOptions().getProjectId());
        rateLimiter.clearRateLimits();
    }

    @Test
    void rotationPersistsCanonicalRevocation() throws Exception {
        Fixture parent = fixture();
        assertFalse(parent.ref(firestore).get().get().contains("isRevoked"));
        var response = submit("/api/auth/refresh", parent).getResponse();
        assertEquals(200, response.getStatus());
        assertTrue(json.readTree(response.getContentAsByteArray()).hasNonNull("accessToken"));
        Cookie cookie = response.getCookie("refreshToken");
        assertTrue(cookie != null && cookie.isHttpOnly() && cookie.getSecure());
        var documents = family(parent);
        assertEquals(2, documents.size());
        var old = parent.ref(firestore).get().get();
        var next = documents.stream().filter(doc -> !doc.getId().equals(old.getId())).findFirst().orElseThrow();
        assertEquals(Boolean.TRUE, old.getBoolean("revoked"));
        assertEquals(Boolean.FALSE, next.getBoolean("revoked"));
        assertFalse(old.contains("isRevoked"));
        assertFalse(next.contains("isRevoked"));
        assertTrue(next.getString("tokenHash").equals(old.getString("replacedByTokenHash")));
        assertTrue(next.getString("tokenHash").equals(FirestoreRefreshTokenRepository.hashToken(cookie.getValue())));
    }

    @Test
    void consumedRefreshIsRejected() throws Exception {
        Fixture parent = fixture();
        var success = submit("/api/auth/refresh", parent).getResponse();
        assertEquals(200, success.getStatus());
        refused(submit("/api/auth/refresh", parent).getResponse(), 401);
        var family = family(parent);
        assertEquals(2, family.size());
        assertTrue(family.stream().allMatch(doc -> Boolean.TRUE.equals(doc.getBoolean("revoked"))));
        refused(submit("/api/auth/refresh", success.getCookie("refreshToken").getValue()).getResponse(), 401);
    }

    @Test
    void concurrentRefreshCreatesOneSuccessor() throws Exception {
        Fixture parent = fixture();
        var ready = new CountDownLatch(2);
        var start = new CountDownLatch(1);
        var workers = Executors.newFixedThreadPool(2);
        try {
            Callable<MockHttpServletResponse> refresh = () -> {
                ready.countDown();
                assertTrue(start.await(10, TimeUnit.SECONDS));
                return submit("/api/auth/refresh", parent).getResponse();
            };
            var first = workers.submit(refresh);
            var second = workers.submit(refresh);
            boolean bothReady = ready.await(10, TimeUnit.SECONDS);
            start.countDown();
            assertTrue(bothReady);
            var responses = List.of(first.get(30, TimeUnit.SECONDS), second.get(30, TimeUnit.SECONDS));
            assertEquals(List.of(200, 401), responses.stream().map(response -> response.getStatus()).sorted().toList());
            refused(responses.stream().filter(response -> response.getStatus() == 401).findFirst().orElseThrow(), 401);
        } finally {
            workers.shutdownNow();
        }
        var family = family(parent);
        assertEquals(2, family.size());
        assertTrue(family.stream().allMatch(doc -> Boolean.TRUE.equals(doc.getBoolean("revoked"))));
    }

    @Test
    void legacyRevocationIsPreserved() throws Exception {
        Fixture mixed = fixture();
        Fixture legacyOnly = fixture();
        Fixture canonicalOnly = fixture();
        mixed.ref(firestore).update("isRevoked", true).get();
        legacyOnly.ref(firestore).update("isRevoked", true, "revoked", FieldValue.delete()).get();
        canonicalOnly.ref(firestore).update("revoked", true).get();
        for (Fixture fixture : List.of(mixed, legacyOnly, canonicalOnly)) {
            assertTrue(repository.findByTokenHash(fixture.token().getTokenHash()).orElseThrow().isRevoked());
            assertEquals(RotationResult.REVOKED, repository.rotateToken(fixture.token(),
                    session(fixture.token().getUserId(), fixture.token().getFamilyId()).token()));
            refused(submit("/api/auth/refresh", fixture).getResponse(), 401);
            repository.revokeFamily(fixture.token().getFamilyId());
            assertEquals(Boolean.TRUE, fixture.ref(firestore).get().get().getBoolean("revoked"));
            assertEquals(1, family(fixture).size());
        }
    }

    @Test
    void familyAndUserRevocationPersist() throws Exception {
        Fixture first = fixture();
        Fixture sameFamily = session(first.token().getUserId(), first.token().getFamilyId());
        Fixture secondFamily = session(first.token().getUserId(), UUID.randomUUID().toString());
        Fixture otherUser = fixture();
        repository.save(sameFamily.token());
        repository.save(secondFamily.token());

        repository.revokeFamily(first.token().getFamilyId());
        assertTrue(persistedRevocation(first));
        assertTrue(persistedRevocation(sameFamily));
        assertFalse(persistedRevocation(secondFamily));
        assertFalse(persistedRevocation(otherUser));

        repository.revokeAllUserTokens(first.token().getUserId());
        assertTrue(persistedRevocation(secondFamily));
        assertFalse(persistedRevocation(otherUser));
    }

    @Test
    void technicalFailureDoesNotIssueSession() throws Exception {
        Fixture parent = fixture();
        doReturn(ApiFutures.immediateFailedFuture(new IllegalStateException("Firestore test transaction failure")))
                .when(firestore).runTransaction(any());
        refused(submit("/api/auth/refresh", parent).getResponse(), 503);
        assertEquals(1, family(parent).size());
        assertFalse(persistedRevocation(parent));
    }

    @Test
    void expiredParentCannotRotateFromStaleRead() throws Exception {
        Fixture parent = fixture();
        parent.ref(firestore).update("expiresAt", Timestamp.ofTimeSecondsAndNanos(1, 0)).get();
        Fixture proposed = session(parent.token().getUserId(), parent.token().getFamilyId());
        assertEquals(RotationResult.INVALID, repository.rotateToken(parent.token(), proposed.token()));
        assertEquals(1, family(parent).size());
    }

    @Test
    void logoutStillRevokesPresentedRefresh() throws Exception {
        Fixture parent = fixture();
        var logout = submit("/api/auth/logout", parent).getResponse();
        assertEquals(204, logout.getStatus());
        var cookie = logout.getCookie("refreshToken");
        assertTrue(cookie != null && cookie.getValue().isEmpty() && cookie.getMaxAge() == 0);
        assertTrue(persistedRevocation(parent));
        refused(submit("/api/auth/refresh", parent).getResponse(), 401);
    }

    @Test
    void webRegistrationToLogoutContract() throws Exception {
        var message = new MimeMessage((Session) null);
        doReturn(message).when(mailSender).createMimeMessage();
        String email = UUID.randomUUID() + "@example.test";
        String password = "Aa7!" + UUID.randomUUID();
        var registration = mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("email", email, "password", password,
                                "firstName", "Test", "lastName", "Client"))))
                .andReturn().getResponse();
        assertEquals(201, registration.getStatus());
        String userId = json.readTree(registration.getContentAsByteArray()).path("user").path("id").asText();
        assertFalse(userId.isBlank());
        assertFalse(registration.containsHeader(HttpHeaders.SET_COOKIE));
        assertFalse(json.readTree(registration.getContentAsByteArray()).hasNonNull("accessToken"));

        byte[] credentials = json.writeValueAsBytes(Map.of("email", email, "password", password));
        refused(mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(credentials)).andReturn().getResponse(), 403);
        Fixture previousSession = session(userId, UUID.randomUUID().toString());
        repository.save(previousSession.token());
        refused(submit("/api/auth/refresh", previousSession).getResponse(), 403);
        assertEquals(1, family(previousSession).size());
        assertFalse(persistedRevocation(previousSession));

        String oldAccess = jwt.generateAccessToken(userId, email, "ROLE_CLIENT");
        assertEquals(401, mvc.perform(get("/api/users/profile")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + oldAccess)).andReturn().getResponse().getStatus());

        var resentMessage = new MimeMessage((Session) null);
        doReturn(resentMessage).when(mailSender).createMimeMessage();
        assertEquals(200, mvc.perform(post("/api/auth/resend-verification").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("email", email))))
                .andReturn().getResponse().getStatus());
        assertNotNull(mailToken(message));
        String verification = mailToken(resentMessage);
        assertNotNull(verification);
        assertEquals(200, mvc.perform(get("/api/auth/verify-email").param("token", verification))
                .andReturn().getResponse().getStatus());

        var login = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("email", email, "password", password))))
                .andReturn().getResponse();
        assertEquals(200, login.getStatus());
        assertTrue(json.readTree(login.getContentAsByteArray()).path("user").path("emailVerified").asBoolean());
        var renewed = submit("/api/auth/refresh", login.getCookie("refreshToken").getValue()).getResponse();
        assertEquals(200, renewed.getStatus());
        String access = json.readTree(renewed.getContentAsByteArray()).path("accessToken").asText();
        assertFalse(access.isBlank());
        assertTrue(json.readTree(renewed.getContentAsByteArray()).path("user").path("emailVerified").asBoolean());
        var profile = mvc.perform(get("/api/users/profile").header(HttpHeaders.AUTHORIZATION, "Bearer " + access))
                .andReturn().getResponse();
        assertEquals(200, profile.getStatus());
        var profileBody = json.readTree(profile.getContentAsByteArray());
        assertTrue(userId.equals(profileBody.path("id").asText()));
        assertTrue(profileBody.path("emailVerified").asBoolean());
        String activeRefresh = renewed.getCookie("refreshToken").getValue();
        assertEquals(204, submit("/api/auth/logout", activeRefresh).getResponse().getStatus());
        refused(submit("/api/auth/refresh", activeRefresh).getResponse(), 401);
    }

    private String mailToken(Part part) throws Exception {
        Object content = part.getContent();
        if (content instanceof Multipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                String candidate = mailToken(multipart.getBodyPart(i));
                if (candidate != null) {
                    return candidate;
                }
            }
        } else if (content instanceof String body) {
            var match = Pattern.compile("[?]token=([a-f0-9]{64})").matcher(body);
            if (match.find()) {
                return match.group(1);
            }
        }
        return null;
    }

    private Fixture fixture() throws Exception {
        String userId = UUID.randomUUID().toString();
        Timestamp now = Timestamp.now();
        var user = new UserDocument(userId, userId + "@example.test", "unused", "Test", "Session",
                "ROLE_CLIENT", "ACTIVE", 0, null, 1, now, now, null);
        user.setEmailVerified(true);
        firestore.collection("users").document(userId).create(user).get();
        Fixture fixture = session(userId, UUID.randomUUID().toString());
        repository.save(fixture.token());
        return fixture;
    }

    private Fixture session(String userId, String familyId) {
        String raw = UUID.randomUUID().toString();
        var token = new RefreshTokenDocument(UUID.randomUUID().toString(), userId,
                FirestoreRefreshTokenRepository.hashToken(raw), familyId, false,
                Timestamp.ofTimeSecondsAndNanos(Instant.now().plusSeconds(3600).getEpochSecond(), 0),
                Timestamp.now(), null, null, null);
        return new Fixture(raw, token);
    }

    private List<? extends DocumentSnapshot> family(Fixture fixture) throws Exception {
        return firestore.collection("refresh_tokens").whereEqualTo("familyId", fixture.token().getFamilyId())
                .get().get().getDocuments();
    }

    private boolean persistedRevocation(Fixture fixture) throws Exception {
        return Boolean.TRUE.equals(fixture.ref(firestore).get().get().getBoolean("revoked"));
    }

    private MvcResult submit(String endpoint, Fixture fixture) throws Exception {
        return submit(endpoint, fixture.raw());
    }

    private MvcResult submit(String endpoint, String raw) throws Exception {
        return mvc.perform(post(endpoint).cookie(new Cookie("refreshToken", raw))).andReturn();
    }

    private void refused(MockHttpServletResponse response, int status) throws Exception {
        assertEquals(status, response.getStatus());
        assertFalse(response.containsHeader(HttpHeaders.SET_COOKIE));
        assertFalse(json.readTree(response.getContentAsByteArray()).has("accessToken"));
    }
}
