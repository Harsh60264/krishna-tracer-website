import assert from 'node:assert/strict';
import { once } from 'node:events';
import test, { after, before } from 'node:test';
import { MAX_MEDIA_FILE_BYTES } from './mediaValidation';

const supabaseUrl = 'https://media-store-test.supabase.co';
const originalFetch = globalThis.fetch;
const pngBytes = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x00,
]);
let app: (typeof import('../../server.js'))['default'];
let server: ReturnType<typeof import('node:http').createServer> | null = null;
let baseUrl = '';
let cookieHeader = '';
let revision = 1;
let storeState: Record<string, unknown> = {
  settings: {
    heroImage: '/assets/images/hero_photography.jpg',
    address: 'Isolated media integration fixture',
    siteMedia: {
      storeBanner: {
        url: '/assets/images/collections_hero_clean.jpg',
        alt: 'Existing store banner',
        objectPosition: '50% 50%',
      },
    },
  },
  categories: [],
  products: [],
  orders: [],
};
const storage = new Map<string, { mimetype: string; size: number; bytes: Uint8Array; created_at: string }>();
let failStorageUpload = false;

process.env.VERCEL = '1';
process.env.PERSISTENCE_PROVIDER = 'supabase';
process.env.SUPABASE_URL = supabaseUrl;
process.env.SUPABASE_ANON_KEY = 'test-anon-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
process.env.SUPABASE_ADMIN_EMAILS = 'media-test@example.com';
process.env.ADMIN_USERNAME = 'media-test-admin';
process.env.ADMIN_PASSWORD = 'temporary-test-password';
process.env.JWT_SECRET = 'temporary-test-jwt-secret-with-enough-length';

before(async () => {
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    if (url.origin !== supabaseUrl) return originalFetch(input, init);

    if (url.pathname === '/rest/v1/store_state') {
      return Response.json([{ revision, state_data: storeState }]);
    }
    if (url.pathname === '/rest/v1/rpc/save_store_state') {
      const request = JSON.parse(String(init?.body || '{}')) as {
        p_expected_revision?: number;
        p_next_state?: Record<string, unknown>;
      };
      if (request.p_expected_revision !== revision || !request.p_next_state) {
        return new Response('revision conflict', { status: 409 });
      }
      storeState = request.p_next_state;
      revision += 1;
      return Response.json(revision);
    }
    if (url.pathname.startsWith('/storage/v1/object/upload/sign/product-media/')) {
      if (init?.method === 'POST') {
        return Response.json({
          url: `${url.pathname.replace('/storage/v1', '')}?token=media-test-token`,
        });
      }
      if (failStorageUpload) return new Response(null, { status: 500 });
      const filename = decodeURIComponent(url.pathname.split('/').pop() || '');
      const body = init?.body;
      const bytes = body instanceof Uint8Array
        ? body
        : body instanceof ArrayBuffer
          ? new Uint8Array(body)
          : new Uint8Array();
      storage.set(filename, {
        mimetype: new Headers(init?.headers).get('Content-Type') || 'application/octet-stream',
        size: bytes.byteLength,
        bytes,
        created_at: new Date().toISOString(),
      });
      return new Response(null, { status: 200 });
    }
    if (url.pathname.startsWith('/storage/v1/object/product-media/')) {
      if (failStorageUpload) return new Response(null, { status: 500 });
      const filename = decodeURIComponent(url.pathname.split('/').pop() || '');
      if (init?.method === 'DELETE') {
        storage.delete(filename);
        return new Response(null, { status: 200 });
      }
      if (init?.method !== 'POST') {
        const file = storage.get(filename);
        if (!file) return new Response(null, { status: 404 });
        const responseBytes = new Uint8Array(file.bytes.byteLength);
        responseBytes.set(file.bytes);
        return new Response(responseBytes, { headers: { 'Content-Type': file.mimetype } });
      }
      const body = init?.body;
      const bytes = body instanceof Uint8Array
        ? body
        : body instanceof ArrayBuffer
          ? new Uint8Array(body)
          : new Uint8Array();
      storage.set(filename, {
        mimetype: new Headers(init?.headers).get('Content-Type') || 'application/octet-stream',
        size: bytes.byteLength,
        bytes,
        created_at: new Date().toISOString(),
      });
      return new Response(null, { status: 200 });
    }
    if (url.pathname === '/storage/v1/object/list/product-media') {
      return Response.json([...storage.entries()].map(([name, item]) => ({
        name,
        created_at: item.created_at,
        metadata: { mimetype: item.mimetype, size: item.size },
      })));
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

  const login = await originalFetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: process.env.ADMIN_USERNAME, password: process.env.ADMIN_PASSWORD }),
  });
  assert.equal(login.status, 200);
  const cookies = login.headers.getSetCookie?.() ?? [login.headers.get('set-cookie') || ''];
  cookieHeader = cookies.map((cookie) => cookie.split(';', 1)[0]).join('; ');
  assert.match(cookieHeader, /environment_admin_token=/);
});

