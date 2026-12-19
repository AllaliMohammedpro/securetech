package com.securetech.orders;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.securetech.cart.CartService;
import com.securetech.cart.dto.CartItemResponse;
import com.securetech.cart.dto.CartResponse;
import com.securetech.exception.AppException;
import com.securetech.orders.dto.CreateOrderRequest;
import com.securetech.orders.dto.OrderResponse;
import com.securetech.orders.dto.ShippingAddressRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutionException;

@Service
public class OrderService {
    private static final Set<String> STATUSES = Set.of("AWAITING_PAYMENT", "PAID", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED");
    private final OrderRepository orders;
    private final CartService carts;
    private final Firestore firestore;
    private final StockService stock;

    public OrderService(OrderRepository orders, CartService carts, Firestore firestore, StockService stock) {
        this.orders = orders; this.carts = carts; this.firestore = firestore; this.stock = stock;
    }

    public OrderResponse create(String userId, CreateOrderRequest request) { return create(userId, request, null); }

    /**
     * Crée la commande à partir du panier. Le stock est retiré de façon atomique (F3.4) ;
     * avec une clé d'idempotence (S3.7), rejouer la même requête renvoie la même commande sans second retrait.
     */
    public OrderResponse create(String userId, CreateOrderRequest request, String idempotencyKey) {
        Map<String, String> shippingAddress = addressMap(request.shippingAddress());
        String orderId = null;
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            String safeKey = idempotencyKey.trim();
            if (safeKey.length() > 128) throw new AppException("La clé d'idempotence est trop longue.", HttpStatus.BAD_REQUEST);
            orderId = digest(userId + ":" + safeKey);
            Map<String, Object> existing = orders.findIfExists(orderId);
            if (existing != null) return replay(existing, shippingAddress);
        }
        CartResponse cart = carts.get(userId);
        if (cart.items().isEmpty()) throw new AppException("Le panier est vide.", HttpStatus.UNPROCESSABLE_ENTITY);
        List<Map<String, Object>> items = new ArrayList<>();
        long total = 0;
        String currency = null;
        for (CartItemResponse item : cart.items()) {
            Map<String, Object> product = product(item.productId());
            Object availableValue = product.get("available");
            if (Boolean.FALSE.equals(availableValue) || "INACTIVE".equalsIgnoreCase(String.valueOf(product.get("status"))))
                throw new AppException("Un produit du panier n'est plus disponible.", HttpStatus.CONFLICT);
            Object stockValue = product.get("stock");
            if (stockValue instanceof Number stock && stock.intValue() < item.quantity())
                throw new AppException("Le stock est insuffisant pour un produit du panier.", HttpStatus.CONFLICT);
            Object rawPrice = product.get("price");
            if (!(rawPrice instanceof Number)) throw new AppException("Le catalogue doit fournir un prix numérique pour chaque produit.", HttpStatus.SERVICE_UNAVAILABLE);
            long unitPrice = new BigDecimal(rawPrice.toString()).movePointRight(2).setScale(0, RoundingMode.HALF_UP).longValueExact();
            String itemCurrency = String.valueOf(product.getOrDefault("currency", "MAD")).toUpperCase();
            if (currency != null && !currency.equals(itemCurrency)) throw new AppException("Les produits du panier utilisent des devises différentes.", HttpStatus.CONFLICT);
            currency = itemCurrency;
            long lineTotal = Math.multiplyExact(unitPrice, item.quantity());
            total = Math.addExact(total, lineTotal);
            Map<String, Object> snapshot = new HashMap<>();
            snapshot.put("productId", item.productId()); snapshot.put("name", String.valueOf(product.getOrDefault("name", item.productId())));
            snapshot.put("quantity", item.quantity()); snapshot.put("unitPriceMinor", unitPrice); snapshot.put("lineTotalMinor", lineTotal);
            items.add(snapshot);
        }
        Timestamp now = Timestamp.now();
        Map<String, Object> data = new HashMap<>();
        data.put("userId", userId); data.put("status", "AWAITING_PAYMENT"); data.put("currency", currency);
        data.put("totalMinor", total); data.put("items", items); data.put("shippingAddress", shippingAddress);
        data.put("createdAt", now); data.put("updatedAt", now);
        List<StockService.StockLine> lines = items.stream()
                .map(i -> new StockService.StockLine((String) i.get("productId"), ((Number) i.get("quantity")).intValue())).toList();
        stock.reserve(lines);
        String id = orderId;
        boolean created = true;
        try {
            if (orderId == null) {
                id = orders.create(data);
            } else {
                created = orders.createWithId(orderId, data);
            }
        } catch (RuntimeException ex) {
            stock.release(lines);
            throw ex;
        }
        if (!created) {
            stock.release(lines);
            return replay(orders.find(id), shippingAddress);
        }
        carts.clear(userId);
        return view(orders.find(id));
    }

    private OrderResponse replay(Map<String, Object> existing, Map<String, String> shippingAddress) {
        if (!shippingAddress.equals(existing.get("shippingAddress"))) {
            throw new AppException("Cette clé correspond à une autre adresse de livraison.", HttpStatus.CONFLICT);
        }
        return view(existing);
    }

    public List<OrderResponse> list(String userId) { return orders.findByUser(userId).stream().map(this::view).toList(); }
    public List<OrderResponse> listAll() { return orders.findAll().stream().map(this::view).toList(); }

