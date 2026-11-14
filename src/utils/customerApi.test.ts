import assert from 'node:assert/strict';
import test from 'node:test';
import { apiResponseError, readJsonResponse } from './customerApi';

test('returns null for empty, non-JSON, or malformed API responses', async () => {
  assert.equal(await readJsonResponse(new Response(null, { status: 404 })), null);
  assert.equal(
    await readJsonResponse(new Response('<!doctype html>', {
      status: 404,
      headers: { 'Content-Type': 'text/html' },
    })),
    null,
  );
  assert.equal(
    await readJsonResponse(new Response('{', {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    })),
    null,
  );
});

test('parses JSON and explains an unexpected empty local API response', async () => {
  assert.deepEqual(
    await readJsonResponse<{ message: string }>(new Response('{"message":"ok"}', {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    })),
    { message: 'ok' },
  );

  const response = new Response(null, { status: 404 });
  Object.defineProperty(response, 'url', { value: 'http://localhost:3000/api/customer/auth/otp' });
  assert.match(apiResponseError(null, response, 'Could not send an email code.'), /HTTP 404 with no content type/);
  assert.match(apiResponseError(null, response, 'Could not send an email code.'), /localhost:3000\/api\/customer\/auth\/otp/);
});
