create table if not exists public.store_state (
  id text primary key check (id = 'primary'),
  revision bigint not null default 0,
  state_data jsonb not null
);

insert into public.store_state (id, revision, state_data)
values (
  'primary',
  0,
  '{"settings": {}, "categories": [], "products": [], "orders": [], "processedWebhookEvents": [], "paymentAttempts": [], "paymentEvents": []}'::jsonb
)
on conflict (id) do nothing;

alter table public.store_state enable row level security;
revoke all on public.store_state from anon, authenticated;
grant select, insert, update, delete on public.store_state to service_role;

create table if not exists public.products (
  id text primary key,
  category_id text not null,
  name text not null,
  slug text not null,
  regular_price numeric(12, 2),
  sale_price numeric(12, 2),
  stock_quantity numeric(12, 3),
  selling_unit text not null,
  minimum_quantity numeric(12, 3) not null,
  quantity_step numeric(12, 3) not null,
  online_purchase_enabled boolean not null default false,
  record jsonb not null,
  check (regular_price is null or regular_price > 0),
  check (sale_price is null or (regular_price is not null and sale_price > 0 and sale_price < regular_price)),
  check (stock_quantity is null or stock_quantity >= 0),
  check (minimum_quantity > 0 and quantity_step > 0)
);

create table if not exists public.product_variants (
  product_id text not null references public.products(id) on delete cascade,
  id text not null,
  label text not null,
  regular_price numeric(12, 2),
  sale_price numeric(12, 2),
  stock_quantity numeric(12, 3),
  image text,
  record jsonb not null,
  primary key (product_id, id),
  check (regular_price is null or regular_price > 0),
  check (sale_price is null or (regular_price is not null and sale_price > 0 and sale_price < regular_price)),
  check (stock_quantity is null or stock_quantity >= 0)
);

create table if not exists public.categories (
  id text primary key,
  name text not null,
  slug text not null,
  record jsonb not null
);

create table if not exists public.website_settings (
  id text primary key default 'primary' check (id = 'primary'),
  record jsonb not null
);

create table if not exists public.orders (
  reference text primary key,
  created_at timestamptz not null,
  payment_status text not null,
  fulfilment_status text not null,
  total numeric(12, 2) not null check (total >= 0),
  record jsonb not null
);

create table if not exists public.order_items (
  order_reference text not null references public.orders(reference) on delete cascade,
  item_index integer not null,
  product_id text not null,
  variant_id text,
  quantity numeric(12, 3) not null check (quantity > 0),
  unit_price numeric(12, 2) not null check (unit_price > 0),
  record jsonb not null,
  primary key (order_reference, item_index)
);

create table if not exists public.inventory_reservations (
  order_reference text not null references public.orders(reference) on delete cascade,
  product_id text not null,
  variant_id text not null default '',
  quantity numeric(12, 3) not null check (quantity > 0),
  expires_at timestamptz not null,
  primary key (order_reference, product_id, variant_id)
);

create table if not exists public.payment_attempts (
  id text primary key,
  order_reference text not null references public.orders(reference) on delete cascade,
  provider_order_id text not null,
  status text not null,
  created_at timestamptz not null,
  record jsonb not null
);

create table if not exists public.payment_events (
  id text primary key,
  order_reference text not null default '',
  event_type text not null,
  provider_payment_id text,
  created_at timestamptz not null,
  record jsonb not null
);

alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.categories enable row level security;
alter table public.website_settings enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.inventory_reservations enable row level security;
alter table public.payment_attempts enable row level security;
alter table public.payment_events enable row level security;

revoke all on public.products, public.product_variants, public.categories, public.website_settings,
  public.orders, public.order_items, public.inventory_reservations, public.payment_attempts,
  public.payment_events from anon, authenticated;
grant all on public.products, public.product_variants, public.categories, public.website_settings,
  public.orders, public.order_items, public.inventory_reservations, public.payment_attempts,
  public.payment_events to service_role;

