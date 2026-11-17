import { SafeImage } from '../components/SafeImage';
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Circle, Clock3, Download, LogOut, Mail, Package, Truck } from 'lucide-react';
import type { FulfilmentStatus, StoreOrder } from '../types';
import { apiResponseError, readJsonResponse } from '../utils/customerApi';
import { CUSTOMER_AUTH_CHANGE_EVENT, getCustomerAuthChange, notifyCustomerAuthChange } from '../utils/customerAuthEvents';
import {
  CUSTOMER_OTP_LENGTH,
  isValidCustomerOtp,
  normalizeCustomerOtp,
} from '../utils/customerOtp';
import {
  getCustomerAuthReturnTarget,
  parseCustomerGoogleOAuthCallback,
} from '../utils/customerOAuth';

interface CustomerOrdersPageProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

interface CustomerUser {
  id: string;
  email: string;
}

interface CustomerGoogleAuthConfig {
  supabaseUrl: string;
  anonKey: string;
  googleEnabled: boolean;
}

const customerGoogleAuthStorageKey = 'krishna-tracer-customer-google';

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5 shrink-0">
      <path fill="#4285F4" d="M43.6 20.5H42V20H24v8h11.3C33.6 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.3-.4-3.5z" />
      <path fill="#34A853" d="M6.3 14.7l6.6 4.8C14.7 15.9 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.4 4 9.8 8.3 6.3 14.7z" />
      <path fill="#FBBC05" d="M24 44c5.1 0 9.8-2 13.3-5.2l-6.2-5.2c-1.7 1.3-4 2.4-7.1 2.4-5.2 0-9.6-3.3-11.3-8l-6.6 5.1C9.6 39.3 16.2 44 24 44z" />
      <path fill="#EA4335" d="M12.7 28c-.4-1.2-.7-2.6-.7-4s.3-2.8.7-4l-6.6-5.1C4.8 17.5 4 20.6 4 24c0 3.4.8 6.5 2.1 9.1L12.7 28z" />
    </svg>
  );
}

async function createCustomerGoogleAuthClient(config: CustomerGoogleAuthConfig) {
  const { createClient } = await import('@supabase/supabase-js');
  return createClient(config.supabaseUrl, config.anonKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      flowType: 'pkce',
      persistSession: true,
      storage: window.sessionStorage,
      storageKey: customerGoogleAuthStorageKey,
    },
  });
}

async function loadCustomerGoogleAuthConfig(): Promise<CustomerGoogleAuthConfig> {
  const response = await fetch('/api/customer/auth/google/config', { cache: 'no-store' });
  const data = await readJsonResponse<CustomerGoogleAuthConfig & { error?: string }>(response);
  if (!response.ok || !data?.supabaseUrl || !data.anonKey) {
    throw new Error(apiResponseError(data, response, 'Google sign-in is temporarily unavailable.'));
  }
  if (!data.googleEnabled) {
    throw new Error('Google sign-in is not configured yet. You can continue with email.');
  }
  return data;
}

function clearCustomerGoogleOAuthStorage(): void {
  window.sessionStorage.removeItem(customerGoogleAuthStorageKey);
  window.sessionStorage.removeItem(`${customerGoogleAuthStorageKey}-code-verifier`);
}

function cleanCustomerGoogleOAuthCallbackUrl(): void {
  const url = new URL(window.location.href);
  for (const key of ['oauth', 'code', 'error', 'error_code', 'error_description', 'state']) {
    url.searchParams.delete(key);
  }
  url.hash = '';
  window.history.replaceState({}, '', `${url.pathname}${url.search}`);
}

type CustomerOrder = Pick<
  StoreOrder,
  | 'reference'
  | 'createdAt'
  | 'source'
  | 'item'
  | 'items'
  | 'address'
  | 'subtotal'
  | 'deliveryCharge'
  | 'taxAmount'
  | 'total'
  | 'paymentMethod'
  | 'paymentStatus'
  | 'fulfilmentStatus'
  | 'courier'
  | 'trackingNumber'
  | 'statusHistory'
