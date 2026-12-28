package com.devdocs.orders;

import java.math.BigDecimal;
import java.util.List;

/**
 * Processes customer orders, validates inventory, and computes totals with tax.
 */
public class OrderProcessor {

    private static final BigDecimal DEFAULT_TAX_RATE = new BigDecimal("0.08");

    public record LineItem(String sku, int quantity, BigDecimal unitPrice) {
        public BigDecimal subtotal() {
            return unitPrice.multiply(BigDecimal.valueOf(quantity));
        }
    }

    public record OrderSummary(String orderId, BigDecimal subtotal, BigDecimal tax, BigDecimal total) {}

    /**
     * Calculate itemized subtotal, tax, and grand total for an order.
     */
    public OrderSummary calculateSummary(String orderId, List<LineItem> items) {
        if (items == null || items.isEmpty()) {
            throw new IllegalArgumentException("Order must contain at least one line item.");
        }
        BigDecimal subtotal = items.stream()
                .map(LineItem::subtotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal tax = subtotal.multiply(DEFAULT_TAX_RATE);
        BigDecimal total = subtotal.add(tax);
        return new OrderSummary(orderId, subtotal, tax, total);
    }
}