after(async () => {
  globalThis.fetch = originalFetch;
  if (!server) return;
  server.close();
  await once(server, 'close');
});

function mediaRequest(path: string, init: RequestInit = {}, authenticated = true) {
  return originalFetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      ...(init.headers || {}),
      ...(authenticated ? { Cookie: cookieHeader } : {}),
    },
  });
}

function pngUpload() {
  const form = new FormData();
  form.append('image', new Blob([pngBytes], { type: 'image/png' }), 'picture.png');
  return form;
}

async function uploadPngWithSignedUrl() {
  const signResponse = await mediaRequest('/api/admin/media/upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: 'picture.png', mimeType: 'image/png', size: pngBytes.byteLength }),
  });
  assert.equal(signResponse.status, 200);
  const uploadDetails = await signResponse.json() as { uploadUrl: string; filename: string };

  const storageResponse = await globalThis.fetch(uploadDetails.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'image/png' },
    body: pngBytes,
  });
  assert.equal(storageResponse.status, 200);

  const completeResponse = await mediaRequest('/api/admin/media/upload-complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: uploadDetails.filename,
      mimeType: 'image/png',
      size: pngBytes.byteLength,
    }),
  });
  assert.equal(completeResponse.status, 200);
  return completeResponse.json() as Promise<{ url: string; filename: string; size: number }>;
}

test('media library and uploads require admin authorization', async () => {
  assert.equal((await mediaRequest('/api/admin/media/assets', {}, false)).status, 401);
  assert.equal((await mediaRequest('/api/admin/upload', { method: 'POST', body: pngUpload() }, false)).status, 401);
  assert.equal((await mediaRequest('/api/admin/media/upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: 'picture.png', mimeType: 'image/png', size: pngBytes.byteLength }),
  }, false)).status, 401);
  assert.equal((await mediaRequest('/api/admin/media/slots/homeHero', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: '/assets/images/hero_photography.jpg', alt: 'Hero', objectPosition: '50% 50%' }),
  }, false)).status, 401);
  assert.equal(storage.size, 0);
});

test('accepts the exact 25 MiB upload limit and rejects larger files', async () => {
  const maximum = await mediaRequest('/api/admin/media/upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: 'maximum.png', mimeType: 'image/png', size: MAX_MEDIA_FILE_BYTES }),
  });
  assert.equal(maximum.status, 200);

  const tooLarge = await mediaRequest('/api/admin/media/upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: 'too-large.png', mimeType: 'image/png', size: MAX_MEDIA_FILE_BYTES + 1 }),
  });
  assert.equal(tooLarge.status, 400);
  assert.match((await tooLarge.json()).error, /25 MiB/);
});

test('signed upload finalization validates stored bytes and size', async () => {
  const signResponse = await mediaRequest('/api/admin/media/upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: 'picture.png', mimeType: 'image/png', size: pngBytes.byteLength }),
  });
  assert.equal(signResponse.status, 200);
  const uploadDetails = await signResponse.json() as { uploadUrl: string; filename: string };

  const invalidUpload = await globalThis.fetch(uploadDetails.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'image/png' },
    body: Uint8Array.from([1, 2, 3, 4]),
  });
  assert.equal(invalidUpload.status, 200);

  const finalizeResponse = await mediaRequest('/api/admin/media/upload-complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: uploadDetails.filename, mimeType: 'image/png', size: 4 }),
  });
  assert.equal(finalizeResponse.status, 400);
  assert.match((await finalizeResponse.json()).error, /contents do not match/);
  assert.equal(storage.has(uploadDetails.filename), false);
});

test('rejects file contents that do not match the advertised image type', async () => {
  const form = new FormData();
  form.append('image', new Blob([Uint8Array.from([1, 2, 3, 4])], { type: 'image/png' }), 'bad.png');
  const response = await mediaRequest('/api/admin/upload', { method: 'POST', body: form });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /contents do not match/);
  assert.equal(storage.size, 0);
});

