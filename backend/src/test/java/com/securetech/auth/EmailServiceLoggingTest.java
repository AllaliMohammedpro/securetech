package com.securetech.auth;

import com.securetech.auth.service.EmailService;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(OutputCaptureExtension.class)
class EmailServiceLoggingTest {

    @Test
    void confirmationAndResetExcludeMessageContentAndSmtpErrorsFromLogs(CapturedOutput output) {
        JavaMailSender sender = mock(JavaMailSender.class);
        when(sender.createMimeMessage()).thenAnswer(call -> new MimeMessage((Session) null));
        var email = new EmailService(sender, "sender@example.test",
                "http://127.0.0.1/verify-email", "http://127.0.0.1/reset-password");
        String recipient = "fixture@example.test";
        String confirmation = UUID.randomUUID().toString();
        String reset = UUID.randomUUID().toString();

        email.sendVerificationEmail(recipient, "Fixture", confirmation);
        email.sendPasswordResetEmail(recipient, "Fixture", reset);
        verify(sender, times(2)).send(any(MimeMessage.class));

        doThrow(new MailSendException("Reply included " + confirmation + " and " + reset))
                .when(sender).send(any(MimeMessage.class));
        email.sendVerificationEmail(recipient, "Fixture", confirmation);
        email.sendPasswordResetEmail(recipient, "Fixture", reset);
        verify(sender, times(4)).send(any(MimeMessage.class));

        assertFalse(output.getAll().contains(confirmation));
        assertFalse(output.getAll().contains(reset));
        assertFalse(output.getAll().contains(recipient));
        assertFalse(output.getAll().contains("?token="));
    }
}
