import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

const Diagnostic = __DEV__
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  ? (require('../src/features/status/WelcomeScreen') as typeof import('../src/features/status/WelcomeScreen')).WelcomeScreen
  : null;

export default function DiagnosticRoute() {
  if (!Diagnostic) return <Redirect href="/" />;
  return (
    <>
      <StatusBar style="light" />
      <Diagnostic />
    </>
  );
}
