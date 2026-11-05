package com.securetech.orders.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ShippingAddressRequest(@NotBlank @Size(max=100) String recipient,
                                     @NotBlank @Size(max=180) String line1,
                                     @Size(max=180) String line2,
                                     @NotBlank @Size(max=100) String city,
                                     @NotBlank @Size(max=24) String postalCode,
                                     @NotBlank @Size(max=2) String countryCode) {}
