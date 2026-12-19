import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionButton } from '../../components/ActionButton';
import { fetchBackendStatus, StatusError } from '../../services/backend-status';
import { colors, spacing } from '../../theme/theme';

type Connection =
  | { kind: 'loading' }
  | { kind: 'connected' }
  | { kind: 'error'; message: string };

const connectionLabels = {
  loading: 'Vérification en cours',
  connected: 'Connecté à SecureTech',
  error: 'Connexion indisponible',
};

const showroom = require('../../../assets/electronics-showroom.jpg');

export function WelcomeScreen() {
  const [attempt, setAttempt] = useState(0);
  const [connection, setConnection] = useState<Connection>({ kind: 'loading' });
  const probeAddress = __DEV__ ? process.env.EXPO_PUBLIC_HTTPS_PROBE_URL : undefined;
  const address = probeAddress || process.env.EXPO_PUBLIC_API_URL;

  useEffect(() => {
    const request = new AbortController();

    void fetchBackendStatus(address, __DEV__ && !probeAddress, request.signal)
      .then(() => {
        if (!request.signal.aborted) {
          setConnection({ kind: 'connected' });
        }
      })
      .catch((error: unknown) => {
        if (!request.signal.aborted) {
          setConnection({
            kind: 'error',
            message: error instanceof StatusError ? error.message : 'La connexion a échoué.',
          });
        }
      });

    return () => request.abort();
  }, [address, attempt, probeAddress]);

  const isLoading = connection.kind === 'loading';
  const isConnected = connection.kind === 'connected';

  function verifyAgain() {
    setConnection({ kind: 'loading' });
    setAttempt((previous) => previous + 1);
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.shell}>
      <View style={styles.header}>
        <View style={styles.headerAccent} />
        <Text style={styles.brand} accessibilityLabel="SecureTech">SECURETECH</Text>
      </View>
      <ScrollView style={styles.page} contentContainerStyle={styles.content}>
        <View style={styles.column}>
          <View style={styles.hero}>
            <Image source={showroom} resizeMode="cover" accessible={false} style={styles.image} />
            <View style={styles.heroCaption}>
              <Text accessibilityRole="header" style={styles.title}>Électronique</Text>
              <Text style={styles.subtitle}>Bienvenue sur SecureTech</Text>
            </View>
          </View>
          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>
              {probeAddress ? 'Diagnostic HTTPS du serveur' : 'Connexion au serveur'}
            </Text>
            <View
              accessibilityLiveRegion="polite"
              style={[
                styles.status,
                isConnected && styles.connected,
                connection.kind === 'error' && styles.error,
              ]}
            >
              {isLoading ? (
                <ActivityIndicator color={colors.black} />
              ) : (
                <View
                  style={[styles.dot, isConnected ? styles.dotConnected : styles.dotError]}
                  accessible={false}
                />
              )}
              <Text style={styles.statusText}>{connectionLabels[connection.kind]}</Text>
            </View>
            {connection.kind === 'error' && (
              <Text accessibilityRole="alert" style={styles.detail}>{connection.message}</Text>
            )}
            <ActionButton
              label={connection.kind === 'error' ? 'Réessayer' : 'Vérifier la connexion'}
              onPress={verifyAgain}
              disabled={isLoading}
            />
            {probeAddress && <Link href="/session-diagnostic" style={styles.detail}>Diagnostic de session</Link>}
          </View>
        </View>
      </ScrollView>
      <SafeAreaView edges={['bottom']} style={styles.bottomInset} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.black },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  headerAccent: { width: 5, height: 22, backgroundColor: colors.red },
  brand: { color: colors.white, fontSize: 22, fontWeight: '900', letterSpacing: 1.3 },
  page: { flex: 1, backgroundColor: colors.paper },
  bottomInset: { backgroundColor: colors.paper },
  content: { alignItems: 'center', padding: spacing.lg, paddingBottom: spacing.xl },
  column: { width: '100%', maxWidth: 560, gap: spacing.lg },
  hero: { overflow: 'hidden', borderRadius: 5, backgroundColor: colors.black },
  image: { width: '100%', aspectRatio: 1.6 },
  heroCaption: { padding: spacing.lg },
  title: { color: colors.white, fontSize: 35, fontWeight: '800', letterSpacing: -1 },
  subtitle: { color: colors.white, fontSize: 15, marginTop: spacing.xs },
  card: {
    backgroundColor: colors.panel,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 5,
    padding: spacing.md,
    gap: spacing.md,
  },
  cardTitle: { color: colors.black, fontSize: 20, fontWeight: '800' },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 46,
    padding: spacing.sm,
    borderRadius: 4,
    backgroundColor: colors.neutralSurface,
  },
  connected: { backgroundColor: colors.greenSurface },
  error: { backgroundColor: colors.redSurface },
  dot: { height: 9, width: 9, borderRadius: 5 },
  dotConnected: { backgroundColor: colors.green },
  dotError: { backgroundColor: colors.red },
  statusText: { color: colors.black, flex: 1, fontWeight: '600', fontSize: 15 },
  detail: { color: colors.muted, lineHeight: 21, fontSize: 14 },
});
