package com.securetech.orders;

import com.securetech.orders.dto.CreateOrderRequest;
import com.securetech.orders.dto.OrderResponse;
import com.securetech.orders.dto.UpdateOrderStatusRequest;
import com.securetech.security.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.ResponseStatus;

import java.util.List;

@RestController
@RequestMapping("/api/orders")
public class OrderController {
    private final OrderService service;
    private final CurrentUser currentUser;
    private final PurchaseRateLimiter rateLimiter;
    public OrderController(OrderService service, CurrentUser currentUser, PurchaseRateLimiter rateLimiter) {
        this.service = service; this.currentUser = currentUser; this.rateLimiter = rateLimiter;
    }

    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public OrderResponse create(@Valid @RequestBody CreateOrderRequest request,
                                @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey) {
        rateLimiter.checkOrder(currentUser.getId());
        return service.create(currentUser.getId(), request, idempotencyKey);
    }
    @GetMapping public List<OrderResponse> list() { return service.list(currentUser.getId()); }
    @GetMapping("/admin") @PreAuthorize("hasRole('ADMIN')")
    public List<OrderResponse> listAllForAdmin() { return service.listAll(); }
    @GetMapping("/{id}") public OrderResponse get(@PathVariable String id) { return service.getForUser(currentUser.getId(), id, currentUser.isAdmin()); }
    @DeleteMapping("/{id}") public OrderResponse cancel(@PathVariable String id) { return service.cancel(currentUser.getId(), id); }

    @PatchMapping("/{id}/status") @PreAuthorize("hasRole('ADMIN')")
    public OrderResponse updateStatus(@PathVariable String id, @Valid @RequestBody UpdateOrderStatusRequest request) {
        return service.updateStatus(id, request.status().trim().toUpperCase());
    }
}
