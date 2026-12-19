import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { WelcomeScreen } from '../src/features/status/WelcomeScreen';

export default function DiagnosticRoute() {
  if (!__DEV__) {
    return <Redirect href="/" />;
  }
  return (
    <>
      <StatusBar style="light" />
      <WelcomeScreen />
    </>
  );
}
