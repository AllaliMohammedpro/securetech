package com.securetech.auth;

import com.google.cloud.Timestamp;
import com.securetech.auth.model.UserDocument;
import com.securetech.auth.repository.FirestoreUserRepository;
import com.securetech.exception.BusinessRuleException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.ActiveProfiles;

import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * [SEC-015] Test de concurrence atomique sur l'unicité des adresses email.
 * Prouve qu'en cas d'inscriptions simultanées (Race Condition multi-thread),
 * la transaction Firestore avec document de réservation 'email_reservations' garantit
 * qu'un seul compte est créé et que le second est rejeté par un conflit 409.
 */
@SpringBootTest
@ActiveProfiles("test")
class EmailReservationConcurrencyTest {

    @Autowired
    private FirestoreUserRepository userRepository;

    @Test
    @DisplayName("[SEC-015] Inscription concurrente avec le même email : exactement une transaction réussit, la seconde est rejetée")
    void testConcurrentEmailRegistrationGuaranteesUniqueness() throws InterruptedException {
        String testEmail = "race." + UUID.randomUUID() + "@securetech.local";
        int threadCount = 2;

        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        CountDownLatch readyLatch = new CountDownLatch(threadCount);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threadCount);

        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger conflictCount = new AtomicInteger(0);

        for (int i = 0; i < threadCount; i++) {
            final int index = i;
            executor.submit(() -> {
                UserDocument user = new UserDocument(
                        "concurrent-user-" + index + "-" + UUID.randomUUID(),
                        testEmail,
                        "$2a$12$hashedPasswordPlaceholderForTest",
                        "Concurrent",
                        "Tester" + index,
                        null,
                        "ROLE_CLIENT",
                        "ACTIVE",
                        0,
                        null,
                        1L,
                        Timestamp.now(),
                        Timestamp.now(),
                        null
                );

                readyLatch.countDown();
                try {
                    // Attente synchrone du signal de départ pour frapper la base au même instant
                    startLatch.await();
                    userRepository.createWithEmailReservation(user);
                    successCount.incrementAndGet();
                } catch (BusinessRuleException e) {
                    if (e.getStatus() == HttpStatus.CONFLICT) {
                        conflictCount.incrementAndGet();
                    }
                } catch (Exception e) {
                    // Erreur inattendue
                } finally {
                    doneLatch.countDown();
                }
            });
        }

        // Attendre que les deux threads soient prêts
        assertTrue(readyLatch.await(5, TimeUnit.SECONDS), "Les threads doivent être prêts.");
        // Déclencher les requêtes simultanées
        startLatch.countDown();
        // Attendre la fin des deux exécutions
        assertTrue(doneLatch.await(10, TimeUnit.SECONDS), "Les transactions doivent terminer dans le délai imparti.");
        executor.shutdown();

        // Vérification stricte : exactement 1 succès et 1 conflit
        assertEquals(1, successCount.get(), "Exactement une seule inscription concurrente doit réussir.");
        assertEquals(1, conflictCount.get(), "La seconde transaction concurrente doit échouer avec conflit 409.");
    }
}
