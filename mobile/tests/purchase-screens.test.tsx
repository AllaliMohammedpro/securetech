import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { ReactNode } from 'react';
import { CheckoutScreen } from '../src/features/purchase/CheckoutScreen';
import { CartScreen } from '../src/features/purchase/CartScreen';
import { OrderDetailScreen } from '../src/features/purchase/OrdersScreen';
import { usePurchase } from '../src/features/purchase/PurchaseProvider';
import { product } from './catalog-fixtures';

jest.mock('expo-router', () => ({
  Link: 'Text', useRouter: () => ({ push: jest.fn() }),
  useFocusEffect: () => undefined, useLocalSearchParams: () => ({ id: 'b'.repeat(64) }),
}));
jest.mock('../src/features/purchase/PurchaseProvider', () => ({ usePurchase: jest.fn() }));

const idlePayment = { busy: false, uncertain: false };
const line = { productId: product.id, quantity: 1, product };
const address = { recipient: 'Client Test', line1: 'Adresse fictive', city: 'Rabat', postalCode: '10000', countryCode: 'MA' };
const order = { id: 'b'.repeat(64), status: 'AWAITING_PAYMENT', totalMinor: 4200,
  currency: 'MAD', createdAt: null, shippingAddress: address, items: [] };
type Purchase = ReturnType<typeof usePurchase>;

function show(content: ReactNode) {
  return render(<SafeAreaProvider initialMetrics={{
    frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 48, bottom: 34, left: 0, right: 0 },
  }}>{content}</SafeAreaProvider>);
}
function mockPurchase(signedIn = true) {
  const methods = {
    order: jest.fn().mockResolvedValue(order),
    cancel: jest.fn().mockResolvedValue({ ...order, status: 'CANCELLED' }),
    place: jest.fn().mockResolvedValue({ order, estimatedMinor: 4200 }),
  };
  jest.mocked(usePurchase).mockReturnValue({
    signedIn, revision: 1, data: { lines: [line], loaded: true, busy: false, confirmed: null, attempt: null },
    payments: { subscribe: () => () => undefined, state: () => idlePayment, blocksCancellation: () => false },
    store: { place: methods.place, snapshot: () => ({ busy: false }) }, order: methods.order, cancel: methods.cancel,
  } as unknown as Purchase);
  return methods;
}

it('garde le panier privé et oriente un visiteur vers le compte', async () => {
  mockPurchase(false);
  await show(<CartScreen />);
  expect(await screen.findByText('Connecte-toi à SecureTech')).toBeOnTheScreen();
  expect(screen.queryByText(product.name)).toBeNull();
});

it('exige une adresse puis affiche le récapitulatif avant envoi', async () => {
  const { place } = mockPurchase();
  await show(<CheckoutScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Voir le récapitulatif' }));
  expect(await screen.findByRole('alert')).toBeOnTheScreen();
  expect(place).not.toHaveBeenCalled();
  for (const [label, value] of [
    ['Destinataire', address.recipient], ['Adresse', address.line1],
    ['Ville', address.city], ['Code postal', address.postalCode],
  ]) await fireEvent.changeText(screen.getByLabelText(label), value);
  await fireEvent.press(screen.getByRole('button', { name: 'Voir le récapitulatif' }));
  expect(await screen.findByText('Récapitulatif')).toBeOnTheScreen();
  expect(place).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Créer la commande' }));
  expect(place).toHaveBeenCalledWith(address);
});

it('demande une confirmation avant annulation et affiche le statut serveur', async () => {
  const { cancel } = mockPurchase();
  await show(<OrderDetailScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Annuler la commande' }));
  expect(cancel).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmer l’annulation' }));
  expect(await screen.findByText('Annulée')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Annuler la commande' })).toBeNull();
});
