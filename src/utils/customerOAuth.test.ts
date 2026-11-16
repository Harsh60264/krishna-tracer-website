import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getCustomerAuthReturnTarget,
  getValidatedCustomerAuthReturnUrl,
  parseCustomerGoogleOAuthCallback,
} from './customerOAuth';

const origin = 'https://krishna-tracer.vercel.app';

test('preserves validated checkout, order, and tracking return destinations', () => {
  assert.equal(getValidatedCustomerAuthReturnUrl('/checkout', origin), '/checkout');
  assert.equal(
    getValidatedCustomerAuthReturnUrl('/checkout?direct=1&productId=thali&quantity=2', origin),
    '/checkout?direct=1&productId=thali&quantity=2',
  );
  assert.equal(getValidatedCustomerAuthReturnUrl('/my-orders', origin), '/my-orders');
  assert.equal(getValidatedCustomerAuthReturnUrl('/track-order/KT-123', origin), '/track-order/KT-123');
  assert.equal(
    getValidatedCustomerAuthReturnUrl('/order-confirmation/KT%2D123', origin),
    '/order-confirmation/KT-123',
  );
});

test('rejects external or unsupported return URLs and defaults account sign-in to My Orders', () => {
  for (const value of [
    'https://attacker.example/my-orders',
    '//attacker.example/my-orders',
    '/account',
    '/admin',
    '/my-orders?redirect=https://attacker.example',
    '/track-order/%2F%2Fattacker.example',
    '/checkout?productId=thali&quantity=0&direct=1',
  ]) {
    assert.equal(getValidatedCustomerAuthReturnUrl(value, origin), null, value);
  }
  assert.equal(getCustomerAuthReturnTarget('', '/account', origin), '/my-orders');
  assert.equal(
    getCustomerAuthReturnTarget('?returnTo=%2Fcheckout%3Fdirect%3D1%26productId%3Dthali%26quantity%3D2', '/account', origin),
    '/checkout?direct=1&productId=thali&quantity=2',
  );
  assert.equal(
    getCustomerAuthReturnTarget('?returnTo=https%3A%2F%2Fattacker.example', '/account', origin),
    '/my-orders',
  );
  assert.equal(getCustomerAuthReturnTarget('', '/track-order/KT-123', origin), '/track-order/KT-123');
});

test('handles Google success, cancellation, provider errors, and malformed callbacks', () => {
  assert.deepEqual(
    parseCustomerGoogleOAuthCallback('?oauth=google&code=one-time-code', ''),
    { kind: 'code', code: 'one-time-code' },
  );
  const cancelled = parseCustomerGoogleOAuthCallback('?oauth=google&error=access_denied', '');
  assert.equal(cancelled.kind, 'error');
  if (cancelled.kind === 'error') assert.match(cancelled.message, /cancelled/i);

  const providerError = parseCustomerGoogleOAuthCallback(
    '?oauth=google',
    '#error=server_error&error_description=try+again',
  );
  assert.equal(providerError.kind, 'error');
  if (providerError.kind === 'error') assert.match(providerError.message, /could not be completed/i);
  assert.equal(parseCustomerGoogleOAuthCallback('?code=unrelated', '').kind, 'none');
  assert.equal(parseCustomerGoogleOAuthCallback('?oauth=google', '').kind, 'error');
});
