import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import type { StoreOrder } from '../types';
import {
  createCustomerInvoicePdf,
  customerInvoiceFilename,
  customerInvoiceLines,
  customerInvoiceTotalLabel,
  resolveCustomerInvoiceAccess,
} from './customerInvoice';

const customer = { id: 'customer-1', email: 'riya@example.com' };
const foreignCustomer = { id: 'customer-2', email: 'other@example.com' };
const logo = readFileSync(new URL('../../public/assets/images/logo_emblem.png', import.meta.url));

function createOrder(overrides: Partial<StoreOrder> = {}): StoreOrder {
  const item: NonNullable<StoreOrder['items']>[number] = {
    productId: 'wedding-thali',
    name: 'Wedding Thali',
    quantity: 1,
    unit: 'piece',
    unitPrice: 599,
    regularUnitPrice: 699,
    discountAmount: 100,
    image: '/assets/images/wedding-thali.jpg',
  };
  return {
    reference: 'KT-1234',
    invoiceNumber: 'INV-1234',
    createdAt: '2026-11-16T04:30:00.000Z',
    updatedAt: '2026-11-16T04:30:00.000Z',
    source: 'Website',
    customerUserId: customer.id,
    statusTokenHash: 'test-token-hash',
    idempotencyKey: 'test-order',
    productId: item.productId,
    item: {
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      unitPrice: item.unitPrice,
      regularUnitPrice: item.regularUnitPrice,
      discountAmount: item.discountAmount,
      image: item.image,
    },
    items: [item],
    address: {
      fullName: 'Riya Sharma',
      mobile: '9911762728',
      email: customer.email,
      address: '11/6A, Central Market',
      pinCode: '110018',
      city: 'New Delhi',
      state: 'Delhi',
    },
    subtotal: 599,
    deliveryCharge: 50,
    taxAmount: 0,
    total: 649,
    paymentMethod: 'Cash on Delivery',
    paymentStatus: 'PENDING',
    fulfilmentStatus: 'New',
    inventoryReserved: true,
    orderExpiryTime: '2026-11-16T05:30:00.000Z',
    statusHistory: [{ status: 'New', at: '2026-11-16T04:30:00.000Z' }],
    ...overrides,
  };
}

function countPdfPages(pdf: Buffer): number {
  return (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
}

function pdfContainsUnicode(pdf: Buffer, codePoint: string): boolean {
  const content = pdf.toString('latin1');
  const streamPattern = /\/Length\s+(\d+)\s*\/Filter\s*\/FlateDecode\s*>>\s*stream\r?\n/g;
  for (const match of content.matchAll(streamPattern)) {
    const length = Number(match[1]);
    const start = match.index! + match[0].length;
    const decoded = inflateSync(pdf.subarray(start, start + length)).toString('latin1');
    if (decoded.includes(codePoint)) return true;
  }
  return false;
}

test('requires a customer identity and limits invoice access to the order owner', () => {
  const order = createOrder();
  assert.equal(resolveCustomerInvoiceAccess([order], order.reference, null).status, 401);
  assert.equal(resolveCustomerInvoiceAccess([order], order.reference, foreignCustomer).status, 404);
  const result = resolveCustomerInvoiceAccess([order], order.reference, customer);
  assert.equal(result.status, 200);
  if (result.status === 200) assert.equal(result.order, order);
});

test('uses saved prices, discounts, totals, and invoice number', () => {
  const order = createOrder();
  const line = customerInvoiceLines(order)[0];
  assert.deepEqual(line, {
    name: 'Wedding Thali',
    quantity: 1,
    unit: 'piece',
    unitPrice: 699,
    discount: 100,
    amount: 599,
  });
  assert.equal(customerInvoiceFilename(order.reference), 'Krishna-Tracer-KT-1234.pdf');
  assert.equal(order.invoiceNumber, 'INV-1234');
  assert.equal(customerInvoiceTotalLabel(order), 'Total due');
  assert.equal(customerInvoiceTotalLabel(createOrder({ paymentStatus: 'PAID' })), 'Amount paid');
});

test('renders a pending COD invoice with the rupee glyph embedded', async () => {
  const pdf = await createCustomerInvoicePdf(createOrder(), logo);
  const content = pdf.toString('latin1');
  assert.equal(content.slice(0, 5), '%PDF-');
  assert.match(content, /\/BaseFont .*NotoSerif/);
  assert.equal(pdfContainsUnicode(pdf, '20b9'), true);
  assert.equal(countPdfPages(pdf), 1);
  assert.ok(pdf.length > 2000);
});

test('paginates long item lists without changing saved line amounts', async () => {
  const firstItem = createOrder().items![0];
  const items = Array.from({ length: 45 }, (_, index) => ({
    ...firstItem,
    productId: `item-${index}`,
    name: `Handcrafted wedding detail ${index + 1}`,
    quantity: index + 1,
    unitPrice: 100 + index,
    regularUnitPrice: 100 + index,
    discountAmount: 0,
  }));
  const order = createOrder({
    items,
    subtotal: items.reduce((total, item) => total + item.unitPrice * item.quantity, 0),
    total: items.reduce((total, item) => total + item.unitPrice * item.quantity, 0) + 50,
  });
  const pdf = await createCustomerInvoicePdf(order, logo);
  assert.ok(countPdfPages(pdf) > 1);
  assert.equal(customerInvoiceLines(order).at(-1)?.amount, 144 * 45);
});
