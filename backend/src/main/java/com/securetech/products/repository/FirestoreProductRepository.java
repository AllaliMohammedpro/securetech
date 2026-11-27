package com.securetech.products.repository;

import com.google.api.core.ApiFuture;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import com.google.cloud.firestore.QuerySnapshot;
import com.securetech.config.FirestoreConfig;
import com.securetech.exception.AppException;
import com.securetech.products.model.ProductDocument;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Couche d'accès aux données Firestore pour le catalogue de produits électroniques.
 * Respecte l'architecture dual-mode de SecureTech :
 * 1. Synchronisation avec Google Cloud Firestore en production ou émulateur.
 * 2. Mode hors-ligne résilient et instantané pré-chargé en mémoire avec les produits phares
 *    (smartphones, ordinateurs portables et de bureau, imprimantes multifonctions, audio).
 */
@Repository
@SuppressWarnings("java:S2142")
public class FirestoreProductRepository {

    private static final Logger log = LoggerFactory.getLogger(FirestoreProductRepository.class);
    private static final String PRODUCTS_COLLECTION = "products";

    private final Firestore firestore;
    private final ConcurrentHashMap<String, ProductDocument> memoryProducts = new ConcurrentHashMap<>();

    public FirestoreProductRepository(Firestore firestore) {
        this.firestore = firestore;
        initializeSeedCatalog();
    }

