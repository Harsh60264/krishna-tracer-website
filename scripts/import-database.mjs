import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..');
dotenv.config({ path: [path.join(rootDir, '.env.local'), path.join(rootDir, '.env')] });

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local before importing.');
}

const databasePath = path.join(rootDir, 'data', 'database.json');
const state = JSON.parse(fs.readFileSync(databasePath, 'utf8'));
if (!Array.isArray(state.products) || !Array.isArray(state.categories)) {
  throw new Error('The local database does not contain a valid product and category catalog.');
}
delete state.admin;
state.orders = Array.isArray(state.orders) ? state.orders : [];
state.processedWebhookEvents = Array.isArray(state.processedWebhookEvents) ? state.processedWebhookEvents : [];
state.paymentAttempts = Array.isArray(state.paymentAttempts) ? state.paymentAttempts : [];
state.paymentEvents = Array.isArray(state.paymentEvents) ? state.paymentEvents : [];

const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
const headers = {
  apikey: SUPABASE_SERVICE_ROLE_KEY,
  Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
  'Content-Type': 'application/json',
};

async function fetchSupabase(url, options = {}) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(30000) });
}

const currentResponse = await fetchSupabase(
  `${baseUrl}/rest/v1/store_state?select=revision,state_data&id=eq.primary`,
  { headers },
);
if (!currentResponse.ok) {
  throw new Error(`Could not read the Supabase store state (${currentResponse.status}). Apply the migration first.`);
}
const [current] = await currentResponse.json();
if (!current || Number(current.revision) !== 0) {
  throw new Error('Import stopped: the Supabase state is missing or has already changed. No records were overwritten.');
}
const currentState = current.state_data || {};
if (
  (currentState.products || []).length ||
  (currentState.categories || []).length ||
  (currentState.orders || []).length
) {
  throw new Error('Import stopped: the Supabase store is not empty. No records were overwritten.');
}

const destinationTables = [
  ['products', 'id'],
  ['product_variants', 'id'],
  ['categories', 'id'],
  ['website_settings', 'id'],
  ['orders', 'reference'],
  ['order_items', 'order_reference'],
  ['inventory_reservations', 'order_reference'],
  ['payment_attempts', 'id'],
  ['payment_events', 'id'],
];

for (const [table, column] of destinationTables) {
  const response = await fetchSupabase(
    `${baseUrl}/rest/v1/${table}?select=${column}&limit=1`,
    { headers },
  );
  if (!response.ok) {
    throw new Error(`Could not verify the destination ${table} table (${response.status}); import stopped without writing.`);
  }
  const rows = await response.json();
  if (!Array.isArray(rows) || rows.length > 0) {
    throw new Error(`Import stopped: the Supabase ${table} table already contains data. No records were overwritten.`);
  }
}

const saveResponse = await fetchSupabase(`${baseUrl}/rest/v1/rpc/save_store_state`, {
  method: 'POST',
  headers,
  body: JSON.stringify({ p_expected_revision: Number(current.revision), p_next_state: state }),
});
if (!saveResponse.ok) {
  throw new Error(`Catalog import failed (${saveResponse.status}): ${await saveResponse.text()}`);
}

console.log(`Imported ${state.products.length} products and ${state.categories.length} categories.`);
console.log('The local admin password hash was not imported; Supabase Auth is used for administrator access.');
