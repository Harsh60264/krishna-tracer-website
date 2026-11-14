import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSupabaseOtpVerificationRequest,
  isValidCustomerOtp,
  normalizeCustomerOtp,
} from './customerOtp';

test('normalizes pasted OTP text to eight digits and preserves leading zeros', () => {
  const code = normalizeCustomerOtp(' 00-123 456 78 ');
  assert.equal(code, '00123456');
  assert.equal(isValidCustomerOtp(code), true);
});

test('only enables verification for exactly eight digits', () => {
  assert.equal(isValidCustomerOtp('00123456'), true);
  assert.equal(isValidCustomerOtp('123456'), false);
  assert.equal(isValidCustomerOtp('1234567'), false);
  assert.equal(isValidCustomerOtp('123456789'), false);
});

test('sends the complete OTP string to Supabase without converting leading zeros', () => {
  const request = createSupabaseOtpVerificationRequest('customer@example.com', '00123456', 'test-anon-key');
  assert.equal(request.method, 'POST');
  assert.ok(typeof request.body === 'string');
  assert.deepEqual(JSON.parse(request.body), {
    email: 'customer@example.com',
    token: '00123456',
    type: 'email',
  });
});