    public OrderResponse getForUser(String userId, String id) {
        return getForUser(userId, id, false);
    }

    public OrderResponse getForUser(String userId, String id, boolean isAdmin) {
        Map<String, Object> order = orders.find(id);
        ensureOwnerOrAdmin(userId, order, isAdmin);
        return view(order);
    }

    public OrderResponse cancel(String userId, String id) {
        Map<String, Object> order = orders.find(id); ensureOwnerOrAdmin(userId, order, false);
        if (!"AWAITING_PAYMENT".equals(order.get("status"))) throw new AppException("Cette commande ne peut plus être annulée.", HttpStatus.CONFLICT);
        changeStatus(id, order, "AWAITING_PAYMENT", "CANCELLED");
        return getForUser(userId, id);
    }

    public OrderResponse updateStatus(String id, String status) {
        if (!STATUSES.contains(status)) throw new AppException("Statut de commande invalide.", HttpStatus.BAD_REQUEST);
        Map<String, Object> order = orders.find(id);
        String current = String.valueOf(order.get("status"));
        if (!allowedTransition(current, status)) throw new AppException("Transition de statut non autorisée.", HttpStatus.CONFLICT);
        changeStatus(id, order, current, status);
        return view(orders.find(id));
    }

    /** Passage atomique d'un statut à l'autre ; une annulation remet les articles en stock (F3.6), une seule fois. */
    private void changeStatus(String id, Map<String, Object> order, String expected, String next) {
        if (!orders.updateStatusIfCurrent(id, expected, next))
            throw new AppException("Le statut de la commande a déjà changé.", HttpStatus.CONFLICT);
        if ("CANCELLED".equals(next)) stock.release(linesOf(order));
    }

    private List<StockService.StockLine> linesOf(Map<String, Object> order) {
        List<StockService.StockLine> lines = new ArrayList<>();
        if (order.get("items") instanceof List<?> items) {
            for (Object item : items) {
                if (item instanceof Map<?, ?> line && line.get("productId") instanceof String productId && line.get("quantity") instanceof Number qty)
                    lines.add(new StockService.StockLine(productId, qty.intValue()));
            }
        }
        return lines;
    }

    private static String digest(String value) {
        try { return java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(value.getBytes(java.nio.charset.StandardCharsets.UTF_8))); }
        catch (java.security.NoSuchAlgorithmException ex) { throw new IllegalStateException("SHA-256 indisponible", ex); }
    }

    public Map<String, Object> requireOrder(String id) { return orders.find(id); }
    public void markPaid(String id) {
        Map<String, Object> order = orders.find(id);
        if ("PAID".equals(order.get("status"))) return;
        if (!"AWAITING_PAYMENT".equals(order.get("status"))) throw new AppException("La commande n'attend pas un paiement.", HttpStatus.CONFLICT);
        orders.updateStatus(id, "PAID");
    }

    public boolean hasDeliveredPurchase(String userId, String productId) {
        return orders.findByUser(userId).stream().anyMatch(order -> "DELIVERED".equals(order.get("status"))
                && order.get("items") instanceof List<?> items
                && items.stream().anyMatch(item -> item instanceof Map<?, ?> line && productId.equals(line.get("productId"))));
    }

    private Map<String, Object> product(String id) {
        try {
            DocumentSnapshot snapshot = firestore.collection("products").document(id).get().get();
            if (!snapshot.exists()) throw new AppException("Un produit du panier n'existe plus.", HttpStatus.CONFLICT);
            return snapshot.getData();
        } catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Vérification du catalogue interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Catalogue momentanément indisponible.", HttpStatus.SERVICE_UNAVAILABLE); }
    }

    private void ensureOwnerOrAdmin(String userId, Map<String, Object> order, boolean isAdmin) {
        if (!isAdmin && !userId.equals(order.get("userId"))) throw new AppException("Commande introuvable.", HttpStatus.NOT_FOUND);
    }
    private boolean allowedTransition(String current, String next) {
        return switch (current) {
            case "AWAITING_PAYMENT" -> "CANCELLED".equals(next);
            case "PAID" -> Set.of("PROCESSING", "CANCELLED").contains(next);
            case "PROCESSING" -> Set.of("SHIPPED", "CANCELLED").contains(next);
            case "SHIPPED" -> "DELIVERED".equals(next);
            default -> false;
        };
    }
    private Map<String, String> addressMap(ShippingAddressRequest a) {
        Map<String, String> m = new HashMap<>(); m.put("recipient", a.recipient().trim()); m.put("line1", a.line1().trim());
        if (a.line2() != null && !a.line2().isBlank()) m.put("line2", a.line2().trim());
        m.put("city", a.city().trim()); m.put("postalCode", a.postalCode().trim()); m.put("countryCode", a.countryCode().trim().toUpperCase()); return m;
    }
    private OrderResponse view(Map<String, Object> data) {
        return new OrderResponse((String)data.get("id"), (String)data.get("status"), (String)data.get("currency"),
                ((Number)data.getOrDefault("totalMinor", 0)).longValue(), (List<Map<String,Object>>)data.getOrDefault("items", List.of()),
                (Map<String,String>)data.getOrDefault("shippingAddress", Map.of()), instant(data.get("createdAt")), instant(data.get("updatedAt")));
    }
    private Instant instant(Object o) { return o instanceof Timestamp t ? t.toDate().toInstant() : null; }
}
