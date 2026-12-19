import { Tabs } from 'expo-router';
import { Text, type ColorValue } from 'react-native';
import { usePurchase } from '../../src/features/purchase/PurchaseProvider';
import { colors } from '../../src/theme/theme';

function TabIcon({ symbol, color }: { symbol: string; color: ColorValue }) {
  return <Text accessible={false} style={{ color, fontSize: 23, fontWeight: '700' }}>{symbol}</Text>;
}

export default function TabsLayout() {
  const { data } = usePurchase();
  const count = data.lines.reduce((sum, line) => sum + line.quantity, 0);
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.red,
      tabBarInactiveTintColor: colors.muted,
      tabBarLabelStyle: { fontSize: 12, fontWeight: '700' },
      tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.border },
    }}>
      <Tabs.Screen name="index" options={{
        title: 'Accueil',
        tabBarIcon: ({ color }) => <TabIcon color={color} symbol="⌂" />,
      }} />
      <Tabs.Screen name="catalogue" options={{
        title: 'Catalogue',
        tabBarIcon: ({ color }) => <TabIcon color={color} symbol="▦" />,
      }} />
      <Tabs.Screen name="categories" options={{
        title: 'Catégories',
        tabBarIcon: ({ color }) => <TabIcon color={color} symbol="☷" />,
      }} />
      <Tabs.Screen name="panier" options={{
        title: 'Panier',
        tabBarBadge: count || undefined,
        tabBarIcon: ({ color }) => <TabIcon color={color} symbol="▤" />,
      }} />
      <Tabs.Screen name="compte" options={{
        title: 'Compte',
        tabBarIcon: ({ color }) => <TabIcon color={color} symbol="◎" />,
      }} />
    </Tabs>
  );
}
