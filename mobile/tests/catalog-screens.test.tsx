import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CatalogScreen } from '../src/features/catalog/CatalogScreen';
import { CategoriesScreen } from '../src/features/catalog/CategoriesScreen';
import { HomeScreen } from '../src/features/catalog/HomeScreen';
import { ProductScreen } from '../src/features/catalog/ProductScreen';
import { getBrands, getCategories, getProduct, getProducts, getReviews } from '../src/features/catalog/catalog-api';
import { emptyPage, page, product, productId, reviews, secondProduct } from './catalog-fixtures';

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('../src/features/catalog/catalog-api', () => ({
  ...jest.requireActual('../src/features/catalog/catalog-api'),
  getBrands: jest.fn(),
  getCategories: jest.fn(),
  getProducts: jest.fn(),
  getProduct: jest.fn(),
  getReviews: jest.fn(),
}));

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, right: 0, bottom: 34, left: 0 },
};
const fetchPage = jest.mocked(getProducts);

// Load the native ScrollView module before timing the test body on a cold Jest cache.
void jest.requireActual<typeof import('react-native')>('react-native').ScrollView;

function openScreen(Screen: React.ComponentType) {
  return render(<SafeAreaProvider initialMetrics={metrics}><Screen /></SafeAreaProvider>);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  fetchPage.mockReset().mockResolvedValue(page);
  jest.mocked(getCategories).mockResolvedValue([{ id: 'moniteurs', name: 'Moniteurs' }]);
  jest.mocked(getBrands).mockResolvedValue(['LG']);
  jest.mocked(getProduct).mockResolvedValue(product);
  jest.mocked(getReviews).mockResolvedValue(reviews);
});

it('affiche l’accueil, les catégories et un aperçu du catalogue', async () => {
  await openScreen(HomeScreen);
  expect(await screen.findByText('Votre boutique électronique')).toBeOnTheScreen();
  expect(await screen.findByText('Moniteurs')).toBeOnTheScreen();
  expect(await screen.findByText(product.name)).toBeOnTheScreen();
  expect(fetchPage).toHaveBeenCalledWith(expect.any(Object), 4, undefined, expect.anything());
});

it('ouvre le catalogue avec la catégorie sélectionnée', async () => {
  await openScreen(CategoriesScreen);
  await fireEvent.press(await screen.findByText('Moniteurs'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/catalogue', params: { category: 'Moniteurs' } });
});

it('applique réellement la recherche et les prix, et recharge depuis la première page', async () => {
  await openScreen(CatalogScreen);
  await screen.findByText(product.name);
  await fireEvent.changeText(screen.getByLabelText('Rechercher un produit'), 'Écran');
  await fireEvent.press(screen.getByRole('button', { name: 'Filtres' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'LG' }));
  await fireEvent.changeText(screen.getByLabelText('Prix minimum'), '120,50');
  await fireEvent.press(screen.getByRole('button', { name: 'Appliquer les filtres' }));

  await waitFor(() => expect(fetchPage).toHaveBeenLastCalledWith(
    expect.objectContaining({ q: 'Écran', brand: 'LG', minPrice: '120.50' }),
    12,
    undefined,
    expect.anything(),
  ));
});

it('affiche la deuxième page et coupe la pagination si le serveur répète le curseur', async () => {
  fetchPage.mockResolvedValueOnce(page).mockResolvedValueOnce({
    ...page,
    products: [product, secondProduct],
    count: 2,
  });
  await openScreen(CatalogScreen);
  await fireEvent.press(await screen.findByRole('button', { name: 'Charger plus' }));
  expect(await screen.findByText('Deuxième écran')).toBeOnTheScreen();
  expect(await screen.findByText('La suite du catalogue est momentanément indisponible.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Charger plus' })).toBeNull();
  expect(screen.getAllByText(product.name)).toHaveLength(1);
  expect(fetchPage).toHaveBeenCalledTimes(2);
  expect(fetchPage).toHaveBeenLastCalledWith(expect.any(Object), 12, productId, expect.anything());
});

it('permet de poursuivre une page vide quand le serveur renvoie un curseur', async () => {
  fetchPage.mockResolvedValueOnce({ ...page, products: [], count: 0 }).mockResolvedValueOnce(emptyPage);
  await openScreen(CatalogScreen);
  expect(await screen.findByText('Cette page est vide')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Charger plus' }));
  expect(await screen.findByText('Aucun produit trouvé')).toBeOnTheScreen();
});

it('permet de réessayer après un échec du catalogue', async () => {
  fetchPage.mockRejectedValueOnce(new Error('Détail à filtrer'));
  await openScreen(CatalogScreen);
  expect(await screen.findByText('Catalogue indisponible')).toBeOnTheScreen();
  expect(screen.queryByText('Détail à filtrer')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Réessayer' }));
  expect(await screen.findByText(product.name)).toBeOnTheScreen();
});

it('affiche la fiche et les avis publics, avec remplacement de l’image absente', async () => {
  mockParams = { id: productId };
  await openScreen(ProductScreen);
  expect(await screen.findByText(product.name)).toBeOnTheScreen();
  expect(screen.getByText(product.description)).toBeOnTheScreen();
  expect(screen.getByText('Image indisponible')).toBeOnTheScreen();
  expect(await screen.findByText('Excellent écran de test.')).toBeOnTheScreen();
  expect(screen.getByText('Achat vérifié')).toBeOnTheScreen();
});

it('conserve la fiche disponible si les avis échouent', async () => {
  mockParams = { id: productId };
  jest.mocked(getReviews).mockRejectedValueOnce(new Error('Avis indisponibles'));
  await openScreen(ProductScreen);
  expect(await screen.findByText(product.name)).toBeOnTheScreen();
  expect(await screen.findByText('Avis indisponibles')).toBeOnTheScreen();
});
