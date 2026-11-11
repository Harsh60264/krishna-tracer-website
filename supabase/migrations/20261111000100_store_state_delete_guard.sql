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
