package com.securetech.products;

import com.securetech.categories.repository.FirestoreCategoryRepository;
import com.securetech.exception.BusinessRuleException;
import com.securetech.exception.ResourceNotFoundException;
import com.securetech.products.dto.ProductDto;
import com.securetech.products.dto.ProductRequest;
import com.securetech.products.model.ProductDocument;
import com.securetech.products.repository.FirestoreProductRepository;
import com.securetech.products.repository.ProductPage;
import com.securetech.products.repository.ProductSearchCriteria;
import com.securetech.products.service.ProductService;
import com.securetech.security.CurrentUser;
import com.securetech.security.InputSanitizer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProductServiceTest {

    @Mock
    private FirestoreProductRepository repository;

    @Mock
    private FirestoreCategoryRepository categories;

    @Mock
    private CurrentUser admin;

    private ProductService service;

    @BeforeEach
    void setUp() {
        service = new ProductService(repository, categories);
        lenient().when(categories.existsByNameLower("laptops")).thenReturn(true);
    }

    private ProductRequest request(String name, String description, String price, int stock) {
        return new ProductRequest(name, description, "Laptops", "Dell", new BigDecimal(price), stock, "", null);
    }

    @Test
    @DisplayName("[SEC-P2-01] La recherche est normalisée en minuscules et passe par les critères typés")
    void searchNormalizesQuery() {
        when(repository.search(any(), anyInt(), any())).thenReturn(new ProductPage(List.of(), null));

        service.search("  MacBook ", "Laptops", null, null, null, 20, null);

        ArgumentCaptor<ProductSearchCriteria> captor = ArgumentCaptor.forClass(ProductSearchCriteria.class);
        verify(repository).search(captor.capture(), eq(20), isNull());
        assertEquals("macbook", captor.getValue().queryPrefix());
        assertEquals("Laptops", captor.getValue().category());
    }

    @Test
    @DisplayName("[SEC-P2-02] Les balises et chevrons sont retirés de la recherche (aucune injection de requête)")
    void searchStripsMarkup() {
        when(repository.search(any(), anyInt(), any())).thenReturn(new ProductPage(List.of(), null));

        service.search("<script>alert(1)</script>abc", null, null, null, null, 20, null);

        ArgumentCaptor<ProductSearchCriteria> captor = ArgumentCaptor.forClass(ProductSearchCriteria.class);
        verify(repository).search(captor.capture(), anyInt(), any());
        assertEquals("alert(1)abc", captor.getValue().queryPrefix());
    }

    @Test
    @DisplayName("[SEC-P2-03] La limite de pagination est plafonnée à 50")
    void limitIsCapped() {
        when(repository.search(any(), anyInt(), any())).thenReturn(new ProductPage(List.of(), null));

        service.search(null, null, null, null, null, 100000, null);

        verify(repository).search(any(), eq(50), isNull());
    }

    @Test
    @DisplayName("[SEC-P2-04] Un curseur qui n'est pas un UUID est ignoré")
    void invalidCursorIsIgnored() {
        when(repository.search(any(), anyInt(), any())).thenReturn(new ProductPage(List.of(), null));

        service.search(null, null, null, null, null, 20, "../../users/admin");

        verify(repository).search(any(), eq(20), isNull());
    }

    @Test
    @DisplayName("[SEC-P2-05] Un filtre de catégorie contenant des caractères interdits est rejeté (400)")
    void invalidFilterRejected() {
        assertThrows(BusinessRuleException.class,
                () -> service.search(null, "x' OR '1'='1; --<", null, null, null, 20, null));
        verifyNoInteractions(repository);
    }

    @Test
    @DisplayName("[SEC-P2-06] Prix minimum supérieur au maximum rejeté")
    void minGreaterThanMaxRejected() {
        assertThrows(BusinessRuleException.class,
                () -> service.search(null, null, null, new BigDecimal("500"), new BigDecimal("100"), 20, null));
    }

    @Test
    @DisplayName("[SEC-P2-07] Prix de filtre négatif rejeté")
    void negativePriceFilterRejected() {
        assertThrows(BusinessRuleException.class,
                () -> service.search(null, null, null, new BigDecimal("-1"), null, 20, null));
    }

    @Test
    @DisplayName("[SEC-P2-08] Un identifiant qui n'est pas un UUID donne 404 sans toucher la base")
    void nonUuidIdIsNotFound() {
        assertThrows(ResourceNotFoundException.class, () -> service.getById("../users/abc"));
        verifyNoInteractions(repository);
    }

    @Test
    @DisplayName("[SEC-P2-09] Création : texte nettoyé (XSS stocké) et prix converti en centimes")
    void createSanitizesAndConvertsPrice() {
        when(admin.getId()).thenReturn("admin-1");
        ProductDto dto = service.create(admin,
                request("<b>Laptop</b><script>alert(1)</script>", "Belle <img src=x onerror=alert(1)> machine", "1299.99", 5));

        ArgumentCaptor<ProductDocument> captor = ArgumentCaptor.forClass(ProductDocument.class);
        verify(repository).save(captor.capture());
        ProductDocument saved = captor.getValue();

        assertEquals("Laptopalert(1)", saved.getName());
        assertEquals("laptopalert(1)", saved.getNameLower());
        assertEquals("Belle  machine", saved.getDescription());
        assertEquals(129999L, saved.getPriceCents());
        assertEquals(new BigDecimal("1299.99"), dto.price());
        assertFalse(saved.getName().contains("<"));
    }

    @Test
    @DisplayName("[SEC-P2-12] Le document produit expose le contrat de lecture du module commandes (price, currency, available)")
    void documentExposesOrderContract() {
        service.create(admin, request("Clavier", "Clavier mécanique", "129.90", 5));
        service.create(admin, request("Souris", "Souris sans fil", "10.00", 0));

        ArgumentCaptor<ProductDocument> captor = ArgumentCaptor.forClass(ProductDocument.class);
        verify(repository, times(2)).save(captor.capture());
        ProductDocument inStock = captor.getAllValues().get(0);
        ProductDocument outOfStock = captor.getAllValues().get(1);
        assertEquals(129.90, inStock.getPrice());
        assertEquals(12990L, inStock.getPriceCents());
        assertEquals("MAD", inStock.getCurrency());
        assertTrue(inStock.isAvailable());
        assertFalse(outOfStock.isAvailable());
    }

    @Test
    @DisplayName("[SEC-P2-13] La liste des marques provient du dépôt")
    void listBrandsDelegatesToRepository() {
        when(repository.findDistinctBrands()).thenReturn(List.of("Apple", "Dell"));
        assertEquals(List.of("Apple", "Dell"), service.listBrands());
    }

    @Test
    @DisplayName("[SEC-P2-14] La note moyenne est bornée et ignorée pour un identifiant non UUID")
    void updateRatingIsBoundedAndValidated() {
        String id = "11111111-1111-1111-1111-111111111111";
        service.updateRating(id, 9.0, 3);
        verify(repository).updateRating(id, 5.0, 3);

        service.updateRating("not-a-uuid", 4.0, 1);
        verify(repository, never()).updateRating(eq("not-a-uuid"), anyDouble(), anyInt());
    }

    @Test
    @DisplayName("[SEC-P2-10] Un nom composé uniquement de balises est refusé")
    void markupOnlyNameRejected() {
        assertThrows(BusinessRuleException.class,
                () -> service.create(admin, request("<script></script>", "Description valide", "10.00", 1)));
        verify(repository, never()).save(any());
    }

    @Test
    @DisplayName("[SEC-P2-11] InputSanitizer retire balises, chevrons isolés et caractères de contrôle")
    void sanitizerRemovesDangerousContent() {
        assertEquals("texte", InputSanitizer.sanitize("<a href=\"javascript:x\">texte</a>"));
        assertEquals("ab", InputSanitizer.sanitize("a\u0000b"));
        assertEquals("1  2", InputSanitizer.sanitize("1 < > 2"));
        assertNull(InputSanitizer.sanitize(null));
    }

    @Test
    @DisplayName("[SEC-P2-15] Une catégorie absente du référentiel est refusée à la création (400)")
    void createRejectsUnknownCategory() {
        ProductRequest unknown = new ProductRequest("Casque", "Casque audio", "Inconnue", "Sony",
                new BigDecimal("59.90"), 3, "", null);
        assertThrows(BusinessRuleException.class, () -> service.create(admin, unknown));
        verify(repository, never()).save(any());
    }

    @Test
    @DisplayName("[SEC-P2-16] Modifier un produit sans changer sa catégorie reste possible")
    void updateKeepsLegacyCategory() {
        String id = "11111111-1111-1111-1111-111111111111";
        ProductDocument existing = new ProductDocument();
        existing.setId(id);
        existing.setCategory("Ancienne");
        when(repository.findById(id)).thenReturn(java.util.Optional.of(existing));

        ProductRequest same = new ProductRequest("Clavier", "Clavier mécanique", "Ancienne", "Dell",
                new BigDecimal("10.00"), 1, "", null);
        assertEquals("Ancienne", service.update(admin, id, same).category());
    }

    @Test
    @DisplayName("[SEC-P2-17] Un ancien prix supérieur au prix est enregistré et renvoyé (remise affichée au catalogue)")
    void createKeepsOriginalPrice() {
        ProductRequest promo = new ProductRequest("Clavier", "Clavier mécanique", "Laptops", "Dell",
                new BigDecimal("100.00"), 5, "", new BigDecimal("129.90"));
        ProductDto dto = service.create(admin, promo);
        assertEquals(new BigDecimal("129.90"), dto.originalPrice());
        assertEquals(new BigDecimal("100.00"), dto.price());
    }

    @Test
    @DisplayName("[SEC-P2-18] Un ancien prix inférieur ou égal au prix est refusé (400), sans remise absurde")
    void createRejectsOriginalPriceNotAbovePrice() {
        ProductRequest same = new ProductRequest("Clavier", "Clavier mécanique", "Laptops", "Dell",
                new BigDecimal("100.00"), 5, "", new BigDecimal("100.00"));
        assertThrows(BusinessRuleException.class, () -> service.create(admin, same));
        verify(repository, never()).save(any());
    }

    @Test
    @DisplayName("[SEC-P2-19] Sans ancien prix, aucune remise n'est exposée")
    void noOriginalPriceMeansNoDiscount() {
        assertNull(service.create(admin, request("Souris", "Souris sans fil", "10.00", 1)).originalPrice());
    }
}