    /**
     * Initialise le catalogue de démonstration haute fidélité pour l'électronique grand public
     * (Téléphones, Ordinateurs, Imprimantes, Casques audio haut de gamme).
     */
    private void initializeSeedCatalog() {
        Timestamp now = Timestamp.now();

        // 1. SMARTPHONES / PHONES
        Map<String, String> iphoneSpecs = new HashMap<>();
        iphoneSpecs.put("Écran", "6.9\" Super Retina XDR OLED 120Hz");
        iphoneSpecs.put("Processeur", "Apple A18 Pro Bionic");
        iphoneSpecs.put("Stockage", "256 Go NVMe");
        iphoneSpecs.put("Appareil Photo", "48 MP Fusion + 12 MP Ultra-Wide + 12 MP Téléobjectif 5x");
        iphoneSpecs.put("Connectivité", "5G Sub-6/mmWave, Wi-Fi 7, USB-C 3.2");
        saveInMemory(new ProductDocument(
                "prod-iphone-16-pro-max",
                "Apple iPhone 16 Pro Max",
                "Apple",
                "phones",
                "Le smartphone ultime en titane grade aérospatial propulsé par la puce A18 Pro. Caméra 48 MP Fusion avec zoom optique 5x et bouton Camera Control tactile.",
                1479.00,
                1599.00,
                42,
                "https://images.unsplash.com/photo-1695048133142-1a20484d2569?auto=format&fit=crop&w=800&q=80",
                4.9,
                384,
                "Flagship 2026",
                true,
                iphoneSpecs,
                "2 Ans Garantie Constructeur Apple",
                now,
                now
        ));

        Map<String, String> s25Specs = new HashMap<>();
        s25Specs.put("Écran", "6.8\" Dynamic AMOLED 2X QHD+ 120Hz");
        s25Specs.put("Processeur", "Qualcomm Snapdragon 8 Elite for Galaxy");
        s25Specs.put("Stockage", "512 Go UFS 4.0");
        s25Specs.put("Appareil Photo", "200 MP Ultra Vision + S-Pen intégré + Galaxy AI");
        s25Specs.put("Batterie", "5000 mAh avec charge ultra-rapide 45W");
        saveInMemory(new ProductDocument(
                "prod-samsung-s25-ultra",
                "Samsung Galaxy S25 Ultra 5G",
                "Samsung",
                "phones",
                "Puissance brute avec Snapdragon 8 Elite, Galaxy AI génératif natif, capteur 200 MP et stylet S-Pen intégré dans un châssis en titane renforcé.",
                1399.00,
                1499.00,
                35,
                "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?auto=format&fit=crop&w=800&q=80",
                4.8,
                295,
                "Top Seller",
                true,
                s25Specs,
                "2 Ans Garantie Samsung Care+",
                now,
                now
        ));

        Map<String, String> pixelSpecs = new HashMap<>();
        pixelSpecs.put("Écran", "6.7\" Super Actua OLED 1-120Hz LTPO");
        pixelSpecs.put("Processeur", "Google Tensor G4 avec coprocesseur Titan M2");
        pixelSpecs.put("Stockage", "256 Go");
        pixelSpecs.put("IA", "Google Gemini Pro intégré avec 7 ans de mises à jour");
        pixelSpecs.put("Appareil Photo", "50 MP grand-angle + 48 MP téléobjectif 5x");
        saveInMemory(new ProductDocument(
                "prod-pixel-9-pro-xl",
                "Google Pixel 9 Pro XL",
                "Google",
                "phones",
                "L'expérience Android pure dopée à l'intelligence artificielle Gemini Pro. Sécurité matérielle de niveau bancaire grâce à la puce Titan M2.",
                1199.00,
                1299.00,
                28,
                "https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=800&q=80",
                4.7,
                182,
                "AI Powered",
                false,
                pixelSpecs,
                "2 Ans Garantie Google",
                now,
                now
        ));

        // 2. COMPUTERS & LAPTOPS
        Map<String, String> macbookSpecs = new HashMap<>();
        macbookSpecs.put("Puce", "Apple M4 Max (CPU 16 cœurs, GPU 40 cœurs)");
        macbookSpecs.put("Mémoire Unifiée", "36 Go");
        macbookSpecs.put("Stockage", "1 To SSD PCIe 4.0 ultra-rapide");
        macbookSpecs.put("Écran", "16.2\" Liquid Retina XDR Mini-LED ProMotion 120Hz");
        macbookSpecs.put("Autonomie", "Jusqu'à 24 heures d'autonomie");
        saveInMemory(new ProductDocument(
                "prod-macbook-pro-16-m4",
                "Apple MacBook Pro 16\" M4 Max",
                "Apple",
                "computers",
                "La station de travail portable ultime pour développeurs, créateurs 3D et ingénieurs. Puce M4 Max avec 36 Go de mémoire unifiée et écran Liquid Retina XDR époustouflant.",
                3499.00,
                3899.00,
                19,
                "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=800&q=80",
                5.0,
                412,
                "Pro Choice",
                true,
                macbookSpecs,
                "2 Ans Garantie Apple Hardware",
                now,
                now
        ));

        Map<String, String> dellSpecs = new HashMap<>();
        dellSpecs.put("Processeur", "Intel Core Ultra 9 185H (16 cœurs, 5.1 GHz)");
        dellSpecs.put("Carte Graphique", "NVIDIA GeForce RTX 4070 8 Go GDDR6");
        dellSpecs.put("Mémoire", "32 Go LPDDR5x 7467 MHz");
        dellSpecs.put("Stockage", "1 To SSD NVMe M.2");
        dellSpecs.put("Écran", "16.3\" 4K+ OLED Tactile InfinityEdge");
        saveInMemory(new ProductDocument(
                "prod-dell-xps-16-oled",
                "Dell XPS 16 OLED Ultra 9",
                "Dell",
                "computers",
                "Design futuriste en aluminium usiné CNC et verre Gorilla Glass. Dalle 4K+ OLED tactile, carte graphique NVIDIA RTX 4070 et processeur Intel Core Ultra 9.",
                2799.00,
                2999.00,
                15,
                "https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?auto=format&fit=crop&w=800&q=80",
                4.8,
                156,
                "OLED Master",
                true,
                dellSpecs,
                "3 Ans Garantie Dell ProSupport J+1",
                now,
                now
        ));

        Map<String, String> legionSpecs = new HashMap<>();
        legionSpecs.put("Processeur", "AMD Ryzen 9 7945HX (16 cœurs / 32 threads)");
        legionSpecs.put("Carte Graphique", "NVIDIA GeForce RTX 4080 12 Go GDDR6");
        legionSpecs.put("Mémoire", "32 Go DDR5 5600 MHz Dual-Channel");
        legionSpecs.put("Écran", "16\" WQXGA 240Hz 500 nits 100% sRGB");
        legionSpecs.put("Refroidissement", "Chambre à vapeur Legion Coldfront 5.0");
        saveInMemory(new ProductDocument(
                "prod-lenovo-legion-pro-7",
                "Lenovo Legion Pro 7 Gen 9",
                "Lenovo",
                "computers",
                "Monstre de performance gaming et d'intelligence artificielle avec RTX 4080, écran ultra-rapide 240Hz et refroidissement avancé par chambre à vapeur.",
                2499.00,
                2699.00,
                22,
                "https://images.unsplash.com/photo-1603302576837-37561b2e2302?auto=format&fit=crop&w=800&q=80",
                4.9,
                210,
                "Ultra High FPS",
                false,
                legionSpecs,
                "2 Ans Garantie Constructeur Lenovo",
                now,
                now
        ));

        // 3. PRINTERS (IMPRIMANTES)
        Map<String, String> hpSpecs = new HashMap<>();
        hpSpecs.put("Type", "Multifonction Laser Couleur 4-en-1");
        hpSpecs.put("Fonctions", "Impression, Copie, Numérisation, Fax Recto-Verso Auto");
        hpSpecs.put("Vitesse", "Jusqu'à 33 ppm noir et couleur");
        hpSpecs.put("Résolution", "1200 x 1200 ppp optimisé");
        hpSpecs.put("Connectivité", "Wi-Fi bi-bande sécurisé, Gigabit Ethernet, AirPrint, HP Wolf Pro Security");
        saveInMemory(new ProductDocument(
                "prod-hp-laserjet-4301fdw",
                "HP Color LaserJet Pro MFP 4301fdw",
                "HP",
                "printers",
                "Imprimante laser professionnelle haute productivité avec suite de cybersécurité HP Wolf Pro intégrée. Recto-verso automatique et numérisation ultra-rapide.",
                549.00,
                629.00,
                30,
                "https://images.unsplash.com/photo-1612815154858-60aa4c59eaa6?auto=format&fit=crop&w=800&q=80",
                4.8,
                144,
                "Enterprise Choice",
                true,
                hpSpecs,
                "3 Ans Garantie Commerciale HP",
                now,
                now
        ));

        Map<String, String> canonSpecs = new HashMap<>();
        canonSpecs.put("Type", "Imprimante Multifonction Réservoirs Rechargeables (MegaTank)");
        canonSpecs.put("Économie", "Jusqu'à 85% d'économie sur le coût par page");
        canonSpecs.put("Vitesse", "24 ipm en noir, 15.5 ipm en couleur");
        canonSpecs.put("Capacité", "Bac papier géant de 600 feuilles");
        canonSpecs.put("Réseau", "Wi-Fi, Ethernet, WPA3 Entreprise");
        saveInMemory(new ProductDocument(
                "prod-canon-maxify-gx7020",
                "Canon MAXIFY GX7020 MegaTank",
                "Canon",
                "printers",
                "Solution d'impression MegaTank économique sans cartouche à très grand volume. Encre pigmentée résistante à l'eau et aux surligneurs.",
                489.00,
                559.00,
                25,
                "https://images.unsplash.com/photo-1589492477829-5e65395b66cc?auto=format&fit=crop&w=800&q=80",
                4.7,
                119,
                "Eco Save",
                false,
                canonSpecs,
                "2 Ans Garantie Canon On-Site",
                now,
                now
        ));

        Map<String, String> epsonSpecs = new HashMap<>();
        epsonSpecs.put("Technologie", "PrecisionCore Heat-Free sans chaleur");
        epsonSpecs.put("Vitesse", "25 ppm en noir et couleur sans préchauffage");
        epsonSpecs.put("Écran", "Écran tactile couleur intuitif de 10.9 cm (4.3\")");
        epsonSpecs.put("Bacs", "3 bacs papier indépendants (500 feuilles)");
        saveInMemory(new ProductDocument(
                "prod-epson-ecotank-et5850",
                "Epson EcoTank Pro ET-5850 Supertank",
                "Epson",
                "printers",
                "Imprimante tout-en-un révolutionnaire avec technologie zéro chaleur PrecisionCore. Vitesse instantanée dès la première page et recharge ultra-propre.",
                699.00,
                799.00,
                18,
                "https://images.unsplash.com/photo-1563770660941-20978e870e26?auto=format&fit=crop&w=800&q=80",
                4.9,
                97,
                "Heavy Duty",
                true,
                epsonSpecs,
                "2 Ans Garantie Epson Pro",
                now,
                now
        ));

        // 4. AUDIO & WEARABLES
        Map<String, String> sonySpecs = new HashMap<>();
        sonySpecs.put("Réduction de Bruit", "Double processeur HD QN1 + 8 microphones");
        sonySpecs.put("Autonomie", "30 heures avec charge rapide (3 min = 3h d'écoute)");
        sonySpecs.put("Audio", "Hi-Res Audio Sans Fil, LDAC, DSEE Extreme");
        sonySpecs.put("Connectivité", "Bluetooth 5.2 multipoint");
        saveInMemory(new ProductDocument(
                "prod-sony-wh1000xm5",
                "Sony WH-1000XM5 Noise Cancelling",
                "Sony",
                "audio",
                "La référence absolue de la réduction de bruit active. Son Haute Résolution certifié, appels d'une clarté cristalline et confort ergonomique sans pression.",
                349.00,
                399.00,
                50,
                "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80",
                4.9,
                520,
                "Audiophile #1",
                true,
                sonySpecs,
                "2 Ans Garantie Sony",
                now,
                now
        ));

        Map<String, String> airpodsSpecs = new HashMap<>();
        airpodsSpecs.put("Audio", "Transducteur dynamique conçu par Apple avec Audio Spatial personnalisé");
        airpodsSpecs.put("Port", "USB-C nouvelle génération avec audio haute fidélité sans perte");
        airpodsSpecs.put("Finition", "Arceau en mesh respirant et coques en aluminium anodisé");
        saveInMemory(new ProductDocument(
                "prod-airpods-max-usb-c",
                "Apple AirPods Max (USB-C)",
                "Apple",
                "audio",
                "Casque supra-auriculaire d'exception avec Audio Spatial immersif et suivi dynamique des mouvements de la tête. Finition premium en aluminium anodisé.",
                579.00,
                629.00,
                32,
                "https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=800&q=80",
                4.8,
                314,
                "Luxury Audio",
                false,
                airpodsSpecs,
                "2 Ans Garantie Apple",
                now,
                now
        ));

        log.info("[ProductCatalog] Initialisation réussie de {} produits électroniques phares.", memoryProducts.size());
    }

