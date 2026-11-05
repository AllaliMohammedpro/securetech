package com.securetech.cart;

import com.securetech.cart.dto.CartItemRequest;
import com.securetech.cart.dto.CartResponse;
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
    public CartController(CartService service, CurrentUser currentUser) { this.service = service; this.currentUser = currentUser; }

    @GetMapping public CartResponse get() { return service.get(currentUser.getId()); }
    @PutMapping("/items") public CartResponse put(@Valid @RequestBody CartItemRequest request) { return service.put(currentUser.getId(), request); }
    @DeleteMapping("/items") public CartResponse remove(@RequestParam String productId) { return service.remove(currentUser.getId(), productId); }
    @DeleteMapping public ResponseEntity<CartResponse> clear() { return ResponseEntity.ok(service.clear(currentUser.getId())); }
}
