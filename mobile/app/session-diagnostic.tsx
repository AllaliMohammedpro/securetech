import { Redirect } from 'expo-router';

const Diagnostic = __DEV__
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  ? (require('../src/features/status/SessionDiagnosticScreen') as typeof import('../src/features/status/SessionDiagnosticScreen')).default
  : null;

export default function SessionDiagnosticRoute() {
  return Diagnostic ? <Diagnostic /> : <Redirect href="/" />;
}