create or replace function public.save_store_state(
  p_expected_revision bigint,
  p_next_state jsonb
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_revision bigint;
  order_record jsonb;
  item_record jsonb;
  item_index integer;
begin
  update public.store_state
  set state_data = p_next_state,
      revision = revision + 1
  where id = 'primary'
    and revision = p_expected_revision
  returning revision into next_revision;

  if next_revision is null then
    raise exception 'Store state revision conflict'
      using errcode = '40001';
  end if;

  delete from public.product_variants where true;
  delete from public.products where true;
  delete from public.categories where true;
  delete from public.website_settings where true;
  delete from public.order_items where true;
  delete from public.inventory_reservations where true;
  delete from public.payment_attempts where true;
  delete from public.payment_events where true;
  delete from public.orders where true;

  insert into public.categories (id, name, slug, record)
  select item->>'id', item->>'name', item->>'slug', item
  from jsonb_array_elements(coalesce(p_next_state->'categories', '[]'::jsonb)) as category(item);

  insert into public.products (
    id, category_id, name, slug, regular_price, sale_price, stock_quantity,
    selling_unit, minimum_quantity, quantity_step, online_purchase_enabled, record
  )
  select
    item->>'id',
    item->>'categoryId',
    item->>'name',
    item->>'slug',
    nullif(item->>'price', '')::numeric,
    nullif(item->>'salePrice', '')::numeric,
    nullif(item->>'stockQuantity', '')::numeric,
    coalesce(nullif(item->>'sellingUnit', ''), 'piece'),
    coalesce(nullif(item->>'minimumQuantity', '')::numeric, 1),
    coalesce(nullif(item->>'quantityStep', '')::numeric, 1),
    coalesce((item->>'onlinePurchaseEnabled')::boolean, false),
    item
  from jsonb_array_elements(coalesce(p_next_state->'products', '[]'::jsonb)) as product(item);

  insert into public.product_variants (
    product_id, id, label, regular_price, sale_price, stock_quantity, image, record
  )
  select
    product.item->>'id',
    variant.item->>'id',
    variant.item->>'label',
    nullif(variant.item->>'price', '')::numeric,
    nullif(variant.item->>'salePrice', '')::numeric,
    nullif(variant.item->>'stockQuantity', '')::numeric,
    variant.item->>'image',
    variant.item
  from jsonb_array_elements(coalesce(p_next_state->'products', '[]'::jsonb)) as product(item)
  cross join lateral jsonb_array_elements(coalesce(product.item->'variants', '[]'::jsonb)) as variant(item);

  insert into public.website_settings (id, record)
  values ('primary', coalesce(p_next_state->'settings', '{}'::jsonb));

  for order_record in
    select item
    from jsonb_array_elements(coalesce(p_next_state->'orders', '[]'::jsonb)) as order_rows(item)
  loop
    insert into public.orders (reference, created_at, payment_status, fulfilment_status, total, record)
    values (
      order_record->>'reference',
      (order_record->>'createdAt')::timestamptz,
      order_record->>'paymentStatus',
      order_record->>'fulfilmentStatus',
      (order_record->>'total')::numeric,
      order_record
    );

    item_index := 0;
    for item_record in
      select item
      from jsonb_array_elements(coalesce(
        order_record->'items',
        jsonb_build_array(jsonb_build_object(
          'productId', order_record->>'productId',
          'variantId', order_record->>'variantId',
          'quantity', order_record#>>'{item,quantity}',
          'unitPrice', order_record#>>'{item,unitPrice}'
        ))
      )) as order_items(item)
    loop
      insert into public.order_items (
        order_reference, item_index, product_id, variant_id, quantity, unit_price, record
      )
      values (
        order_record->>'reference',
        item_index,
        item_record->>'productId',
        item_record->>'variantId',
        (item_record->>'quantity')::numeric,
        (item_record->>'unitPrice')::numeric,
        item_record
      );

      if coalesce((order_record->>'inventoryReserved')::boolean, false)
        and (order_record->>'orderExpiryTime')::timestamptz > now() then
        insert into public.inventory_reservations (
          order_reference, product_id, variant_id, quantity, expires_at
        )
        values (
          order_record->>'reference',
          item_record->>'productId',
          coalesce(item_record->>'variantId', ''),
          (item_record->>'quantity')::numeric,
          (order_record->>'orderExpiryTime')::timestamptz
        );
      end if;
      item_index := item_index + 1;
    end loop;
  end loop;

  insert into public.payment_attempts (id, order_reference, provider_order_id, status, created_at, record)
  select
    item->>'id',
    item->>'orderReference',
    item->>'providerOrderId',
    item->>'status',
    (item->>'createdAt')::timestamptz,
    item
  from jsonb_array_elements(coalesce(p_next_state->'paymentAttempts', '[]'::jsonb)) as attempts(item)
  where exists (
    select 1 from public.orders where reference = attempts.item->>'orderReference'
  );

  insert into public.payment_events (id, order_reference, event_type, provider_payment_id, created_at, record)
  select
    item->>'id',
    coalesce(item->>'orderReference', ''),
    item->>'eventType',
    item->>'providerPaymentId',
    (item->>'createdAt')::timestamptz,
    item
  from jsonb_array_elements(coalesce(p_next_state->'paymentEvents', '[]'::jsonb)) as events(item);

  return next_revision;
end;
$$;

revoke all on function public.save_store_state(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.save_store_state(bigint, jsonb) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-media',
  'product-media',
  true,
  26214400,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can read product media" on storage.objects;
create policy "Public can read product media"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'product-media');
