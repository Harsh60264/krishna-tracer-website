import { getValidatedCheckoutReturnUrl } from './checkoutReturn';

export type CustomerGoogleOAuthCallback =
  | { kind: 'none' }
  | { kind: 'code'; code: string }
  | { kind: 'error'; message: string };

const googleCancelledMessage = 'Google sign-in was cancelled. You can try again or continue with email.';
const googleFailureMessage = 'Google sign-in could not be completed. Please try again or continue with email.';

export function getValidatedCustomerAuthReturnUrl(value: string | null, origin: string): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;

  let url: URL;
  try {
    url = new URL(value, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin || url.hash) return null;
  if (url.pathname === '/checkout') return getValidatedCheckoutReturnUrl(value, origin);
  if (url.search) return null;
  if (url.pathname === '/my-orders') return url.pathname;

  const match = url.pathname.match(/^\/(track-order|order-confirmation)\/([^/]+)$/);
  if (!match) return null;

  let reference: string;
  try {
    reference = decodeURIComponent(match[2]);
  } catch {
    return null;
  }
  if (!/^[A-Za-z0-9._-]{1,200}$/.test(reference)) return null;
  return `/${match[1]}/${encodeURIComponent(reference)}`;
}

export function getCustomerAuthReturnTarget(search: string, currentPath: string, origin: string): string {
  const params = new URLSearchParams(search);
  const returnToValues = params.getAll('returnTo');
  const requestedReturn = returnToValues.length === 1 ? returnToValues[0] : null;
  return getValidatedCustomerAuthReturnUrl(requestedReturn, origin) ||
    getValidatedCustomerAuthReturnUrl(currentPath, origin) ||
    '/my-orders';
}

export function parseCustomerGoogleOAuthCallback(search: string, hash: string): CustomerGoogleOAuthCallback {
  const query = new URLSearchParams(search);
  if (query.get('oauth') !== 'google') return { kind: 'none' };

  const fragment = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const error = query.get('error') || fragment.get('error');
  const errorCode = query.get('error_code') || fragment.get('error_code');
  const errorDescription = query.get('error_description') || fragment.get('error_description');
  if (error || errorCode || errorDescription) {
    const cancellation = [error, errorCode, errorDescription]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return {
      kind: 'error',
      message: cancellation.includes('cancel') ||
        cancellation.includes('access_denied') ||
        cancellation.includes('user_denied')
        ? googleCancelledMessage
        : googleFailureMessage,
    };
  }

  const code = query.get('code');
  if (!code || code.length > 4096) return { kind: 'error', message: googleFailureMessage };
  return { kind: 'code', code };
}
