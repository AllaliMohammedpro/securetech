/**
 * Utilitaires de sécurité frontend (AppSec Hardening).
 * Règle d'or : La validation côté client est une aide ergonomique,
 * la sécurité absolue est toujours garantie côté serveur.
 */

/**
 * Assainit une chaîne de caractères pour prévenir les attaques XSS par injection HTML.
 * @param {string} str Chaîne non sécurisée
 * @returns {string} Chaîne échappée
 */
export function sanitizeHtml(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

/**
 * Valide le format d'un email selon une regex stricte.
 * @param {string} email
 * @returns {boolean}
 */
export function isValidEmail(email) {
  if (!email || typeof email !== 'string') return false;
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return emailRegex.test(email.trim());
}

/**
 * Vérifie les critères de robustesse d'un mot de passe :
 * - Minimum 12 caractères
 * - Maximum 64 caractères (anti DoS hachage)
 * - Au moins 1 majuscule, 1 minuscule, 1 chiffre et 1 symbole
 * @param {string} password
 * @returns {{isValid: boolean, errors: string[]}}
 */
export function checkPasswordPolicy(password) {
  const errors = [];
  if (!password) {
    return { isValid: false, errors: ['Le mot de passe est obligatoire.'] };
  }
  if (password.length < 12) {
    errors.push('Au moins 12 caractères requis.');
  }
  if (password.length > 64) {
    errors.push('Maximum 64 caractères autorisés.');
  }
  if (!/[A-Z]/.test(password)) {
    errors.push('Au moins une lettre majuscule.');
  }
  if (!/[a-z]/.test(password)) {
    errors.push('Au moins une lettre minuscule.');
  }
  if (!/[0-9]/.test(password)) {
    errors.push('Au moins un chiffre.');
  }
  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)) {
    errors.push('Au moins un caractère spécial.');
  }
  return {
    isValid: errors.length === 0,
    errors
  };
}
