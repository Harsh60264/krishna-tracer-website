import type {
  DeliveryAddress,
  FulfilmentStatus,
  Product,
  StoreOrder,
} from '../types';
import { isValidIndianPinCode } from './delivery.js';

export interface CustomerIdentity {
  id: string;
  email: string;
}

export interface WhatsAppOrderRequest {
  confirmed: boolean;
  customer: DeliveryAddress;
  items: Array<{ productId: string; variantId?: string; quantity: number }>;
  deliveryCharge: number;
  paymentStatus: 'PENDING' | 'PAID';
}

export interface NewWhatsAppOrderMetadata {
  reference: string;
  at: string;
  statusTokenHash: string;
  idempotencyKey: string;
}

export interface FulfilmentUpdate {
  status: unknown;
  courier?: unknown;
  trackingNumber?: unknown;
  note?: unknown;
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const allowedFulfilmentStatuses: FulfilmentStatus[] = [
  'New',
  'Processing',
  'Packed',
  'Shipped',
  'Out for delivery',
  'Delivered',
  'Cancelled',
];

export function normalizeCustomerEmail(email: string | undefined): string {
  return email?.trim().toLowerCase() || '';
}

export function attachOrdersToCustomer(
  orders: StoreOrder[],
  identity: CustomerIdentity,
): { orders: StoreOrder[]; linked: boolean } {
  const email = normalizeCustomerEmail(identity.email);
  let linked = false;
  for (const order of orders) {
    if (!order.customerUserId && normalizeCustomerEmail(order.address.email) === email) {
      order.customerUserId = identity.id;
      linked = true;
    }
  }
  return {
    orders: orders.filter((order) => order.customerUserId === identity.id),
    linked,
  };
}

function getPricedItem(
  requested: WhatsAppOrderRequest['items'][number],
  products: Product[],
) {
  const product = products.find((candidate) => candidate.id === requested.productId);
  if (!product) throw new Error('One or more selected products could not be found.');

  const variant = product.variants?.length
    ? product.variants.find((candidate) => candidate.id === requested.variantId)
    : requested.variantId
      ? undefined
      : null;
  if (product.variants?.length && !variant) {
    throw new Error(`Select a valid option for ${product.name}.`);
  }

  const regularUnitPrice = variant?.price ?? product.price;
  if (!Number.isFinite(regularUnitPrice) || (regularUnitPrice ?? 0) <= 0) {
    throw new Error(`${product.name} does not have a usable price.`);
  }
  const salePrice = variant?.salePrice ?? product.salePrice;
  const unitPrice = Number.isFinite(salePrice) && Number(salePrice) > 0 && Number(salePrice) < regularUnitPrice!
    ? Number(salePrice)
    : regularUnitPrice!;
  const minimum = product.minimumQuantity || 1;
  const step = product.quantityStep || 1;
  const stepsFromMinimum = (requested.quantity - minimum) / step;
  if (
    !Number.isFinite(requested.quantity) ||
    requested.quantity < minimum ||
    Math.abs(stepsFromMinimum - Math.round(stepsFromMinimum)) > 1e-8
  ) {
    throw new Error(`Quantity for ${product.name} must be at least ${minimum} and follow increments of ${step} ${product.sellingUnit || 'piece'}.`);
  }

  const discountAmount = Math.round((regularUnitPrice! - unitPrice + Number.EPSILON) * 100) / 100;
  return {
    product,
    item: {
      productId: product.id,
      variantId: variant?.id,
      name: product.name,
      variantLabel: variant?.label,
      quantity: requested.quantity,
      unit: product.sellingUnit || 'piece',
      unitPrice,
      regularUnitPrice: regularUnitPrice!,
      discountAmount,
      discountPercent: discountAmount > 0 ? Math.floor(discountAmount / regularUnitPrice! * 100) : 0,
      image: variant?.image || product.image,
    },
  };
}

export function createWhatsAppOrder(
  input: WhatsAppOrderRequest,
  products: Product[],
  metadata: NewWhatsAppOrderMetadata,
): StoreOrder {
  if (input.confirmed !== true) {
    throw new Error('Confirm this WhatsApp order before saving.');
  }
  const customer = input.customer;
  if (
    !customer ||
    typeof customer.fullName !== 'string' || customer.fullName.trim().length < 2 || customer.fullName.length > 200 ||
    typeof customer.mobile !== 'string' || customer.mobile.replace(/\D/g, '').length < 10 || customer.mobile.replace(/\D/g, '').length > 13 ||
    typeof customer.email !== 'string' || customer.email.length > 320 || !emailPattern.test(customer.email.trim()) ||
    typeof customer.address !== 'string' || customer.address.trim().length < 5 || customer.address.length > 500 ||
    (customer.landmark !== undefined && (typeof customer.landmark !== 'string' || customer.landmark.length > 200)) ||
    typeof customer.pinCode !== 'string' || !isValidIndianPinCode(customer.pinCode) ||
    typeof customer.city !== 'string' || customer.city.trim().length < 2 || customer.city.length > 100 ||
    typeof customer.state !== 'string' || customer.state.trim().length < 2 || customer.state.length > 100
  ) {
    throw new Error('Enter valid customer contact and delivery details.');
  }
  if (
    !Array.isArray(input.items) ||
    input.items.length === 0 ||
    input.items.length > 30 ||
    !Number.isFinite(input.deliveryCharge) ||
    input.deliveryCharge < 0 ||
    input.deliveryCharge > 100000 ||
    (input.paymentStatus !== 'PENDING' && input.paymentStatus !== 'PAID')
  ) {
    throw new Error('Enter valid order items, delivery charge, and payment status.');
  }

  const resolved = input.items.map((requested) => {
    if (
      !requested ||
      typeof requested.productId !== 'string' ||
      requested.productId.length > 200 ||
      !Number.isFinite(requested.quantity) ||
      requested.quantity <= 0 ||
      requested.quantity > 10000 ||
      (requested.variantId !== undefined && typeof requested.variantId !== 'string')
    ) {
      throw new Error('One or more order items are invalid.');
    }
    return getPricedItem(requested, products);
  });
  const items = resolved.map(({ item }) => item);
  const subtotal = roundMoney(items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0));
  const taxAmount = roundMoney(resolved.reduce(
    (sum, { item, product }) => sum + item.unitPrice * item.quantity * (product.taxRatePercent || 0) / 100,
    0,
  ));
  const deliveryCharge = roundMoney(input.deliveryCharge);
  const firstItem = items[0];
  const at = metadata.at;

