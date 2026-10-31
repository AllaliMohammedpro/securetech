import { describe, expect, it } from 'vitest';
import { checkPasswordPolicy, isValidEmail, sanitizeHtml } from './security';

describe('Frontend AppSec Security Utils', () => {
  describe('sanitizeHtml', () => {
    it('returns empty string on null or non-string inputs', () => {
      expect(sanitizeHtml(null)).toBe('');
      expect(sanitizeHtml(undefined)).toBe('');
      expect(sanitizeHtml(123)).toBe('');
    });

    it('escapes dangerous HTML characters to prevent XSS injections', () => {
      const malicious = '<script>alert("xss & stolen=\'cookie\'")</script>/';
      const sanitized = sanitizeHtml(malicious);
      expect(sanitized).toBe('&lt;script&gt;alert(&quot;xss &amp; stolen=&#x27;cookie&#x27;&quot;)&lt;&#x2F;script&gt;&#x2F;');
      expect(sanitized).not.toContain('<');
      expect(sanitized).not.toContain('>');
    });
  });

  describe('isValidEmail', () => {
    it('validates proper email formats', () => {
      expect(isValidEmail('alice@securetech.com')).toBe(true);
      expect(isValidEmail('admin.user+test@sub.domain.org')).toBe(true);
    });

    it('rejects invalid or blank emails', () => {
      expect(isValidEmail('')).toBe(false);
      expect(isValidEmail(null)).toBe(false);
      expect(isValidEmail('not-an-email')).toBe(false);
      expect(isValidEmail('@missinguser.com')).toBe(false);
      expect(isValidEmail('user@missingtld')).toBe(false);
    });
  });

  describe('checkPasswordPolicy', () => {
    it('accepts compliant strong passwords', () => {
      const result = checkPasswordPolicy('StrongPass123!@#');
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('rejects null or empty passwords', () => {
      const result = checkPasswordPolicy('');
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Le mot de passe est obligatoire.');
    });

    it('detects violations of complexity policy', () => {
      const weak = checkPasswordPolicy('short');
      expect(weak.isValid).toBe(false);
      expect(weak.errors).toContain('Au moins 12 caractères requis.');
      expect(weak.errors).toContain('Au moins une lettre majuscule.');
      expect(weak.errors).toContain('Au moins un chiffre.');
      expect(weak.errors).toContain('Au moins un caractère spécial.');
    });

    it('detects exceeding max password length', () => {
      const tooLong = 'A1!'.repeat(25); // 75 chars > 64
      const result = checkPasswordPolicy(tooLong);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Maximum 64 caractères autorisés.');
    });
  });
});

