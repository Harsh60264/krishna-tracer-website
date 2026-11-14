import assert from 'node:assert/strict';
import test from 'node:test';
import type { Product, StoreOrder } from '../types';
import { consumeCashOnDeliveryInventory, markCodPaymentCollected } from './codOrders';

function createOrder(overrides: Partial<StoreOrder> = {}): StoreOrder {
  return {
    reference: 'KT-CODTEST',
    createdAt: '2026-06-01T10:00:00.000Z',
    updatedAt: '2026-06-01T10:00:00.000Z',
    source: 'Website',
    paymentMethod: 'Cash on Delivery',
    statusTokenHash: 'test-hash',
    idempotencyKey: 'cod-test-key',
    productId: 'thali',
    item: { name: 'Wedding Thali', quantity: 2, unit: 'piece', unitPrice: 599, image: '/thali.jpg' },
    address: {
      fullName: 'Test Customer',
      mobile: '9911762728',
      address: '12 Test Market',
      pinCode: '110018',
      city: 'New Delhi',
      state: 'Delhi',
    },
    subtotal: 1198,
    deliveryCharge: 50,
    taxAmount: 0,
    total: 1248,
    paymentStatus: 'PENDING',
    fulfilmentStatus: 'New',
    inventoryReserved: true,
    orderExpiryTime: '2026-06-02T10:00:00.000Z',
    statusHistory: [{ status: 'New', at: '2026-06-01T10:00:00.000Z' }],
    items: [{
      productId: 'thali',
      name: 'Wedding Thali',
      quantity: 2,
      unit: 'piece',
      unitPrice: 599,
      image: '/thali.jpg',
    }],
    ...overrides,
  };
}

function createProducts(): Product[] {
  return [{
    id: 'thali',
    name: 'Wedding Thali',
    slug: 'wedding-thali',
    categoryId: 'wedding',
    description: '',
    price: 599,
    isVisible: true,
    isHighlighted: false,
    image: '/thali.jpg',
    stockQuantity: 5,
  }];
}

test('COD consumes inventory once and leaves payment pending', () => {
  const products = createProducts();
  const order = createOrder();
  assert.equal(consumeCashOnDeliveryInventory(order, products, () => 0), true);
  assert.equal(products[0].stockQuantity, 3);
  assert.equal(order.inventoryReserved, false);
  assert.equal(order.paymentStatus, 'PENDING');
  assert.equal(consumeCashOnDeliveryInventory(order, products, () => 0), false);
  assert.equal(products[0].stockQuantity, 3);
});

test('COD inventory failure does not partially decrement products', () => {
  const products = createProducts();
  const order = createOrder({
    items: [
      { productId: 'thali', name: 'Wedding Thali', quantity: 1, unit: 'piece', unitPrice: 599, image: '/thali.jpg' },
      { productId: 'missing', name: 'Unavailable', quantity: 1, unit: 'piece', unitPrice: 1, image: '' },
    ],
  });
  assert.equal(consumeCashOnDeliveryInventory(order, products, () => 0), false);
  assert.equal(products[0].stockQuantity, 5);
  assert.equal(order.inventoryReserved, true);
});

test('only a pending COD order can be collected, and collection is idempotent', () => {
  const order = createOrder();
  const at = '2026-06-02T10:00:00.000Z';
  assert.equal(markCodPaymentCollected(order, at, 'test-admin'), null);
  assert.equal(order.paymentStatus, 'PAID');
  assert.equal(order.paymentCollectedAt, at);
  assert.equal(order.paymentCollectedBy, 'test-admin');
  assert.equal(markCodPaymentCollected(order, at, 'test-admin'), null);

  const onlineOrder = createOrder({ paymentMethod: 'Cashfree' });
  assert.match(markCodPaymentCollected(onlineOrder, at, 'test-admin') || '', /only cash on delivery/i);
  assert.equal(onlineOrder.paymentStatus, 'PENDING');
});