  return {
    reference: metadata.reference,
    createdAt: at,
    updatedAt: at,
    source: 'WhatsApp',
    statusTokenHash: metadata.statusTokenHash,
    idempotencyKey: metadata.idempotencyKey,
    productId: firstItem.productId,
    variantId: firstItem.variantId,
    item: {
      name: firstItem.name,
      variantLabel: firstItem.variantLabel,
      quantity: firstItem.quantity,
      unit: firstItem.unit,
      unitPrice: firstItem.unitPrice,
      regularUnitPrice: firstItem.regularUnitPrice,
      discountAmount: firstItem.discountAmount,
      discountPercent: firstItem.discountPercent,
      image: firstItem.image,
    },
    items,
    address: {
      fullName: customer.fullName.trim(),
      mobile: customer.mobile.trim(),
      email: normalizeCustomerEmail(customer.email),
      address: customer.address.trim(),
      landmark: customer.landmark?.trim(),
      pinCode: customer.pinCode.trim(),
      city: customer.city.trim(),
      state: customer.state.trim(),
    },
    subtotal,
    deliveryCharge,
    taxAmount,
    total: roundMoney(subtotal + deliveryCharge + taxAmount),
    paymentStatus: input.paymentStatus,
    fulfilmentStatus: 'New',
    inventoryReserved: false,
    orderExpiryTime: at,
    statusHistory: [{ status: 'New', at, note: 'Confirmed WhatsApp order.' }],
  };
}

export function applyFulfilmentUpdate(
  order: StoreOrder,
  update: FulfilmentUpdate,
  at: string,
): string | null {
  if (typeof update.status !== 'string' || !allowedFulfilmentStatuses.includes(update.status as FulfilmentStatus)) {
    return 'Invalid fulfilment status.';
  }
  const status = update.status as FulfilmentStatus;
  const isPendingCodOrder = order.paymentMethod === 'Cash on Delivery' && order.paymentStatus === 'PENDING';
  if (status === 'Cancelled' && order.paymentStatus === 'PAID') {
    return 'Paid orders cannot be cancelled here; resolve any refund through the applicable payment channel first.';
  }
  if (
    order.source !== 'WhatsApp' &&
    !isPendingCodOrder &&
    order.paymentStatus !== 'PAID' &&
    !['New', 'Cancelled'].includes(status)
  ) {
    return 'Only provider-verified paid website orders can be processed or shipped.';
  }

  order.fulfilmentStatus = status;
  order.courier = typeof update.courier === 'string' ? update.courier.trim().slice(0, 100) : order.courier;
  order.trackingNumber = typeof update.trackingNumber === 'string'
    ? update.trackingNumber.trim().slice(0, 100)
    : order.trackingNumber;
  order.statusHistory = order.statusHistory || [];
  order.statusHistory.push({
    status,
    at,
    note: typeof update.note === 'string' ? update.note.trim().slice(0, 250) || undefined : undefined,
  });
  order.updatedAt = at;
  return null;
}

export function customerOrderForIdentity(
  orders: StoreOrder[],
  reference: string,
  identity: CustomerIdentity,
): { order: StoreOrder | null; linked: boolean } {
  const result = attachOrdersToCustomer(orders, identity);
  return {
    order: result.orders.find((candidate) => candidate.reference === reference) || null,
    linked: result.linked,
  };
}
