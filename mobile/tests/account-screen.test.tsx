import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AccountScreen } from '../src/features/account/AccountScreen';
import { AuthProvider } from '../src/features/account/AuthProvider';
import { AuthFailure, createAuthApi, type AuthApi, authWebUrl } from '../src/features/account/auth-api';
import { sessionRestoreGuard } from '../src/features/account/session-restore-guard';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('../src/features/account/auth-api', () => ({
  ...jest.requireActual('../src/features/account/auth-api'),
  createAuthApi: jest.fn(),
}));
jest.mock('../src/features/account/session-restore-guard', () => ({
  sessionRestoreGuard: { isBlocked: jest.fn(), block: jest.fn(), unblock: jest.fn() },
}));

const user = { id: 'fixture', email: 'mobile@example.test', firstName: 'Test', lastName: 'Mobile',
  phoneNumber: null, emailVerified: true };
const api = {
  login: jest.fn<ReturnType<AuthApi['login']>, Parameters<AuthApi['login']>>(), register: jest.fn<ReturnType<AuthApi['register']>, Parameters<AuthApi['register']>>(),
  refresh: jest.fn<ReturnType<AuthApi['refresh']>, Parameters<AuthApi['refresh']>>(), logout: jest.fn<ReturnType<AuthApi['logout']>, Parameters<AuthApi['logout']>>(),
  profile: jest.fn<ReturnType<AuthApi['profile']>, Parameters<AuthApi['profile']>>(), updateProfile: jest.fn<ReturnType<AuthApi['updateProfile']>, Parameters<AuthApi['updateProfile']>>(),
  resend: jest.fn<ReturnType<AuthApi['resend']>, Parameters<AuthApi['resend']>>(), forgot: jest.fn<ReturnType<AuthApi['forgot']>, Parameters<AuthApi['forgot']>>(),
};

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(createAuthApi).mockReturnValue(api);
  api.refresh.mockRejectedValue(new AuthFailure(401));
});

async function open() {
  return render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 48, left: 0, right: 0, bottom: 34 },
    }}>
      <AuthProvider><AccountScreen /></AuthProvider>
    </SafeAreaProvider>,
  );
}

async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
}

async function fill(label: string, value: string) {
  await fireEvent.changeText(screen.getByLabelText(label), value);
}

it('bloque un formulaire invalide avant tout appel réseau', async () => {
  await open();
  await press('Se connecter');
  expect(await screen.findByText('Saisis une adresse e-mail valide.')).toBeOnTheScreen();
  expect(api.login).not.toHaveBeenCalled();
});

it('affiche une erreur pour de mauvais identifiants et efface le mot de passe', async () => {
  api.login.mockRejectedValueOnce(new AuthFailure(401));
  await open();
  await fill('Adresse e-mail', user.email);
  await fill('Mot de passe', 'fixture');
  await press('Se connecter');
  expect(await screen.findByText('Identifiants incorrects ou session expirée.')).toBeOnTheScreen();
  expect(screen.getByLabelText('Mot de passe').props.value).toBe('');
});

it('redirige un compte non confirmé vers le renvoi et vérifie l’adresse utilisée', async () => {
  api.login.mockRejectedValueOnce(new AuthFailure(403, true));
  await open();
  await fill('Adresse e-mail', user.email);
  await fill('Mot de passe', 'fixture');
  await press('Se connecter');
  expect(await screen.findByText('Confirmer mon adresse')).toBeOnTheScreen();
  await press('Renvoyer l’e-mail');
  expect(api.resend).toHaveBeenCalledWith(user.email);
});

it('affiche la confirmation après une inscription sans session puis le flux de récupération', async () => {
  api.register.mockResolvedValueOnce(null);
  await open();
  await press('Créer un compte');
  await fill('Prénom', 'Test');
  await fill('Nom', 'Mobile');
  await fill('Adresse e-mail', user.email);
  await fill('Mot de passe', 'Test-Fixture7!');
  await fill('Confirmer le mot de passe', 'autre');
  await press('Créer mon compte');
  expect(api.register).not.toHaveBeenCalled();
  await fill('Confirmer le mot de passe', 'Test-Fixture7!');
  await press('Créer mon compte');
  expect(await screen.findByText('Confirmer mon adresse')).toBeOnTheScreen();
  expect(api.profile).not.toHaveBeenCalled();
  await press('Retour à la connexion');
  await press('Mot de passe oublié');
  await press('Envoyer le lien');
  expect(api.forgot).toHaveBeenCalledWith(user.email);
  expect(await screen.findByText('Si un compte correspond à cette adresse, tu recevras un lien de récupération.')).toBeOnTheScreen();
});

it('charge le profil, valide le téléphone, enregistre les modifications puis ferme la session', async () => {
  api.refresh.mockResolvedValueOnce({ accessToken: 'fixture.jwt.test', user });
  api.profile.mockResolvedValue(user);
  api.updateProfile.mockResolvedValue({ ...user, firstName: 'Nouveau', phoneNumber: '+212612345678' });
  await open();
  expect(await screen.findByText('Adresse e-mail confirmée')).toBeOnTheScreen();
  await press('Modifier le profil');
  await fill('Téléphone (facultatif)', 'xyz');
  await press('Enregistrer');
  expect(api.updateProfile).not.toHaveBeenCalled();
  await fill('Prénom', 'Nouveau');
  await fill('Téléphone (facultatif)', '+212612345678');
  await press('Enregistrer');
  expect(await screen.findByText('Nouveau Mobile')).toBeOnTheScreen();
  await press('Se déconnecter');
  expect(await screen.findByText('Tu es déconnecté.')).toBeOnTheScreen();
  expect(screen.queryByText('Nouveau Mobile')).toBeNull();
});

it('signale une révocation non confirmée et remet l’écran de connexion à disposition', async () => {
  api.refresh.mockResolvedValueOnce({ accessToken: 'fixture.jwt.test', user });
  api.profile.mockResolvedValue(user);
  api.logout.mockRejectedValueOnce(new AuthFailure());
  await open();
  expect(await screen.findByText('Adresse e-mail confirmée')).toBeOnTheScreen();
  await press('Se déconnecter');
  expect(await screen.findByText(/Le serveur n’a pas confirmé la révocation/)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Se connecter' })).toBeOnTheScreen();
  expect(sessionRestoreGuard.block).toHaveBeenCalledTimes(1);
});

it('n’ouvre que des chemins connus sur une origine web HTTPS configurée', () => {
  expect(authWebUrl('http://example.test', '/login')).toBeNull();
  expect(authWebUrl('https://example.test/?token=fixture', '/login')).toBeNull();
  expect(authWebUrl('https://example.test', '/forgot-password')).toBe('https://example.test/forgot-password');
});
