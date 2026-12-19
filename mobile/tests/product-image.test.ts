import { ReadableStream } from 'node:stream/web';
import { approvedImageUrl, getImageDataUri } from '../src/features/catalog/product-image';

const url = 'https://images.unsplash.com/photo-abc?w=800&q=80';

afterEach(() => {
  jest.restoreAllMocks();
});

it.each([
  'http://images.unsplash.com/photo-abc',
  'https://images.unsplash.com.example/photo-abc',
  'https://images.unsplash.com@private.example/photo-abc',
  'https://personne@images.unsplash.com/photo-abc',
  'https://images.unsplash.com:8080/photo-abc',
  'https://images.unsplash.com\\@example.test/photo-abc',
  'https://images.unsplash.com/photo-abc#fragment',
  'https://images.unsplash.com/',
  'file:///etc/exemple',
  'data:image/png;base64,abcd',
])('rejette une URL d’image hors politique (%s)', (input) => {
  expect(approvedImageUrl(input)).toBeNull();
});

function imageResponse({
  address = url,
  redirected = false,
  mime = 'image/jpeg',
  bytes = new Uint8Array([255, 216, 255, 0]),
  length,
}: {address?: string; redirected?: boolean; mime?: string; bytes?: Uint8Array; length?: number} = {}) {
  const response = new Response(null, { headers: {
    'content-type': mime,
    ...(length === undefined ? {} : { 'content-length': String(length) }),
  } });
  return Object.defineProperties(response, {
    url: { value: address },
    redirected: { value: redirected },
    body: { value: new ReadableStream({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    }) },
  });
}

it('charge l’image avec HTTPS et convertit les octets sans requête secondaire', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(imageResponse());
  await expect(getImageDataUri(url, new AbortController().signal)).resolves.toBe('data:image/jpeg;base64,/9j/AA==');
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith(url, expect.objectContaining({ redirect: 'error', credentials: 'omit' }));
});

it('rejette les redirections et les formats actifs', async () => {
  jest.spyOn(global, 'fetch')
    .mockResolvedValueOnce(imageResponse({ redirected: true }))
    .mockResolvedValueOnce(imageResponse({ address: 'https://example.test/photo-abc' }))
    .mockResolvedValueOnce(imageResponse({ mime: 'image/svg+xml' }));
  for (let i = 0; i < 3; i++) {
    await expect(getImageDataUri(url, new AbortController().signal)).rejects.toThrow('Image indisponible');
  }
});

it('limite l’en-tête de taille et la taille réellement reçue', async () => {
  const size = 1024 * 1024 + 1;
  jest.spyOn(global, 'fetch')
    .mockResolvedValueOnce(imageResponse({ length: size }))
    .mockResolvedValueOnce(imageResponse({ bytes: new Uint8Array(size) }));
  await expect(getImageDataUri(url, new AbortController().signal)).rejects.toThrow('Image indisponible');
  await expect(getImageDataUri(url, new AbortController().signal)).rejects.toThrow('Image trop grande');
});
