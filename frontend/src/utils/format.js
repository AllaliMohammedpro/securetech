/**
 * Formatage d'affichage et extraction des messages d'erreur de l'API.
 */

/**
 * Formate un montant en dirhams (ex: "MAD 1,479.00"). Le montant vient de l'API tel quel :
 * aucune conversion implicite n'est appliquée.
 */
export function formatMAD(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value)) return 'MAD 0.00';
  return 'MAD ' + value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Code HTTP d'une erreur : l'intercepteur Axios (services/api.js) renvoie un Error normalisé
 * avec `status` ; une erreur Axios brute porte `response.status`.
 */
export function apiErrorStatus(err) {
  return err?.status ?? err?.response?.status;
}

/**
 * Message lisible à partir d'une erreur de l'API (format ApiErrorResponse du backend).
 * Gère l'erreur normalisée par l'intercepteur (`status`, `message`, `validationErrors`) et l'erreur Axios brute.
 * Les erreurs de validation champ par champ sont concaténées ; aucun détail technique n'est affiché.
 */
export function apiErrorMessage(err, fallback = 'Une erreur est survenue. Veuillez réessayer.') {
  const validation = err?.validationErrors ?? err?.response?.data?.validationErrors;
  if (validation && typeof validation === 'object') {
    const details = Object.values(validation).filter((v) => typeof v === 'string');
    if (details.length > 0) return details.join(' ');
  }
  const rawMessage = err?.response?.data?.message ?? (err?.status ? err.message : undefined);
  if (typeof rawMessage === 'string' && rawMessage) return rawMessage;
  return fallback;
}
