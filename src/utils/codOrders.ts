import type { Product, StoreOrder } from '../types';

type OrderLine = NonNullable<StoreOrder['items']>[number];

export function consumeCashOnDeliveryInventory(
  order: StoreOrder,
  products: Product[],
  reservedQuantity: (productId: string, variantId?: string, exceptReference?: string) => number,
): boolean {
  if (order.paymentMethod !== 'Cash on Delivery' || !order.inventoryReserved) return false;

  const items: OrderLine[] = order.items || [{
    productId: order.productId,
    variantId: order.variantId,
    name: order.item.name,
    variantLabel: order.item.variantLabel,
    quantity: order.item.quantity,
    unit: order.item.unit,
    unitPrice: order.item.unitPrice,
    regularUnitPrice: order.item.regularUnitPrice,
    discountAmount: order.item.discountAmount,
    discountPercent: order.item.discountPercent,
    image: order.item.image,
  }];
  const stockUpdates = items.map((item) => {
    const product = products.find((candidate) => candidate.id === item.productId);
    const variant = item.variantId
      ? product?.variants?.find((candidate) => candidate.id === item.variantId)
      : undefined;
    const stock = item.variantId ? variant?.stockQuantity : product?.stockQuantity;
    const available = (stock ?? 0) - reservedQuantity(item.productId, item.variantId, order.reference);
    return { product, variant, item, available };
  });

  if (stockUpdates.some(({ product, variant, item, available }) =>
    !product || (item.variantId && !variant) || available < item.quantity
  )) {
    return false;
  }

  for (const { product, variant, item } of stockUpdates) {
    if (variant) variant.stockQuantity -= item.quantity;
    else if (product) product.stockQuantity = (product.stockQuantity ?? 0) - item.quantity;
  }
  order.inventoryReserved = false;
  return true;
}

export function markCodPaymentCollected(order: StoreOrder, at: string, collectedBy: string): string | null {
  if (order.paymentMethod !== 'Cash on Delivery') {
    return 'Only Cash on Delivery orders can be marked as collected.';
  }
  if (order.paymentStatus === 'PAID') return null;
  if (order.paymentStatus !== 'PENDING' || order.fulfilmentStatus === 'Cancelled') {
    return 'Only pending, non-cancelled COD orders can be collected.';
  }

  order.paymentStatus = 'PAID';
  order.paymentCollectedAt = at;
  order.paymentCollectedBy = collectedBy;
  order.updatedAt = at;
  return null;
}
