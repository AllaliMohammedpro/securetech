const allowedOrigin = 'https://images.unsplash.com';
const maxBytes = 1024 * 1024;
const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const base64Alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function approvedImageUrl(input: string | null): string | null {
  if (!input || input.length > 1024 || input !== input.trim() || /[\\\p{Cc}]/u.test(input)) {
    return null;
  }
  try {
    const url = new URL(input);
    if (url.origin !== allowedOrigin || url.username || url.password || url.hash || url.pathname === '/') {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}

export async function getImageDataUri(input: string, signal: AbortSignal): Promise<string> {
  const url = approvedImageUrl(input);
  if (!url) {
    throw new Error('Image indisponible');
  }

  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'image/jpeg,image/png,image/webp,image/avif' },
    redirect: 'error',
    credentials: 'omit',
    signal,
  });
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? '';
  if (!response.ok || response.redirected || response.url !== url || !allowedTypes.has(type) ||
      Number(response.headers.get('content-length')) > maxBytes || !response.body) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error('Image indisponible');
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      total += value.length;
      if (total > maxBytes) {
        throw new Error('Image trop grande');
      }
      chunks.push(value);
    }
    if (total === 0) {
      throw new Error('Image vide');
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let position = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, position);
    position += chunk.length;
  }

  // Hermes does not require a browser btoa global to render a data URI.
  let encoded = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index];
    const second = bytes[index + 1] ?? 0;
    const third = bytes[index + 2] ?? 0;
    encoded += base64Alphabet[first >> 2];
    encoded += base64Alphabet[((first & 3) << 4) | (second >> 4)];
    encoded += index + 1 < bytes.length ? base64Alphabet[((second & 15) << 2) | (third >> 6)] : '=';
    encoded += index + 2 < bytes.length ? base64Alphabet[third & 63] : '=';
  }
  return 'data:' + type + ';base64,' + encoded;
}
