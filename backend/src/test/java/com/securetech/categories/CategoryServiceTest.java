package com.securetech.categories;

import com.securetech.categories.dto.CategoryDto;
import com.securetech.categories.dto.CategoryRequest;
import com.securetech.categories.model.CategoryDocument;
import com.securetech.categories.repository.FirestoreCategoryRepository;
import com.securetech.categories.service.CategoryService;
import com.securetech.exception.BusinessRuleException;
import com.securetech.exception.ResourceNotFoundException;
import com.securetech.products.repository.FirestoreProductRepository;
import com.securetech.security.CurrentUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CategoryServiceTest {

    private static final String ID = "11111111-1111-1111-1111-111111111111";

    @Mock
    private FirestoreCategoryRepository repository;
    @Mock
    private FirestoreProductRepository products;
    @Mock
    private CurrentUser admin;

    private CategoryService service;

    @BeforeEach
    void setUp() {
        service = new CategoryService(repository, products);
    }

    private static CategoryDocument category(String id, String name) {
        CategoryDocument c = new CategoryDocument();
        c.setId(id);
        c.setName(name);
        c.setNameLower(name.toLowerCase());
        return c;
    }

    @Test
    @DisplayName("[SEC-P2-40] La création nettoie le nom et génère un identifiant UUID côté serveur")
    void createSanitizesName() {
        when(repository.findAll()).thenReturn(List.of());

        CategoryDto dto = service.create(admin, new CategoryRequest("  <b>Audio</b> "));

        ArgumentCaptor<CategoryDocument> captor = ArgumentCaptor.forClass(CategoryDocument.class);
        verify(repository).save(captor.capture());
        assertEquals("Audio", captor.getValue().getName());
        assertEquals("audio", captor.getValue().getNameLower());
        assertTrue(captor.getValue().getId().matches("^[0-9a-f-]{36}$"));
        assertEquals("Audio", dto.name());
    }

    @Test
    @DisplayName("[SEC-P2-41] Un nom de catégorie en double (insensible à la casse) est refusé (409)")
    void duplicateNameRejected() {
        when(repository.findAll()).thenReturn(List.of(category(ID, "Audio")));

        BusinessRuleException ex = assertThrows(BusinessRuleException.class,
                () -> service.create(admin, new CategoryRequest("AUDIO")));

        assertEquals(409, ex.getStatus().value());
        verify(repository, never()).save(any());
    }

    @Test
    @DisplayName("[SEC-P2-42] Un nom composé uniquement de balises est refusé")
    void markupOnlyNameRejected() {
        assertThrows(BusinessRuleException.class,
                () -> service.create(admin, new CategoryRequest("<script></script>")));
        verify(repository, never()).save(any());
    }

    @Test
    @DisplayName("[SEC-P2-43] La suppression d'une catégorie utilisée par des produits est refusée (409)")
    void deleteInUseRejected() {
        when(repository.findById(ID)).thenReturn(Optional.of(category(ID, "Audio")));
        when(products.existsByCategory("Audio")).thenReturn(true);

        BusinessRuleException ex = assertThrows(BusinessRuleException.class, () -> service.delete(admin, ID));

        assertEquals(409, ex.getStatus().value());
        verify(repository, never()).deleteById(any());
    }

    @Test
    @DisplayName("[SEC-P2-44] Suppression d'une catégorie inutilisée")
    void deleteUnused() {
        when(repository.findById(ID)).thenReturn(Optional.of(category(ID, "Audio")));
        when(products.existsByCategory("Audio")).thenReturn(false);

        service.delete(admin, ID);

        verify(repository).deleteById(ID);
    }

    @Test
    @DisplayName("[SEC-P2-45] Un identifiant qui n'est pas un UUID est traité comme introuvable avant tout accès base")
    void nonUuidIsNotFound() {
        assertThrows(ResourceNotFoundException.class, () -> service.delete(admin, "../users"));
        verifyNoInteractions(repository);
    }

    @Test
    @DisplayName("[SEC-P2-46] Le renommage d'une catégorie utilisée est refusé")
    void renameInUseRejected() {
        when(repository.findById(ID)).thenReturn(Optional.of(category(ID, "Audio")));
        when(repository.findAll()).thenReturn(List.of(category(ID, "Audio")));
        when(products.existsByCategory("Audio")).thenReturn(true);

        assertThrows(BusinessRuleException.class, () -> service.rename(admin, ID, new CategoryRequest("Casques")));
        verify(repository, never()).save(any());
    }
}
