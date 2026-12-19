import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { WelcomeScreen } from '../src/features/status/WelcomeScreen';
import { fetchBackendStatus, StatusError } from '../src/services/backend-status';

jest.mock('expo-router', () => ({ Link: 'Text' }));

jest.mock('../src/services/backend-status', () => ({
  ...jest.requireActual('../src/services/backend-status'),
  fetchBackendStatus: jest.fn(),
}));

const fetchStatus = jest.mocked(fetchBackendStatus);
const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 48, left: 0, right: 0, bottom: 34 },
};

function renderScreen() {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <WelcomeScreen />
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  fetchStatus.mockReset();
});

it('montre une vérification en cours puis la connexion', async () => {
  let resolveStatus: ((result: { application: 'SecureTech'; status: 'UP' }) => void) | undefined;
  fetchStatus.mockImplementation(() => new Promise((resolve) => {
    resolveStatus = resolve;
  }));

  await renderScreen();
  expect(screen.getByText('Vérification en cours')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Vérifier la connexion' })).toBeDisabled();

  await act(async () => {
    resolveStatus?.({ application: 'SecureTech', status: 'UP' });
  });
  expect(await screen.findByText('Connecté à SecureTech')).toBeOnTheScreen();
});

it('permet de réessayer après une erreur', async () => {
  fetchStatus
    .mockRejectedValueOnce(new StatusError('network'))
    .mockResolvedValueOnce({ application: 'SecureTech', status: 'UP' });

  await renderScreen();
  expect(await screen.findByRole('alert')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Réessayer' }));
  expect(await screen.findByText('Connecté à SecureTech')).toBeOnTheScreen();
  expect(fetchStatus).toHaveBeenCalledTimes(2);
});

it('utilise uniquement HTTPS quand l’origine de diagnostic est configurée', async () => {
  const previous = process.env.EXPO_PUBLIC_HTTPS_PROBE_URL;
  process.env.EXPO_PUBLIC_HTTPS_PROBE_URL = 'https://192.168.1.10:18443';
  fetchStatus.mockResolvedValue({ application: 'SecureTech', status: 'UP' });
  try {
    await renderScreen();
    expect(await screen.findByText('Diagnostic HTTPS du serveur')).toBeOnTheScreen();
    expect(fetchStatus).toHaveBeenCalledWith('https://192.168.1.10:18443', false, expect.anything());
  } finally {
    if (previous === undefined) delete process.env.EXPO_PUBLIC_HTTPS_PROBE_URL;
    else process.env.EXPO_PUBLIC_HTTPS_PROBE_URL = previous;
  }
});
