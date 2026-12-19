import { Redirect, Stack } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { ActionButton } from '../../components/ActionButton';
import { createSessionProbe, SessionProbeError } from './session-probe';
import { colors, spacing } from '../../theme/theme';

const probe = __DEV__ ? createSessionProbe(process.env.EXPO_PUBLIC_HTTPS_PROBE_URL) : null;

export default function SessionDiagnosticRoute() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('Aucun JWT en mémoire. Utilise le compte fictif ou teste la restauration.');
  const [busy, setBusy] = useState(false);
  const [hasAccess, setHasAccess] = useState(false);
  const active = useRef(false);
  const access = useRef<string | null>(null);

  if (!probe || !__DEV__) return <Redirect href="/" />;
  const session = probe;

  function saveAccess(token: string | null) {
    access.current = token;
    setHasAccess(token !== null);
  }

  async function run(operation: () => Promise<string>) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    try {
      setMessage(await operation());
    } catch (error) {
      setMessage(error instanceof SessionProbeError ? error.message : 'Le contrôle a échoué.');
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ headerShown: true, title: 'Diagnostic de session' }} />
      <Text style={styles.label}>Compte fictif de développement</Text>
      <TextInput accessibilityLabel="Adresse e-mail fictive" style={styles.input} value={email}
        onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false}
        textContentType="none" editable={!busy} />
      <TextInput accessibilityLabel="Mot de passe fictif" style={styles.input} value={password}
        onChangeText={setPassword} secureTextEntry autoCorrect={false} textContentType="none" editable={!busy} />
      <ActionButton label="Se connecter" disabled={busy || !email.trim() || !password} onPress={() => {
        const submitted = password;
        setPassword('');
        void run(async () => {
          saveAccess(await session.login(email.trim(), submitted));
          return 'Connexion réussie · HTTP 200';
        });
      }} />
      <ActionButton label="Tester le profil" disabled={busy || !hasAccess} onPress={() => {
        void run(async () => {
          const verified = await session.profile(access.current!);
          return verified ? 'Profil accessible · e-mail confirmé · HTTP 200' : 'Profil accessible · e-mail non confirmé';
        });
      }} />
      <ActionButton label="Renouveler ou restaurer" disabled={busy} onPress={() => {
        void run(async () => {
          const previous = access.current;
          try {
            const token = await session.refresh();
            saveAccess(token);
            if (!previous) return 'Session restaurée via le cookie natif · HTTP 200';
            return previous === token ? 'Renouvellement accepté · JWT identique' : 'Renouvellement accepté · nouveau JWT · HTTP 200';
          } catch (error) {
            if (error instanceof SessionProbeError && error.status === 401) {
              saveAccess(null);
              return 'Renouvellement refusé · HTTP 401';
            }
            throw error;
          }
        });
      }} />
      <ActionButton label="Se déconnecter" disabled={busy} onPress={() => {
        void run(async () => {
          saveAccess(null);
          await session.logout();
          return 'Déconnexion confirmée · HTTP 204';
        });
      }} />
      <Text accessibilityLiveRegion="polite" style={styles.label}>{busy ? 'Vérification en cours' : message}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md },
  label: { color: colors.black, fontWeight: '700' },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, padding: spacing.sm, backgroundColor: colors.white },
});
