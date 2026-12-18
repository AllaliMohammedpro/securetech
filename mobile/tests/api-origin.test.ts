import { parseApiOrigin } from '../src/config/api-origin';

describe('configuration du serveur SecureTech', () => {
  it('autorise le HTTP sur une IPv4 privée pour le développement', () => {
    expect(parseApiOrigin(' http://172.20.10.4:18080/ ', true)).toBe('http://172.20.10.4:18080');
  });

  it('exige HTTPS hors développement', () => {
    expect(parseApiOrigin('http://172.20.10.4:18080', false)).toBeNull();
    expect(parseApiOrigin('https://securetech.example', false)).toBe('https://securetech.example');
  });

  it.each([
    undefined,
    'ftp://192.168.1.9',
    'http://8.8.8.8',
    'http://172.32.1.4',
    'http://172.20.10.4/api',
    'https://securetech.example?version=1',
    'https://securetech.example#status',
    'https://guest@securetech.example',
  ])('refuse une origine invalide (%s)', (value) => {
    expect(parseApiOrigin(value, true)).toBeNull();
  });
});
