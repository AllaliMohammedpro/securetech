import api from './api';
import { normalizeProduct } from './productsApi';

/** Assistant de recommandation : seule la question est envoyée, la clé IA reste côté serveur. */
export async function askAssistant(question) {
  const { data } = await api.post('/assistant/recommend', { question });
  return {
    answer: data.answer || '',
    products: (data.products || []).map(normalizeProduct),
    source: data.source,
  };
}
