package com.securetech.cart;

import com.securetech.cart.dto.CartItemRequest;
import com.securetech.cart.dto.CartResponse;
import com.securetech.orders.PurchaseRateLimiter;
import com.securetech.security.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/cart")
public class CartController {
    private final CartService service;
    private final CurrentUser currentUser;
    private final PurchaseRateLimiter rateLimiter;
    public CartController(CartService service, CurrentUser currentUser, PurchaseRateLimiter rateLimiter) {
        this.service = service; this.currentUser = currentUser; this.rateLimiter = rateLimiter;
    }

    @GetMapping public CartResponse get() { rateLimiter.checkCart(currentUser.getId()); return service.get(currentUser.getId()); }
    @PutMapping("/items") public CartResponse put(@Valid @RequestBody CartItemRequest request) {
        rateLimiter.checkCart(currentUser.getId());
        return service.put(currentUser.getId(), request);
    }
    @DeleteMapping("/items") public CartResponse remove(@RequestParam String productId) {
        rateLimiter.checkCart(currentUser.getId());
        return service.remove(currentUser.getId(), productId);
    }
    @DeleteMapping public ResponseEntity<CartResponse> clear() {
        rateLimiter.checkCart(currentUser.getId());
        return ResponseEntity.ok(service.clear(currentUser.getId()));
    }
}
