import assert from 'node:assert/strict';
import test from 'node:test';
import { getCheckoutReturnFromSearch, getValidatedCheckoutReturnUrl } from './checkoutReturn';

const origin = 'https://krishna-tracer.vercel.app';

test('allows cart and valid direct-buy checkout return URLs', () => {
  assert.equal(getValidatedCheckoutReturnUrl('/checkout', origin), '/checkout');
  assert.equal(
    getValidatedCheckoutReturnUrl('/checkout?productId=thali&quantity=2&direct=1&variantId=red', origin),
    '/checkout?productId=thali&quantity=2&direct=1&variantId=red',
  );
  assert.equal(getValidatedCheckoutReturnUrl('/checkout?retry=1', origin), '/checkout?retry=1');
});

test('rejects external, non-checkout, ambiguous, and invalid direct-buy returns', () => {
  for (const value of [
    'https://attacker.example/checkout',
    '//attacker.example/checkout',
    '/my-orders',
    '/checkout?direct=1&productId=thali&quantity=0',
    '/checkout?direct=1&productId=thali&quantity=1&unexpected=value',
    '/checkout?direct=1&productId=thali&quantity=1&quantity=2',
    '/checkout?retry=1&productId=thali',
  ]) {
    assert.equal(getValidatedCheckoutReturnUrl(value, origin), null, value);
  }
});

test('reads only a validated returnTo query parameter', () => {
  assert.equal(
    getCheckoutReturnFromSearch('?returnTo=%2Fcheckout%3Fdirect%3D1%26productId%3Dthali%26quantity%3D3', origin),
    '/checkout?direct=1&productId=thali&quantity=3',
  );
  assert.equal(getCheckoutReturnFromSearch('?returnTo=https%3A%2F%2Fattacker.example', origin), null);
});
