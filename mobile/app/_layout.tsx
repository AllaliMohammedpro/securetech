import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '../src/features/account/AuthProvider';
import { PurchaseProvider } from '../src/features/purchase/PurchaseProvider';
import { colors } from '../src/theme/theme';

export default function RootLayout() {
  return (
    <AuthProvider>
      <PurchaseProvider>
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
          <Stack.Screen name="checkout" options={{ headerShown: true, title: 'Commande', headerBackTitle: 'Panier' }} />
          <Stack.Screen name="commandes/index" options={{ headerShown: true, title: 'Mes commandes', headerBackTitle: 'Retour' }} />
          <Stack.Screen name="commandes/[id]" options={{ headerShown: true, title: 'Commande', headerBackTitle: 'Mes commandes' }} />
          <Stack.Protected guard={__DEV__}>
            <Stack.Screen name="diagnostic" />
            <Stack.Screen name="session-diagnostic" />
          </Stack.Protected>
        </Stack>
      </PurchaseProvider>
    </AuthProvider>
  );
}
