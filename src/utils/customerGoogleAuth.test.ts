import assert from 'node:assert/strict';
import { once } from 'node:events';
import test, { after, before } from 'node:test';

const authUrl = 'https://auth-test.supabase.co';
const serviceRoleKey = 'test-service-role-secret';
const originalFetch = globalThis.fetch;
let googleEnabled = true;
let app: (typeof import('../../server.js'))['default'];
let server: ReturnType<typeof import('node:http').createServer> | null = null;
let baseUrl = '';

process.env.VERCEL = '1';
process.env.PERSISTENCE_PROVIDER = 'supabase';
process.env.SUPABASE_URL = authUrl;
process.env.SUPABASE_ANON_KEY = 'test-anon-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = serviceRoleKey;
process.env.SUPABASE_ADMIN_EMAILS = 'admin@example.com';

before(async () => {
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    if (url.origin !== authUrl) return originalFetch(input, init);

    if (url.pathname === '/rest/v1/store_state') {
      return Response.json([{ revision: 1, state_data: { products: [], categories: [] } }]);
    }
    if (url.pathname === '/auth/v1/settings') {
      return Response.json({ external: { google: googleEnabled } });
    }
    if (url.pathname === '/auth/v1/user') {
      const token = new Headers(init?.headers).get('Authorization');
      if (token !== 'Bearer valid-access-token') {
        return new Response(null, { status: 401 });
      }
      return Response.json({
        id: 'google-user-id',
        email: 'google.customer@example.com',
        email_confirmed_at: '2026-01-01T00:00:00.000Z',
      });
    }
    return new Response(null, { status: 404 });
  };

  const imported = await import('../../server.js');
  app = imported.default;
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  globalThis.fetch = originalFetch;
  if (!server) return;
  server.close();
  await once(server, 'close');
});

test('exposes only the public Supabase config and current Google provider state', async () => {
  const response = await originalFetch(`${baseUrl}/api/customer/auth/google/config`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const publicConfig = await response.json() as Record<string, unknown>;
  assert.deepEqual(publicConfig, {
    supabaseUrl: authUrl,
    anonKey: 'test-anon-key',
    googleEnabled: true,
  });
  assert.equal(JSON.stringify(publicConfig).includes(serviceRoleKey), false);

  googleEnabled = false;
  const disabledResponse = await originalFetch(`${baseUrl}/api/customer/auth/google/config`);
  assert.equal((await disabledResponse.json()).googleEnabled, false);
});

test('establishes the existing customer session only from a verified Supabase token', async () => {
  const requestOrigin = baseUrl.replace(/^http:/, 'https:');
  const validResponse = await originalFetch(`${baseUrl}/api/customer/auth/google/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: requestOrigin },
    body: JSON.stringify({
      accessToken: 'valid-access-token',
      refreshToken: 'verified-refresh-token',
      expiresIn: 3600,
    }),
  });
  assert.equal(validResponse.status, 200);
  assert.deepEqual(await validResponse.json(), {
    user: { id: 'google-user-id', email: 'google.customer@example.com' },
  });
  const cookies = validResponse.headers.get('set-cookie') || '';
  assert.match(cookies, /customer_access_token=valid-access-token/);
  assert.match(cookies, /customer_refresh_token=verified-refresh-token/);
  assert.match(cookies, /HttpOnly/i);

  const invalidResponse = await originalFetch(`${baseUrl}/api/customer/auth/google/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: requestOrigin },
    body: JSON.stringify({
      accessToken: 'invalid-access-token',
      refreshToken: 'untrusted-refresh-token',
    }),
  });
  assert.equal(invalidResponse.status, 401);
  assert.equal(invalidResponse.headers.has('set-cookie'), false);

  const malformedResponse = await originalFetch(`${baseUrl}/api/customer/auth/google/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: requestOrigin },
    body: JSON.stringify({ accessToken: 'valid-access-token', refreshToken: 'token', expiresIn: 0 }),
  });
  assert.equal(malformedResponse.status, 400);

  const crossOriginResponse = await originalFetch(`${baseUrl}/api/customer/auth/google/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://attacker.example' },
    body: JSON.stringify({
      accessToken: 'valid-access-token',
      refreshToken: 'untrusted-refresh-token',
    }),
  });
  assert.equal(crossOriginResponse.status, 403);
});
