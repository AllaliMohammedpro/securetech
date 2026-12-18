const privatePrefixes = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.)/;
const ipv4 = /^\d{1,3}(\.\d{1,3}){3}$/;

export function isPrivateIPv4(address: string): boolean {
  return ipv4.test(address) &&
    address.split('.').every((byte) => Number(byte) <= 255) &&
    privatePrefixes.test(address);
}

export function parseApiOrigin(value: string | undefined, development: boolean): string | null {
  if (!value?.trim()) {
    return null;
  }

  try {
    const url = new URL(value.trim());
    if (
      url.username || url.password || url.search || url.hash ||
      (url.pathname !== '' && url.pathname !== '/')
    ) {
      return null;
    }

    if (url.protocol === 'https:' && url.hostname) {
      return url.origin;
    }

    if (development && url.protocol === 'http:' && isPrivateIPv4(url.hostname)) {
      return url.origin;
    }
  } catch {
    return null;
  }

  return null;
}
