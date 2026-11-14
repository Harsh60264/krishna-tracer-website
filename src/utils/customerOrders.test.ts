import assert from 'node:assert/strict';
import test from 'node:test';
import type { Product, StoreOrder } from '../types';
import {
  applyFulfilmentUpdate,
  attachOrdersToCustomer,
  createWhatsAppOrder,
  customerOrderForIdentity,
  type WhatsAppOrderRequest,
} from './customerOrders';

const products: Product[] = [{
  id: 'wedding-thali',
  name: 'Wedding Thali',
  slug: 'wedding-thali',
  categoryId: 'wedding',
  description: '',
  price: 699,
  salePrice: 599,
  isVisible: true,
  isHighlighted: false,
  image: '/assets/wedding-thali.jpg',
  sellingUnit: 'piece',
  taxRatePercent: 5,
}];

const request: WhatsAppOrderRequest = {
  confirmed: true,
  customer: {
    fullName: 'Test Customer',
    mobile: '9911762728',
    email: 'Customer@Example.com',
    address: '12 Test Market',
    pinCode: '110018',
    city: 'New Delhi',
    state: 'Delhi',
  },
  items: [{ productId: 'wedding-thali', quantity: 2 }],
  deliveryCharge: 50,
  paymentStatus: 'PENDING',
};

function createOrder(overrides: Partial<WhatsAppOrderRequest> = {}): StoreOrder {
  return createWhatsAppOrder(
    { ...request, ...overrides },
    products,
    {
      reference: 'KT-TEST01',
      at: '2026-06-01T10:00:00.000Z',
      statusTokenHash: 'token-hash',
      idempotencyKey: 'whatsapp:test',
    },
  );
}

test('creates a confirmed WhatsApp order using catalog prices, tax and delivery charge', () => {
  const order = createOrder();
  assert.equal(order.source, 'WhatsApp');
  assert.equal(order.address.email, 'customer@example.com');
  assert.equal(order.item.unitPrice, 599);
  assert.equal(order.subtotal, 1198);
  assert.equal(order.deliveryCharge, 50);
  assert.equal(order.taxAmount, 59.9);
  assert.equal(order.total, 1307.9);
  assert.equal(order.paymentStatus, 'PENDING');
  assert.equal(order.fulfilmentStatus, 'New');
});

test('does not save unconfirmed orders or accept invalid delivery PINs', () => {
  assert.throws(() => createOrder({ confirmed: false }), /confirm this WhatsApp order/i);
  assert.throws(() => createOrder({
    customer: { ...request.customer, pinCode: '012345' },
  }), /valid customer contact and delivery details/i);
});

test('links an order only to the verified matching email and keeps other customers out', () => {
  const codOrder = createOrder();
  codOrder.source = 'Website';
  codOrder.paymentMethod = 'Cash on Delivery';
  const orders = [codOrder];
  const firstCustomer = { id: 'auth-user-1', email: 'customer@example.com' };
  const linked = attachOrdersToCustomer(orders, firstCustomer);
  assert.equal(linked.linked, true);
  assert.equal(linked.orders[0].customerUserId, 'auth-user-1');

  const secondCustomer = { id: 'auth-user-2', email: 'other@example.com' };
  const result = customerOrderForIdentity(orders, 'KT-TEST01', secondCustomer);
  assert.equal(result.order, null);
  assert.equal(result.linked, false);
  assert.equal(attachOrdersToCustomer(orders, secondCustomer).orders.length, 0);
});

test('records WhatsApp delivery updates without changing payment and protects pending website orders', () => {
  const whatsappOrder = createOrder();
  const error = applyFulfilmentUpdate(whatsappOrder, {
    status: 'Shipped',
    courier: 'Test Courier',
    trackingNumber: 'TRACK-123',
    note: 'Collected from store',
  }, '2026-06-02T10:00:00.000Z');
  assert.equal(error, null);
  assert.equal(whatsappOrder.fulfilmentStatus, 'Shipped');
  assert.equal(whatsappOrder.paymentStatus, 'PENDING');
  assert.equal(whatsappOrder.courier, 'Test Courier');
  assert.equal(whatsappOrder.trackingNumber, 'TRACK-123');
  assert.equal(whatsappOrder.statusHistory.at(-1)?.note, 'Collected from store');

  const websiteOrder = { ...createOrder(), source: 'Website' as const };
  assert.match(
    applyFulfilmentUpdate(websiteOrder, { status: 'Shipped' }, '2026-06-02T10:00:00.000Z') || '',
    /provider-verified paid website orders/i,
  );
  assert.equal(websiteOrder.fulfilmentStatus, 'New');

  const codOrder = {
    ...websiteOrder,
    paymentMethod: 'Cash on Delivery' as const,
    statusHistory: [{ status: 'New' as const, at: '2026-06-01T10:00:00.000Z' }],
  };
  assert.equal(applyFulfilmentUpdate(codOrder, { status: 'Shipped' }, '2026-06-03T10:00:00.000Z'), null);
  assert.equal(codOrder.fulfilmentStatus, 'Shipped');
  assert.equal(codOrder.paymentStatus, 'PENDING');
});