    private void saveInMemory(ProductDocument doc) {
        memoryProducts.put(doc.getId(), doc);
    }

    public List<ProductDocument> findAll() {
        if (FirestoreConfig.isOfflineMode()) {
            return new ArrayList<>(memoryProducts.values());
        }

        try {
            ApiFuture<QuerySnapshot> future = firestore.collection(PRODUCTS_COLLECTION).get();
            QuerySnapshot snapshot = future.get();
            if (snapshot.isEmpty()) {
                // Si la collection Firestore est vide, on la remplit avec nos graines et on retourne
                for (ProductDocument doc : memoryProducts.values()) {
                    firestore.collection(PRODUCTS_COLLECTION).document(doc.getId()).set(doc);
                }
                return new ArrayList<>(memoryProducts.values());
            }

            List<ProductDocument> results = new ArrayList<>();
            for (QueryDocumentSnapshot snap : snapshot.getDocuments()) {
                ProductDocument doc = snap.toObject(ProductDocument.class);
                if (doc != null) {
                    if (doc.getId() == null) {
                        doc.setId(snap.getId());
                    }
                    results.add(doc);
                }
            }
            return results;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption de la requête Firestore.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (Exception e) {
            log.warn("[ProductCatalog] Firestore indisponible, utilisation du cache mémoire : {}", e.getMessage());
            return new ArrayList<>(memoryProducts.values());
        }
    }

    public Optional<ProductDocument> findById(String id) {
        if (FirestoreConfig.isOfflineMode()) {
            return Optional.ofNullable(memoryProducts.get(id));
        }

        try {
            DocumentSnapshot snapshot = firestore.collection(PRODUCTS_COLLECTION).document(id).get().get();
            if (!snapshot.exists()) {
                return Optional.ofNullable(memoryProducts.get(id));
            }
            ProductDocument doc = snapshot.toObject(ProductDocument.class);
            if (doc != null && doc.getId() == null) {
                doc.setId(snapshot.getId());
            }
            return Optional.ofNullable(doc);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption de la requête Firestore.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (Exception e) {
            log.warn("[ProductCatalog] Fallback mémoire pour findById : {}", e.getMessage());
            return Optional.ofNullable(memoryProducts.get(id));
        }
    }

    public ProductDocument save(ProductDocument product) {
        if (product.getId() == null || product.getId().trim().isEmpty()) {
            product.setId("prod-" + UUID.randomUUID().toString());
        }
        Timestamp now = Timestamp.now();
        if (product.getCreatedAt() == null) {
            product.setCreatedAt(now);
        }
        product.setUpdatedAt(now);

        memoryProducts.put(product.getId(), product);

        if (!FirestoreConfig.isOfflineMode()) {
            try {
                firestore.collection(PRODUCTS_COLLECTION).document(product.getId()).set(product);
            } catch (Exception e) {
                log.warn("[ProductCatalog] Échec de synchronisation Firestore lors du save : {}", e.getMessage());
            }
        }
        return product;
    }

    public boolean deleteById(String id) {
        boolean removed = memoryProducts.remove(id) != null;
        if (!FirestoreConfig.isOfflineMode()) {
            try {
                firestore.collection(PRODUCTS_COLLECTION).document(id).delete();
                return true;
            } catch (Exception e) {
                log.warn("[ProductCatalog] Échec delete Firestore : {}", e.getMessage());
            }
        }
        return removed;
    }
}