>;

const trackingSteps: Array<{ label: string; statuses: FulfilmentStatus[] }> = [
  { label: 'Placed', statuses: ['New', 'Processing'] },
  { label: 'Packed', statuses: ['Packed'] },
  { label: 'Shipped', statuses: ['Shipped'] },
  { label: 'Out for delivery', statuses: ['Out for delivery'] },
  { label: 'Delivered', statuses: ['Delivered'] },
];

function money(value: number) {
  return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function itemsFor(order: CustomerOrder) {
  return order.items?.length
    ? order.items
    : [{
      productId: order.item.name,
      name: order.item.name,
      variantLabel: order.item.variantLabel,
      quantity: order.item.quantity,
      unit: order.item.unit,
      unitPrice: order.item.unitPrice,
      image: order.item.image,
    }];
}

function dateLabel(date: string) {
  return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function deliveryIndex(status: FulfilmentStatus): number {
  if (status === 'Cancelled') return 0;
  return trackingSteps.findIndex((step) => step.statuses.includes(status));
}

export function CustomerOrdersPage({ currentPath, onNavigate }: CustomerOrdersPageProps) {
  const [authState, setAuthState] = useState<'loading' | 'signedOut' | 'signedIn'>('loading');
  const [user, setUser] = useState<CustomerUser | null>(null);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeRequested, setCodeRequested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [pageError, setPageError] = useState('');
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [invoiceDownloadingReference, setInvoiceDownloadingReference] = useState<string | null>(null);
  const [invoiceErrorReference, setInvoiceErrorReference] = useState<string | null>(null);
  const authReturnTo = getCustomerAuthReturnTarget(
    window.location.search,
    currentPath,
    window.location.origin,
  );
  const signingInForCheckout = new URLSearchParams(window.location.search).get('reason') === 'checkout';

  const orderRoute = currentPath.startsWith('/track-order/') || currentPath.startsWith('/order-confirmation/');
  const reference = useMemo(() => {
    if (!orderRoute) return '';
    try {
      return decodeURIComponent(currentPath.split('/').at(-1) || '');
    } catch {
      return '';
    }
  }, [currentPath, orderRoute]);

  useEffect(() => {
    let active = true;
    const callback = parseCustomerGoogleOAuthCallback(window.location.search, window.location.hash);

    const clearCallback = () => {
      try {
        clearCustomerGoogleOAuthStorage();
      } catch (error) {
        console.error('Could not clear temporary Google sign-in data:', error);
      }
      cleanCustomerGoogleOAuthCallbackUrl();
    };

    if (callback.kind === 'error') {
      clearCallback();
      setAuthError(callback.message);
      setAuthState('signedOut');
      return () => { active = false; };
    }

    if (callback.kind === 'code') {
      setGoogleBusy(true);
      setAuthError('');
      void (async () => {
        try {
          const config = await loadCustomerGoogleAuthConfig();
          const supabase = await createCustomerGoogleAuthClient(config);
          const { data: sessionData, error: exchangeError } =
            await supabase.auth.exchangeCodeForSession(callback.code);
          if (exchangeError || !sessionData.session?.access_token || !sessionData.session.refresh_token) {
            throw new Error('Google sign-in expired or could not be verified. Please try again or continue with email.');
          }

          const response = await fetch('/api/customer/auth/google/session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              accessToken: sessionData.session.access_token,
              refreshToken: sessionData.session.refresh_token,
              expiresIn: sessionData.session.expires_in,
            }),
          });
          const data = await readJsonResponse<{ user?: CustomerUser; error?: string }>(response);
          if (!response.ok || !data?.user?.id || !data.user.email) {
            throw new Error(apiResponseError(data, response, 'Could not verify Google sign-in.'));
          }

          clearCallback();
          if (!active) return;
          setUser(data.user);
          setAuthState('signedIn');
          notifyCustomerAuthChange(true);
          onNavigate(authReturnTo);
        } catch (error) {
          clearCallback();
          if (!active) return;
          setAuthError(error instanceof Error ? error.message : 'Google sign-in could not be completed.');
          setAuthState('signedOut');
        } finally {
          if (active) setGoogleBusy(false);
        }
      })();
      return () => { active = false; };
    }

    fetch('/api/customer/auth/me')
      .then(async (response) => {
        if (response.status === 401) {
          if (!active) return;
          setAuthState('signedOut');
          return;
        }
        const data = await readJsonResponse<{ authenticated?: boolean; user?: CustomerUser; error?: string }>(response);
        if (!active) return;
        if (!response.ok || !data?.user?.id || !data.user.email) {
          throw new Error(apiResponseError(data, response, 'Could not check customer sign-in.'));
        }
        setUser(data.user);
        setAuthState('signedIn');
      })
      .catch((error: unknown) => {
        if (!active) return;
        setAuthError(error instanceof Error ? error.message : 'Could not check customer sign-in.');
        setAuthState('signedOut');
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const handleCustomerAuthChange = (event: Event) => {
      if (getCustomerAuthChange(event) !== false) return;
      setUser(null);
      setAuthState('signedOut');
      setOrders([]);
      setOrder(null);
      setCode('');
      setCodeRequested(false);
    };
    window.addEventListener(CUSTOMER_AUTH_CHANGE_EVENT, handleCustomerAuthChange);
    return () => window.removeEventListener(CUSTOMER_AUTH_CHANGE_EVENT, handleCustomerAuthChange);
  }, []);

  useEffect(() => {
    if (authState !== 'signedIn' || currentPath === '/account') return;
    let active = true;
    const load = async () => {
      setOrdersLoading(true);
      setPageError('');
      setOrder(null);
      try {
        const url = orderRoute
          ? `/api/customer/orders/${encodeURIComponent(reference)}`
          : '/api/customer/orders';
        const response = await fetch(url);
        if (response.status === 401) {
          if (active) {
            setUser(null);
            setAuthState('signedOut');
          }
          return;
        }
        const data = await readJsonResponse<{ orders?: CustomerOrder[]; order?: CustomerOrder; error?: string }>(response);
        if (!response.ok || !data) {
          throw new Error(apiResponseError(data, response, 'Could not load customer orders.'));
        }
        if (!active) return;
        if (orderRoute) setOrder(data.order || null);
        else setOrders(Array.isArray(data.orders) ? data.orders : []);
      } catch (error) {
        if (active) setPageError(error instanceof Error ? error.message : 'Could not load customer orders.');
      } finally {
        if (active) setOrdersLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [authState, currentPath, orderRoute, reference]);

  const requestCode = async (event?: React.FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    setBusy(true);
    setAuthError('');
    try {
      const response = await fetch('/api/customer/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await readJsonResponse<{ error?: string }>(response);
      if (!response.ok || !data) {
        throw new Error(apiResponseError(data, response, 'Could not send an email code.'));
      }
      if (codeRequested) setCode('');
      setCodeRequested(true);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Could not send an email code.');
    } finally {
      setBusy(false);
    }
  };

  const startGoogleSignIn = async () => {
    setGoogleBusy(true);
    setAuthError('');
    try {
      const config = await loadCustomerGoogleAuthConfig();
      clearCustomerGoogleOAuthStorage();
      const callbackUrl = new URL('/account', window.location.origin);
      callbackUrl.searchParams.set('oauth', 'google');
      callbackUrl.searchParams.set('returnTo', authReturnTo);
      if (new URLSearchParams(window.location.search).get('reason') === 'checkout') {
        callbackUrl.searchParams.set('reason', 'checkout');
      }
      const supabase = await createCustomerGoogleAuthClient(config);
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: callbackUrl.toString(),
          skipBrowserRedirect: true,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error || !data.url) {
        throw new Error('Google sign-in could not be started. Please try again or continue with email.');
      }
      window.location.assign(data.url);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Google sign-in could not be started.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const verifyCode = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setAuthError('');
    try {
      const response = await fetch('/api/customer/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), token: code }),
      });
      const data = await readJsonResponse<{ user?: CustomerUser; error?: string }>(response);
      if (!response.ok || !data?.user?.id || !data.user.email) {
        throw new Error(apiResponseError(data, response, 'Could not verify the email code.'));
      }
      setUser(data.user);
      setAuthState('signedIn');
      notifyCustomerAuthChange(true);
      onNavigate(authReturnTo);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Could not verify the email code.');
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    setBusy(true);
    setPageError('');
    try {
      const response = await fetch('/api/customer/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error('Could not sign out. Please try again.');
      setUser(null);
      setCode('');
      setCodeRequested(false);
      setAuthState('signedOut');
      notifyCustomerAuthChange(false);
      onNavigate('/account');
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Could not sign out.');
    } finally {
      setBusy(false);
    }
  };

  const downloadInvoice = async (customerOrder: CustomerOrder) => {
    setInvoiceDownloadingReference(customerOrder.reference);
    setInvoiceErrorReference(null);
    try {
      const response = await fetch(`/api/customer/orders/${encodeURIComponent(customerOrder.reference)}/invoice`);
      if (response.status === 401) {
        setAuthError('Your sign-in has expired. Sign in again to download your invoice.');
        setUser(null);
        setAuthState('signedOut');
        notifyCustomerAuthChange(false);
        return;
      }
      if (!response.ok) throw new Error('Invoice download failed.');

      const blob = await response.blob();
      if (!blob.size || blob.type !== 'application/pdf') throw new Error('Invoice response was not a PDF.');
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const filename = response.headers.get('Content-Disposition')
        ?.match(/filename="?([A-Za-z0-9._-]+)"?/i)?.[1];
      anchor.href = objectUrl;
      anchor.download = filename || `Krishna-Tracer-${customerOrder.reference.replace(/[^A-Za-z0-9._-]/g, '-')}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      setInvoiceErrorReference(customerOrder.reference);
    } finally {
      setInvoiceDownloadingReference(null);
    }
  };

  const title = currentPath === '/my-orders'
    ? 'My Orders'
    : currentPath.startsWith('/track-order/')
      ? 'Track order'
      : currentPath.startsWith('/order-confirmation/')
        ? 'Order details'
        : 'My Account';

  if (authState === 'loading') {
    return <main className="public-container min-h-[65vh] py-12"><p className="text-center text-sm text-[#682D42]">Checking sign-in…</p></main>;
  }

  if (authState === 'signedOut' || !user) {
    return (
      <section className="public-container min-h-[65vh] py-8 sm:py-12">
        <div className="mx-auto max-w-xl rounded-2xl border border-[#B58A42]/40 bg-white/55 p-5 shadow-sm sm:p-8">
          <div className="mb-6 text-center">
            <h1 className="font-serif text-3xl font-bold text-[#682D42]">{codeRequested ? 'Enter email code' : 'Sign in to Krishna Tracer'}</h1>
            {signingInForCheckout && (
              <p role="status" className="mt-3 rounded-lg border border-[#B58A42]/40 bg-[#F6DCE3]/40 p-3 text-sm font-semibold text-[#682D42]">
                Sign in to place your order
              </p>
            )}
            <p className="mt-2 text-sm text-[#352D2F]/70">
              {codeRequested ? `Enter the 8-digit code sent to ${email}.` : 'Access your orders, tracking, and invoices.'}
            </p>
          </div>
          {!codeRequested ? (
            <>
              <button
                type="button"
                disabled={busy || googleBusy}
                onClick={() => void startGoogleSignIn()}
                className="inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-lg border border-[#B58A42]/70 bg-white px-4 text-sm font-semibold text-[#352D2F] shadow-sm transition hover:bg-[#FFF8EE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#682D42] disabled:cursor-wait disabled:opacity-60"
              >
                <GoogleMark />
                {googleBusy ? 'Connecting to Google…' : 'Continue with Google'}
              </button>
              <div className="my-5 flex items-center gap-3 text-xs text-[#352D2F]/60">
                <span aria-hidden="true" className="h-px flex-1 bg-[#B58A42]/35" />
                <span>or continue with email</span>
                <span aria-hidden="true" className="h-px flex-1 bg-[#B58A42]/35" />
              </div>
              <form onSubmit={(event) => void requestCode(event)} className="space-y-5">
                <label className="block text-sm font-semibold text-[#352D2F]">
                  Email
                  <span className="relative mt-2 block">
                    <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#682D42]" />
                    <input
                      type="email"
                      required
                      maxLength={320}
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      className="min-h-12 w-full rounded-lg border border-[#B58A42]/45 bg-white pl-10 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#682D42]/30"
                      placeholder="you@example.com"
                    />
                  </span>
                </label>
                <button type="submit" disabled={busy || googleBusy} className="min-h-12 w-full rounded-lg bg-[#682D42] px-4 font-semibold text-[#FFF8EE] disabled:opacity-60">
                  {busy ? 'Sending…' : 'Send code'}
                </button>
                <p className="text-center text-xs text-[#352D2F]/65">
                  We’ll email an 8-digit sign-in code. Enter it here to sign in; no confirmation link is needed.
                </p>
              </form>
            </>
          ) : (
            <form onSubmit={(event) => void verifyCode(event)} className="space-y-5">
              <label className="block text-sm font-semibold text-[#352D2F]">
                8-digit code
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={CUSTOMER_OTP_LENGTH}
                  required
                  pattern="[0-9]{8}"
                  value={code}
                  onChange={(event) => setCode(normalizeCustomerOtp(event.target.value))}
                  onPaste={(event) => {
                    event.preventDefault();
                    setCode(normalizeCustomerOtp(event.clipboardData.getData('text')));
                  }}
                  className="mt-2 min-h-14 w-full rounded-lg border border-[#B58A42]/45 bg-white px-4 text-center font-mono text-2xl tracking-[0.7em] text-[#682D42] focus:outline-none focus:ring-2 focus:ring-[#682D42]/30"
                  aria-label="8-digit email code"
                />
              </label>
              <button type="submit" disabled={busy || googleBusy || !isValidCustomerOtp(code)} className="min-h-12 w-full rounded-lg bg-[#682D42] px-4 font-semibold text-[#FFF8EE] disabled:opacity-60">
                {busy ? 'Verifying…' : 'Verify & sign in'}
              </button>
              <div className="flex items-center justify-between text-xs">
                <button type="button" disabled={busy || googleBusy} onClick={() => void requestCode()} className="font-semibold text-[#682D42] underline underline-offset-4">Resend code</button>
                <button type="button" disabled={busy || googleBusy} onClick={() => { setCodeRequested(false); setCode(''); }} className="font-semibold text-[#682D42] underline underline-offset-4">Change email</button>
              </div>
            </form>
          )}
          {authError && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{authError}</p>}
          {currentPath !== '/account' && (
            <button type="button" onClick={() => onNavigate('/account')} className="mt-5 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-[#682D42]">
              <ArrowLeft className="h-4 w-4" /> My Account
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="public-container min-h-[65vh] py-8 sm:py-12">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-[#352D2F]/65">Signed in as {user.email}</p>
          <h1 className="mt-1 font-serif text-3xl font-bold text-[#682D42]">{title}</h1>
        </div>
        <button type="button" disabled={busy} onClick={() => void signOut()} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#B58A42]/50 px-3 text-sm font-semibold text-[#682D42] disabled:opacity-60">
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </header>

      {pageError && <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{pageError}</p>}

      {currentPath === '/account' ? (
        <div className="mx-auto max-w-xl rounded-2xl border border-[#B58A42]/40 bg-white/55 p-6 text-center shadow-sm sm:p-8">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F6DCE3] text-[#682D42]"><Mail className="h-6 w-6" /></span>
          <h2 className="mt-4 font-serif text-2xl font-bold text-[#682D42]">Your account</h2>
          <p className="mt-2 text-sm text-[#352D2F]/70">Your email is verified. View order status and delivery tracking linked to this address.</p>
          <button type="button" onClick={() => onNavigate('/my-orders')} className="mt-5 min-h-11 rounded-lg bg-[#682D42] px-5 font-semibold text-[#FFF8EE]">View My Orders</button>
        </div>
      ) : ordersLoading ? (
        <p className="py-12 text-center text-sm text-[#682D42]">Loading your orders…</p>
      ) : orderRoute ? (
        order ? currentPath.startsWith('/track-order/') ? (
          <TrackingDetails order={order} onNavigate={onNavigate} />
        ) : (
          <OrderDetails order={order} onNavigate={onNavigate} />
        ) : (
          <div className="rounded-2xl border border-dashed border-[#B58A42]/45 p-8 text-center">
            <p className="font-serif text-xl font-bold text-[#682D42]">Order not found</p>
            <p className="mt-2 text-sm text-[#352D2F]/70">This order is not available for the signed-in customer.</p>
            <button type="button" onClick={() => onNavigate('/my-orders')} className="mt-4 min-h-10 rounded-lg border border-[#682D42] px-4 text-sm font-semibold text-[#682D42]">Back to My Orders</button>
          </div>
        )
      ) : orders.length === 0 ? (
        <div className="mx-auto max-w-xl rounded-2xl border border-dashed border-[#B58A42]/45 bg-white/35 p-8 text-center">
          <Package className="mx-auto h-9 w-9 text-[#B58A42]" />
          <h2 className="mt-3 font-serif text-2xl font-bold text-[#682D42]">No orders yet</h2>
          <p className="mt-2 text-sm text-[#352D2F]/70">Orders linked to your verified email will appear here.</p>
          <button type="button" onClick={() => onNavigate('/store')} className="mt-5 min-h-11 rounded-lg bg-[#682D42] px-5 font-semibold text-[#FFF8EE]">Browse the Store</button>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((customerOrder) => {
            const firstItem = itemsFor(customerOrder)[0];
            const invoiceAvailable = customerOrder.paymentStatus === 'PAID' ||
              (customerOrder.paymentMethod === 'Cash on Delivery' && customerOrder.paymentStatus === 'PENDING');
            return (
              <article key={customerOrder.reference} className="grid gap-4 rounded-2xl border border-[#B58A42]/40 bg-white/55 p-4 shadow-sm sm:grid-cols-[112px_minmax(0,1fr)_auto] sm:items-center sm:gap-5 sm:p-5">
                <SafeImage src={firstItem.image} alt={firstItem.name} className="h-28 w-full rounded-xl object-cover sm:h-28 sm:w-28" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-[#352D2F]/65">Order No.</span>
                    <strong className="text-sm text-[#682D42]">{customerOrder.reference}</strong>
                    <DeliveryBadge status={customerOrder.fulfilmentStatus} />
                  </div>
                  <h2 className="mt-2 font-serif text-xl font-bold text-[#682D42]">{firstItem.name}</h2>
                  <p className="mt-1 text-sm text-[#352D2F]/75">
                    Total: <strong className="text-[#352D2F]">{money(customerOrder.total)}</strong>
                    <span className="mx-2 text-[#B58A42]">|</span>
                    Placed on: {dateLabel(customerOrder.createdAt)}
                  </p>
                  <p className="mt-1 text-xs text-[#352D2F]/65">Payment: {customerOrder.paymentMethod || 'Cashfree'} · {customerOrder.paymentStatus.replaceAll('_', ' ')}</p>
                </div>
                <div className="flex flex-col gap-2 sm:items-end">
                  <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-2">
                    {invoiceAvailable && (
                      <button
                        type="button"
                        disabled={invoiceDownloadingReference === customerOrder.reference}
                        onClick={() => void downloadInvoice(customerOrder)}
                        className="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#682D42] px-4 text-sm font-semibold text-[#682D42] disabled:opacity-60"
                      >
                        <Download className="h-4 w-4" />
                        {invoiceDownloadingReference === customerOrder.reference ? 'Preparing invoice…' : 'Download invoice (PDF)'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigate(`/track-order/${encodeURIComponent(customerOrder.reference)}`)}
                      className="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#682D42] px-4 text-sm font-semibold text-[#FFF8EE]"
                    >
                      Track order <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                  <button type="button" onClick={() => onNavigate(`/order-confirmation/${encodeURIComponent(customerOrder.reference)}`)} className="min-h-9 self-end text-xs font-semibold text-[#682D42] underline underline-offset-4">
                    View order
                  </button>
                  {invoiceErrorReference === customerOrder.reference && (
                    <p role="alert" className="text-right text-xs text-rose-800">
                      Couldn't download the invoice. Please try again.
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function DeliveryBadge({ status }: { status: FulfilmentStatus }) {
  const color = status === 'Delivered'
    ? 'bg-emerald-100 text-emerald-800'
    : status === 'Cancelled'
      ? 'bg-rose-100 text-rose-800'
      : 'bg-[#F6DCE3] text-[#682D42]';
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${color}`}>{status}</span>;
}

function OrderDetails({ order, onNavigate }: { order: CustomerOrder; onNavigate: (path: string) => void }) {
  const items = itemsFor(order);
  return (
    <div className="mx-auto max-w-3xl rounded-2xl border border-[#B58A42]/40 bg-white/55 p-5 shadow-sm sm:p-8">
      <div className="text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F6DCE3] text-[#682D42]"><Check className="h-7 w-7" /></span>
        <h2 className="mt-4 font-serif text-3xl font-bold text-[#682D42]">Order confirmed</h2>
        <p className="mt-2 text-sm text-[#352D2F]/70">Order No. <strong>{order.reference}</strong></p>
      </div>
      <div className="mt-6 divide-y divide-[#B58A42]/20 rounded-xl border border-[#B58A42]/30">
        {items.map((item, index) => (
          <div key={`${item.productId}-${index}`} className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-3 p-3 sm:grid-cols-[88px_minmax(0,1fr)_auto] sm:p-4">
            <SafeImage src={item.image} alt={item.name} className="h-16 w-[72px] rounded-lg object-cover sm:h-20 sm:w-[88px]" />
            <div className="min-w-0">
              <h3 className="font-serif font-bold text-[#682D42]">{item.name}</h3>
              {item.variantLabel && <p className="text-xs text-[#352D2F]/65">{item.variantLabel}</p>}
              <p className="text-sm text-[#352D2F]/70">Qty: {item.quantity} {item.unit}</p>
            </div>
            <strong className="text-sm text-[#682D42]">{money(item.quantity * item.unitPrice)}</strong>
          </div>
        ))}
      </div>
      <dl className="mt-4 space-y-2 rounded-xl border border-[#B58A42]/30 p-4 text-sm">
        <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(order.subtotal)}</dd></div>
        <div className="flex justify-between"><dt>Delivery</dt><dd>{money(order.deliveryCharge)}</dd></div>
        {order.taxAmount > 0 && <div className="flex justify-between"><dt>Tax</dt><dd>{money(order.taxAmount)}</dd></div>}
        <div className="flex justify-between border-t border-[#B58A42]/25 pt-3 font-bold text-[#682D42]"><dt>Total</dt><dd>{money(order.total)}</dd></div>
        <div className="flex justify-between pt-1"><dt>Payment method</dt><dd>{order.paymentMethod || 'Cashfree'}</dd></div>
        <div className="flex justify-between"><dt>Payment status</dt><dd>{order.paymentStatus.replaceAll('_', ' ')}</dd></div>
      </dl>
      <button type="button" onClick={() => onNavigate(`/track-order/${encodeURIComponent(order.reference)}`)} className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#682D42] px-5 font-semibold text-[#FFF8EE] sm:w-auto">
        <Package className="h-4 w-4" /> Track order
      </button>
    </div>
  );
}

function TrackingDetails({ order, onNavigate }: { order: CustomerOrder; onNavigate: (path: string) => void }) {
  const items = itemsFor(order);
  const history = order.statusHistory || [];
  const latestActiveStatus = [...history].reverse().find((item) => item.status !== 'Cancelled')?.status || order.fulfilmentStatus;
  const currentStep = deliveryIndex(latestActiveStatus);
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
      <div className="space-y-5">
        <article className="rounded-2xl border border-[#B58A42]/40 bg-white/55 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm text-[#682D42]">Order No. <strong>{order.reference}</strong></h2>
            <DeliveryBadge status={order.fulfilmentStatus} />
          </div>
          <p className="mt-2 text-sm">Product: {items.map((item) => item.name).join(', ')}</p>
          <p className="mt-1 text-sm">Total: <strong>{money(order.total)}</strong></p>
          <p className="mt-3 flex items-center justify-between border-t border-[#B58A42]/20 pt-3 text-sm">
            <span>Payment method</span><strong>{order.paymentMethod || 'Cashfree'}</strong>
          </p>
          <p className="flex items-center justify-between text-sm">
            <span>Payment status</span><strong>{order.paymentStatus.replaceAll('_', ' ')}</strong>
          </p>
        </article>
        <ol className="rounded-2xl border border-[#B58A42]/35 bg-white/45 p-5">
          {trackingSteps.map((step, index) => {
            const complete = index <= currentStep;
            const active = index === currentStep;
            const activity = [...history].reverse().find((entry) => step.statuses.includes(entry.status));
            const Icon = index === 0 ? Check : index < 3 ? Package : Truck;
            return (
              <li key={step.label} className="relative flex min-h-[76px] gap-4 last:min-h-0" aria-current={active ? 'step' : undefined}>
                {index < trackingSteps.length - 1 && <span className={`absolute left-[13px] top-7 h-[calc(100%-1rem)] border-l-2 ${complete ? 'border-[#682D42]' : 'border-dashed border-[#B58A42]/50'}`} aria-hidden="true" />}
                <span className={`relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${complete ? 'border-[#682D42] bg-[#682D42] text-white' : 'border-[#B58A42]/60 bg-[#FFF8EE] text-[#B58A42]'}`}>
                  {complete ? <Icon className="h-4 w-4" /> : <Circle className="h-3 w-3" />}
                </span>
                <div className="min-w-0 flex-1 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className={`font-serif font-bold ${active ? 'text-[#682D42]' : complete ? 'text-[#352D2F]' : 'text-[#352D2F]/65'}`}>{step.label}</h3>
                    {activity && <time className="text-[11px] text-[#352D2F]/60">{dateLabel(activity.at)}</time>}
                  </div>
                  <p className="mt-0.5 text-xs text-[#352D2F]/65">
                    {activity?.note || (complete ? `Your order has been ${step.label.toLowerCase()}.` : 'Upcoming')}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <aside className="space-y-4">
        <div className="rounded-2xl border border-[#B58A42]/35 bg-white/55 p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F6DCE3] text-[#682D42]"><Truck className="h-5 w-5" /></span>
            <div><h2 className="font-serif text-lg font-bold text-[#682D42]">Courier tracking</h2><p className="text-xs text-[#352D2F]/65">{order.courier || 'Courier not assigned'}</p></div>
          </div>
          {order.trackingNumber && <p className="mt-4 break-all text-sm">Tracking number: <strong>{order.trackingNumber}</strong></p>}
        </div>
        <button type="button" onClick={() => onNavigate('/my-orders')} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#682D42] px-4 text-sm font-semibold text-[#682D42]">
          <ArrowLeft className="h-4 w-4" /> Back to My Orders
        </button>
        <p className="flex items-center gap-2 text-xs text-[#352D2F]/60"><Clock3 className="h-4 w-4" /> Future delivery steps are shown as upcoming.</p>
      </aside>
    </div>
  );
}
