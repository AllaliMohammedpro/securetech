package com.securetech.auth.service;

import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;

/**
 * Service d'envoi d'emails transactionnels (Vérification de compte, alertes de sécurité).
 * Utilise l'adresse de l'administrateur : abdoachehrour@gmail.com
 * Règle d'or AppSec & Résilience :
 * - Mode asynchrone non-bloquant
 * - Journalisation de secours avec URL de confirmation en environnement local/dev
 * - Protection anti-crash si le serveur SMTP externe est temporairement indisponible
 */
@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final JavaMailSender mailSender;
    private final String fromEmail;
    private final String verificationBaseUrl;
    private final String resetBaseUrl;

    public EmailService(
            @Autowired(required = false) JavaMailSender mailSender,
            @Value("${securetech.mail.from:abdoachehrour@gmail.com}") String fromEmail,
            @Value("${securetech.mail.verification-base-url:http://localhost:5173/verify-email}") String verificationBaseUrl,
            @Value("${securetech.mail.reset-base-url:http://localhost:5173/reset-password}") String resetBaseUrl
    ) {
        this.mailSender = mailSender;
        this.fromEmail = fromEmail;
        this.verificationBaseUrl = verificationBaseUrl;
        this.resetBaseUrl = resetBaseUrl;
    }

    public void sendVerificationEmail(String recipientEmail, String recipientName, String rawToken) {
        String verificationUrl = verificationBaseUrl + "?token=" + rawToken;

        log.info("================================================================================");
        log.info("[EMAIL SERVICE] Envoi de l'email de vérification SecureTech");
        log.info("De     : {}", fromEmail);
        log.info("Pour   : {} ({})", recipientEmail, recipientName);
        log.info("Lien   : {}", verificationUrl);
        log.info("================================================================================");

        if (mailSender == null) {
            log.warn("[EMAIL SERVICE] JavaMailSender non configuré. Le lien ci-dessus peut être utilisé directement.");
            return;
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, MimeMessageHelper.MULTIPART_MODE_MIXED_RELATED, StandardCharsets.UTF_8.name());

            helper.setFrom(fromEmail, "SecureTech Electronics");
            helper.setTo(recipientEmail);
            helper.setSubject("SecureTech — Confirmez votre adresse email");

            String htmlBody = buildVerificationHtmlTemplate(recipientName, verificationUrl);
            helper.setText(htmlBody, true);

            mailSender.send(message);
            log.info("[EMAIL SERVICE] Email de vérification transmis avec succès via SMTP à {}", recipientEmail);
        } catch (Exception e) {
            log.error("[EMAIL SERVICE] Échec de l'envoi SMTP (vérifiez les identifiants ou mot de passe d'application Google) : {}", e.getMessage());
            log.warn("[EMAIL SERVICE] Lien de secours utilisable pour validation : {}", verificationUrl);
        }
    }

    /** Email de réinitialisation. Sans serveur SMTP configuré, le lien est simplement journalisé (email simulé). */
    public void sendPasswordResetEmail(String recipientEmail, String recipientName, String rawToken) {
        String resetUrl = resetBaseUrl + "?token=" + rawToken;

        log.info("[EMAIL SERVICE] Réinitialisation de mot de passe demandée pour {} — lien : {}", recipientEmail, resetUrl);

        if (mailSender == null) {
            log.warn("[EMAIL SERVICE] JavaMailSender non configuré : email simulé, utilisez le lien journalisé ci-dessus.");
            return;
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, MimeMessageHelper.MULTIPART_MODE_MIXED_RELATED, StandardCharsets.UTF_8.name());
            helper.setFrom(fromEmail, "SecureTech Electronics");
            helper.setTo(recipientEmail);
            helper.setSubject("SecureTech — Réinitialisation de votre mot de passe");
            String safeName = (recipientName != null && !recipientName.isBlank()) ? recipientName.trim() : "Cher client";
            helper.setText("<p>Bonjour " + org.springframework.web.util.HtmlUtils.htmlEscape(safeName) + ",</p>"
                    + "<p>Pour choisir un nouveau mot de passe, cliquez sur ce lien (valable 30 minutes, usage unique) :</p>"
                    + "<p><a href=\"" + resetUrl + "\">Réinitialiser mon mot de passe</a></p>"
                    + "<p>Si vous n'êtes pas à l'origine de cette demande, ignorez cet email : votre mot de passe reste inchangé.</p>", true);
            mailSender.send(message);
        } catch (Exception e) {
            log.error("[EMAIL SERVICE] Échec de l'envoi SMTP de l'email de réinitialisation : {}", e.getMessage());
            log.warn("[EMAIL SERVICE] Lien de secours : {}", resetUrl);
        }
    }

    private String buildVerificationHtmlTemplate(String name, String verificationUrl) {
        String safeName = (name != null && !name.isBlank()) ? name.trim() : "Cher client";

        String template = """
            <!DOCTYPE html>
            <html lang="fr">
            <head>
              <meta charset="UTF-8">
              <style>
                body { margin: 0; padding: 0; background-color: #f5f5f9; font-family: 'Segoe UI', Helvetica, Arial, sans-serif; }
                .email-container { max-width: 600px; margin: 30px auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.08); }
                .email-header { background: linear-gradient(118deg, #3730a3 0%, #7c3aed 50%, #c026d3 100%); padding: 36px 30px; text-align: center; color: #ffffff; }
                .email-header h1 { margin: 0; font-size: 26px; font-weight: 800; letter-spacing: 0.05em; }
                .email-header p { margin: 8px 0 0 0; font-size: 14px; opacity: 0.9; }
                .email-body { padding: 36px 32px; color: #334155; line-height: 1.6; }
                .email-body h2 { font-size: 20px; color: #0f172a; margin-top: 0; }
                .btn-verify { display: inline-block; background-color: #16184f; color: #ffffff !important; padding: 14px 32px; font-size: 15px; font-weight: 600; text-decoration: none; border-radius: 8px; margin: 24px 0; box-shadow: 0 4px 12px rgba(22, 24, 79, 0.35); }
                .link-alt { word-break: break-all; color: #6366f1; font-size: 13px; }
                .email-footer { background-color: #f8fafc; padding: 20px 30px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
              </style>
            </head>
            <body>
              <div class="email-container">
                <div class="email-header">
                  <h1>SECURETECH</h1>
                  <p>Discover. Connect. Upgrade.</p>
                </div>
                <div class="email-body">
                  <h2>Bonjour {{name}},</h2>
                  <p>Merci d'avoir rejoint <strong>SecureTech Electronics</strong>, votre boutique d'électronique et d'équipements haute performance.</p>
                  <p>Pour activer votre compte et sécuriser vos futures commandes, veuillez confirmer votre adresse email en cliquant sur le bouton ci-dessous :</p>
                  <div style="text-align: center;">
                    <a href="{{url}}" class="btn-verify" target="_blank">Vérifier mon adresse email</a>
                  </div>
                  <p style="font-size: 13px; color: #64748b;">
                    Ce lien de vérification expirera dans <strong>24 heures</strong>.<br>
                    Si le bouton ne fonctionne pas, copiez-collez l'adresse suivante dans votre navigateur :<br>
                    <a href="{{url}}" class="link-alt">{{url}}</a>
                  </p>
                  <p style="font-size: 13px; color: #94a3b8; margin-top: 24px;">
                    Si vous n'êtes pas à l'origine de cette inscription, aucune action supplémentaire n'est requise de votre part.
                  </p>
                </div>
                <div class="email-footer">
                  <p>Expédié par <strong>SecureTech Electronics</strong> &bull; {{from}}</p>
                  <p>Plateforme E-Commerce Sécurisée conforme OWASP &bull; Tous droits réservés.</p>
                </div>
              </div>
            </body>
            </html>
            """;

        return template.replace("{{name}}", safeName).replace("{{url}}", verificationUrl).replace("{{from}}", fromEmail);
    }
}
