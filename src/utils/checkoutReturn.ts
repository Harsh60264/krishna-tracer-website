const checkoutQueryKeys = new Set(['direct', 'productId', 'quantity', 'variantId', 'retry']);

export function getValidatedCheckoutReturnUrl(value: string | null, origin: string): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;

  let url: URL;
  try {
    url = new URL(value, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin || url.pathname !== '/checkout' || url.hash) return null;

  const params = url.searchParams;
  const keys = [...params.keys()];
  if (keys.some((key) => !checkoutQueryKeys.has(key)) || new Set(keys).size !== keys.length) return null;

  if (params.get('retry') === '1') {
    return keys.length === 1 ? '/checkout?retry=1' : null;
  }
  if (params.has('retry')) return null;
  if (params.get('direct') !== '1') return keys.length === 0 ? '/checkout' : null;

  const productId = params.get('productId');
  const quantity = Number(params.get('quantity'));
  const variantId = params.get('variantId');
  if (
    keys.length !== (variantId === null ? 3 : 4) ||
    !productId ||
    productId.length > 200 ||
    !Number.isFinite(quantity) ||
    quantity <= 0 ||
    quantity > 10000 ||
    (variantId !== null && (!variantId || variantId.length > 200))
  ) return null;

  return `${url.pathname}${url.search}`;
}

export function getCheckoutReturnFromSearch(search: string, origin: string): string | null {
  return getValidatedCheckoutReturnUrl(new URLSearchParams(search).get('returnTo'), origin);
}