test('reports storage failures and allows default restoration or optional-media clearing', async () => {
  failStorageUpload = true;
  const failedUpload = await mediaRequest('/api/admin/upload', { method: 'POST', body: pngUpload() });
  assert.equal(failedUpload.status, 502);
  assert.match((await failedUpload.json()).error, /storage is temporarily unavailable/);
  failStorageUpload = false;

  const reset = await mediaRequest('/api/admin/media/slots/hangingOrnament', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: '/assets/images/hanging-lantern.svg', alt: '', objectPosition: '50% 50%' }),
  });
  assert.equal(reset.status, 200);

  const clearOptional = await mediaRequest('/api/admin/media/slots/homeVisitShop', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: '', alt: '', objectPosition: '50% 50%' }),
  });
  assert.equal(clearOptional.status, 200);
  const publicResponse = await mediaRequest('/api/public/data', {}, false);
  const publicData = await publicResponse.json() as {
    settings: { address: string; siteMedia?: Record<string, { url: string }> };
  };
  assert.equal(publicData.settings.siteMedia?.hangingOrnament.url, '/assets/images/hanging-lantern.svg');
  assert.equal(publicData.settings.siteMedia?.homeVisitShop.url, '');
  assert.equal(publicData.settings.siteMedia?.storeBanner.url, '/assets/images/collections_hero_clean.jpg');
  assert.equal(publicData.settings.address, 'Isolated media integration fixture');
});

test('saves uploaded media through persistent storage and prevents deleting referenced files', async () => {
  const uploaded = await uploadPngWithSignedUrl();
  assert.match(uploaded.url, /\/storage\/v1\/object\/public\/product-media\/img-/);

  const saveResponse = await mediaRequest('/api/admin/media/slots/hangingOrnament', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: uploaded.url, alt: '', objectPosition: '50% 50%' }),
  });
  assert.equal(saveResponse.status, 200);

  const publicResponse = await mediaRequest('/api/public/data', {}, false);
  const publicData = await publicResponse.json() as { settings: { siteMedia?: Record<string, { url: string }> } };
  assert.equal(publicData.settings.siteMedia?.hangingOrnament.url, uploaded.url);

  const libraryResponse = await mediaRequest('/api/admin/media/assets');
  const library = await libraryResponse.json() as { assets: Array<{ url: string; usageCount: number }> };
  assert.equal(library.assets.find((asset) => asset.url === uploaded.url)?.usageCount, 1);

  const deleteResponse = await mediaRequest(`/api/admin/media/assets/${encodeURIComponent(uploaded.filename)}`, { method: 'DELETE' });
  assert.equal(deleteResponse.status, 409);

  const unauthorizedDelete = await mediaRequest(`/api/admin/media/assets/${encodeURIComponent(uploaded.filename)}`, { method: 'DELETE' }, false);
  assert.equal(unauthorizedDelete.status, 401);

  const replacement = await uploadPngWithSignedUrl();
  const replaceSlot = await mediaRequest('/api/admin/media/slots/hangingOrnament', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: replacement.url, alt: 'Replacement ornament', objectPosition: '35% 60%' }),
  });
  assert.equal(replaceSlot.status, 200);

  const refreshedPublicData = await (await mediaRequest('/api/public/data', {}, false)).json() as {
    settings: { siteMedia?: Record<string, { url: string; alt: string; objectPosition: string }> };
  };
  assert.equal(refreshedPublicData.settings.siteMedia?.hangingOrnament.url, replacement.url);
  assert.equal(refreshedPublicData.settings.siteMedia?.hangingOrnament.alt, 'Replacement ornament');
  assert.equal(refreshedPublicData.settings.siteMedia?.hangingOrnament.objectPosition, '35% 60%');

  const oldAssetDelete = await mediaRequest(`/api/admin/media/assets/${encodeURIComponent(uploaded.filename)}`, { method: 'DELETE' });
  assert.equal(oldAssetDelete.status, 200);
  const replacementDelete = await mediaRequest(`/api/admin/media/assets/${encodeURIComponent(replacement.filename)}`, { method: 'DELETE' });
  assert.equal(replacementDelete.status, 409);

  const unused = await uploadPngWithSignedUrl();
  const deleteUnused = await mediaRequest(`/api/admin/media/assets/${encodeURIComponent(unused.filename)}`, { method: 'DELETE' });
  assert.equal(deleteUnused.status, 200);
});
