package com.securetech.cart;

import com.google.cloud.Timestamp;
import com.securetech.cart.dto.CartItemRequest;
import com.securetech.cart.dto.CartItemResponse;
import com.securetech.cart.dto.CartResponse;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@Service
public class CartService {
    private final CartRepository repository;
    public CartService(CartRepository repository) { this.repository = repository; }

    public CartResponse get(String userId) { return response(repository.findItems(userId)); }
    public CartResponse put(String userId, CartItemRequest request) {
        repository.setQuantity(userId, request.productId().trim(), request.quantity());
        return get(userId);
    }
    public CartResponse remove(String userId, String productId) { repository.remove(userId, productId); return get(userId); }
    public CartResponse clear(String userId) { repository.clear(userId); return get(userId); }

    private CartResponse response(List<Map<String, Object>> items) {
        List<CartItemResponse> result = items.stream().map(item -> new CartItemResponse(
                (String) item.get("productId"), ((Number) item.getOrDefault("quantity", 0)).intValue(),
                instant(item.get("updatedAt")))).toList();
        Instant latest = result.stream().map(CartItemResponse::updatedAt).filter(t -> t != null).max(Instant::compareTo).orElse(null);
        return new CartResponse(result, latest);
    }

    private Instant instant(Object value) { return value instanceof Timestamp t ? t.toDate().toInstant() : null; }
}
