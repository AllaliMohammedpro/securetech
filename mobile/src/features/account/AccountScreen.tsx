import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps,
} from 'react-native';
import { ActionButton } from '../../components/ActionButton';
import { CatalogShell, Feedback } from '../catalog/catalog-ui';
import { colors, spacing } from '../../theme/theme';
import { AuthFailure, authWebUrl } from './auth-api';
import { useAccountSession } from './AuthProvider';
import { LogoutFailure } from './session';

type Screen = 'login' | 'register' | 'confirmation' | 'forgot' | 'edit';
const emailValid = (email: string) => email.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const nameValid = (name: string) => name.length >= 2 && name.length <= 50;
const strongPassword = (value: string) => value.length >= 12 && value.length <= 64 &&
  /[a-z]/.test(value) && /[A-Z]/.test(value) && /[0-9]/.test(value) && /[^A-Za-z0-9\s]/.test(value);

function Field({ label, ...input }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput style={styles.input} accessibilityLabel={label} placeholderTextColor={colors.muted} {...input} />
    </View>
  );
}

function TextAction({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
      onPress={onPress} style={styles.textAction}>
      <Text style={[styles.actionLabel, disabled && styles.muted]}>{label}</Text>
    </Pressable>
  );
}

export function AccountScreen() {
  const { manager, state } = useAccountSession();
  const [screen, setScreen] = useState<Screen>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const user = state.kind === 'signedIn' ? state.user : null;
  const userId = user?.id;

  useEffect(() => { void manager.restore(); }, [manager]);
  useEffect(() => {
    if (userId) void manager.profile().catch(() => undefined);
  }, [manager, userId]);

  function change(next: Screen) {
    setScreen(next);
    setError('');
    setNotice('');
    setPassword('');
    setConfirmation('');
  }

  function run(operation: () => Promise<void>, signingIn = false) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    void operation().catch((reason: unknown) => {
      if (signingIn && reason instanceof AuthFailure && reason.verificationRequired) {
        change('confirmation');
        setNotice('Confirme ton adresse avant de te connecter.');
        return;
      }
      const status = reason instanceof AuthFailure ? reason.status : undefined;
      setError(status === 401 ? 'Identifiants incorrects ou session expirée.'
        : status === 403 ? 'Cette action est refusée pour ce compte.'
        : status === 409 ? 'Cette adresse est déjà utilisée.'
        : status === 423 ? 'Ce compte est temporairement verrouillé.'
        : status === 429 ? 'Trop de demandes. Réessaie dans un instant.'
        : status === 400 ? 'Vérifie les informations saisies.'
        : 'Le service est indisponible. Vérifie ta connexion et réessaie.');
    }).finally(() => {
      active.current = false;
      setBusy(false);
    });
  }

  function submit() {
    const address = email.trim().toLowerCase();
    const given = firstName.trim();
    const family = lastName.trim();
    const number = phone.trim();
    if (screen !== 'edit' && !emailValid(address)) {
      setError('Saisis une adresse e-mail valide.');
      return;
    }
    if ((screen === 'register' || screen === 'edit') && (!nameValid(given) || !nameValid(family))) {
      setError('Le prénom et le nom doivent contenir entre 2 et 50 caractères.');
      return;
    }
    if (screen === 'register' && (!strongPassword(password) || password !== confirmation)) {
      setError('Utilise au moins 12 caractères avec une majuscule, une minuscule, un chiffre et un symbole. Les deux mots de passe doivent correspondre.');
      return;
    }
    if (screen === 'login' && (!password.trim() || password.length > 64)) {
      setError('Saisis ton mot de passe.');
      return;
    }
    if (screen === 'edit' && number && !/^\+?[0-9]{7,15}$/.test(number)) {
      setError('Le téléphone doit contenir de 7 à 15 chiffres, avec un + facultatif.');
      return;
    }

    const secret = password;
    setPassword('');
    setConfirmation('');
    run(async () => {
      switch (screen) {
        case 'login':
          await manager.login({ email: address, password: secret });
          change('login');
          break;
        case 'register': {
          const result = await manager.register({ email: address, password: secret, firstName: given, lastName: family });
          change(result ? 'login' : 'confirmation');
          if (!result) setNotice('Ton compte a été créé. Ouvre l’e-mail de confirmation.');
          break;
        }
        case 'confirmation':
          await manager.resend(address);
          setNotice('Si un compte non confirmé correspond à cette adresse, un e-mail sera envoyé.');
          break;
        case 'forgot':
          await manager.forgot(address);
          setNotice('Si un compte correspond à cette adresse, tu recevras un lien de récupération.');
          break;
        case 'edit':
          await manager.updateProfile({ firstName: given, lastName: family, phoneNumber: number });
          change('login');
          setNotice('Profil mis à jour.');
          break;
      }
    }, screen === 'login');
  }

  const editing = user && screen === 'edit';
  const showProfile = user && !editing;
  const webUrl = authWebUrl(process.env.EXPO_PUBLIC_AUTH_WEB_ORIGIN, screen === 'forgot' ? '/forgot-password' : '/login');
  const heading = showProfile ? 'Mon profil' : editing ? 'Modifier le profil' : ({
    login: 'Connexion', register: 'Créer un compte', confirmation: 'Confirmer mon adresse',
    forgot: 'Mot de passe oublié', edit: 'Connexion',
  }[screen]);
  const primaryLabel = ({
    login: 'Se connecter', register: 'Créer mon compte', confirmation: 'Renvoyer l’e-mail',
    forgot: 'Envoyer le lien', edit: 'Enregistrer',
  })[screen];

  return (
    <CatalogShell>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
          <View style={styles.column}>
            <View style={styles.intro}>
              <View style={styles.accent} />
              <Text style={styles.title} accessibilityRole="header">Mon compte</Text>
            </View>
            {state.kind === 'restoring' || state.kind === 'idle' || state.kind === 'closing' ? (
              <Feedback title={state.kind === 'closing' ? 'Déconnexion' : 'Vérification de la session'} loading />
            ) : state.kind === 'unavailable' ? (
              <Feedback title="Session indisponible" detail="Vérifie ta connexion HTTPS et réessaie." onRetry={() => { void manager.restore(); }} />
            ) : (
              <View style={styles.card}>
                <Text accessibilityRole="header" style={styles.heading}>{heading}</Text>
                {showProfile ? (
                  <>
                    <View style={styles.identity}>
                      <Text style={styles.name}>{user.firstName} {user.lastName}</Text>
                      <Text style={styles.muted}>{user.email}</Text>
                      <Text style={user.emailVerified ? styles.verified : styles.muted}>
                        {user.emailVerified ? 'Adresse e-mail confirmée' : 'Adresse e-mail à confirmer'}
                      </Text>
                      {user.phoneNumber && <Text style={styles.muted}>{user.phoneNumber}</Text>}
                    </View>
                    <ActionButton label="Modifier le profil" disabled={busy} onPress={() => {
                      setFirstName(user.firstName);
                      setLastName(user.lastName);
                      setPhone(user.phoneNumber ?? '');
                      change('edit');
                    }} />
                    <TextAction label="Se déconnecter" disabled={busy} onPress={() => run(async () => {
                      change('login');
                      setEmail('');
                      setFirstName('');
                      setLastName('');
                      setPhone('');
                      try {
                        await manager.logout();
                        setNotice('Tu es déconnecté.');
                      } catch (error) {
                        setError(error instanceof LogoutFailure && !error.restoreBlocked
                          ? 'Session effacée en mémoire. Le serveur n’a pas confirmé la déconnexion et le blocage après redémarrage n’a pas pu être enregistré.'
                          : 'Déconnecté sur cet appareil. Le serveur n’a pas confirmé la révocation. Reconnecte-toi pour ouvrir une nouvelle session.');
                      }
                    })} />
                  </>
                ) : (
                  <>
                    {screen === 'confirmation' && (
                      <Text style={styles.muted}>Ouvre le lien reçu dans ton e-mail. Une fois l’adresse confirmée, reviens te connecter.</Text>
                    )}
                    {(editing || screen === 'register') && (
                      <>
                        <Field label="Prénom" value={firstName} onChangeText={setFirstName} maxLength={50} editable={!busy} />
                        <Field label="Nom" value={lastName} onChangeText={setLastName} maxLength={50} editable={!busy} />
                      </>
                    )}
                    {editing ? (
                      <Field label="Téléphone (facultatif)" value={phone} onChangeText={setPhone}
                        keyboardType="phone-pad" autoComplete="tel" maxLength={16} editable={!busy} />
                    ) : (
                      <Field label="Adresse e-mail" value={email} onChangeText={setEmail} keyboardType="email-address"
                        autoComplete="email" autoCapitalize="none" autoCorrect={false} maxLength={120} editable={!busy} />
                    )}
                    {(screen === 'login' || screen === 'register') && (
                      <Field label="Mot de passe" value={password} onChangeText={setPassword} secureTextEntry
                        autoCapitalize="none" autoCorrect={false} maxLength={64} editable={!busy} />
                    )}
                    {screen === 'register' && (
                      <Field label="Confirmer le mot de passe" value={confirmation} onChangeText={setConfirmation}
                        secureTextEntry autoCorrect={false} maxLength={64} editable={!busy} />
                    )}
                    {screen === 'register' && (
                      <Text style={styles.muted}>12 caractères minimum, avec majuscule, minuscule, chiffre et symbole.</Text>
                    )}
                    <ActionButton label={busy ? 'En cours…' : primaryLabel} disabled={busy} onPress={submit} />
                    {screen === 'login' ? (
                      <>
                        <TextAction label="Mot de passe oublié" disabled={busy} onPress={() => change('forgot')} />
                        <TextAction label="Créer un compte" disabled={busy} onPress={() => change('register')} />
                      </>
                    ) : (
                      <TextAction label={editing ? 'Annuler' : 'Retour à la connexion'} disabled={busy} onPress={() => change('login')} />
                    )}
                    {webUrl && (screen === 'forgot' || screen === 'confirmation') && (
                      <TextAction label="Ouvrir SecureTech sur le web" disabled={busy}
                        onPress={() => run(() => Linking.openURL(webUrl))} />
                    )}
                  </>
                )}
                {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
                {notice && <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </CatalogShell>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { padding: spacing.md, alignItems: 'center' },
  column: { width: '100%', maxWidth: 540, gap: spacing.md },
  intro: { paddingVertical: spacing.sm, gap: spacing.xs },
  accent: { width: 27, height: 4, backgroundColor: colors.red },
  title: { fontSize: 36, fontWeight: '900', color: colors.black, letterSpacing: -1.2 },
  card: { backgroundColor: colors.white, padding: spacing.lg, borderRadius: 12, borderWidth: 1, borderColor: colors.border, gap: spacing.md },
  heading: { color: colors.black, fontSize: 23, fontWeight: '800' },
  label: { color: colors.black, fontSize: 14, fontWeight: '700' },
  field: { gap: spacing.xs },
  input: { minHeight: 50, borderWidth: 1, borderColor: colors.border, borderRadius: 7, paddingHorizontal: spacing.sm, color: colors.black, fontSize: 16 },
  textAction: { minHeight: 44, justifyContent: 'center' },
  actionLabel: { color: colors.black, fontWeight: '800', textDecorationLine: 'underline' },
  muted: { color: colors.muted, lineHeight: 21 },
  verified: { color: colors.green, fontWeight: '700' },
  identity: { gap: spacing.xs, backgroundColor: colors.neutralSurface, padding: spacing.md, borderRadius: 8 },
  name: { color: colors.black, fontSize: 21, fontWeight: '800' },
  error: { color: colors.red, backgroundColor: colors.redSurface, padding: spacing.sm, borderRadius: 5 },
  notice: { color: colors.green, backgroundColor: colors.greenSurface, padding: spacing.sm, borderRadius: 5 },
});
