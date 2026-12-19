import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '../src/theme/theme';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper } }}>
        <Stack.Screen
          name="produits/[id]"
          options={{
            headerShown: true,
            title: 'Fiche produit',
            headerBackTitle: 'Boutique',
            headerTintColor: colors.black,
            headerStyle: { backgroundColor: colors.paper },
            headerShadowVisible: false,
          }}
        />
        <Stack.Protected guard={__DEV__}>
          <Stack.Screen name="diagnostic" />
        </Stack.Protected>
      </Stack>
    </>
  );
}
