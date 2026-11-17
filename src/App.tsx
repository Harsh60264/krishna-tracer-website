/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { ProductModal } from './components/ProductModal';
import { HangingDecorations } from './components/HangingDecorations';
import { HomePage, HomePageLoading } from './pages/HomePage';
import { CollectionsPage } from './pages/CollectionsPage';
import { OurStoryPage } from './pages/OurStoryPage';
import { VisitUsPage } from './pages/VisitUsPage';
import { AdminPage } from './pages/AdminPage';
import { AdminPasswordRecoveryPage } from './pages/AdminPasswordRecoveryPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { CartPage } from './pages/CartPage';
import { OrderStatusPage } from './pages/OrderStatusPage';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { CustomerOrderPreviewPage } from './pages/CustomerOrderPreviewPage';
import { CustomerOrdersPage } from './pages/CustomerOrdersPage';
import { AdminOrdersPreview } from './components/AdminOrdersPreview';
import { SiteMediaProvider } from './components/SiteMediaProvider';
import { DEFAULT_PRIVACY_POLICY } from './utils/privacyPolicy';
import { resolveSiteMedia } from './utils/siteMedia';
import type { CartEntry, Category, ManagedMediaReference, Product, PublicBootstrapData, SiteMediaSlot, WebsiteSettings } from './types';
import { getProductPriceDisplay } from './utils/pricing';

// Fallback initial settings matching the design references
const defaultSettings: WebsiteSettings = {
  heroHeadline: 'Little details. Beautiful celebrations.',
  heroSupportingText: 'Wedding essentials, divine shringaar and festive décor — all in one place.',
  heroImage: '/assets/images/collections_hero_clean.jpg',
  whatsappNumber: '+91 98912 99770',
  primaryCallNumber: '+91 98912 99770',
  secondaryCallNumber: '+91 99117 62720',
  address: '11/6A, Central Market,\nNear Verma Watch, Tilak Nagar,\nNew Delhi – 110018',
  timings: '10:45 AM – 8:30 PM',
  closedDay: 'Wednesday',
  instagramHandle: '@krishnatracer',
  instagramUrl: 'https://instagram.com/krishnatracer',
  privacyPolicy: DEFAULT_PRIVACY_POLICY,
};

function PublicDataLoading({ page }: { page: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="public-container min-h-[55vh] px-4 py-16 text-center text-sm text-[#682D42]"
    >
      Loading {page}…
    </div>
  );
}

function PublicDataError({ page, onRetry }: { page: string; onRetry: () => void }) {
  return (
    <div className="public-container min-h-[55vh] px-4 py-16 text-center">
      <div className="mx-auto max-w-xl rounded-[28px] border border-[#B58A42]/50 bg-[#FFF8EE] p-6 shadow-[0_18px_40px_rgba(104,45,66,0.08)] sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#B58A42]">Store unavailable</p>
        <h1 className="mt-4 text-2xl font-semibold text-[#682D42] sm:text-3xl">We couldn’t load {page}.</h1>
        <p className="mt-3 text-sm text-[#5A4A4C] sm:text-base">
          Please refresh the page or try again in a moment. Your cart and order details stay safe.
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-6 inline-flex items-center justify-center rounded-full bg-[#682D42] px-5 py-3 text-sm font-semibold text-[#FFF8EE] transition hover:bg-[#4F1E30] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B58A42]"
        >
          Try again
        </button>
      </div>
    </div>
  );
}

type PublicDataStatus = 'loading' | 'ready' | 'error';

function AdminDataError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="public-container min-h-[55vh] px-4 py-16 text-center">
      <div className="mx-auto max-w-xl rounded-[28px] border border-[#B58A42]/50 bg-[#FFF8EE] p-6 shadow-[0_18px_40px_rgba(104,45,66,0.08)] sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#B58A42]">Admin unavailable</p>
        <h1 className="mt-4 text-2xl font-semibold text-[#682D42]">{message}</h1>
        <button
          type="button"
          onClick={onRetry}
          className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full bg-[#682D42] px-5 py-3 text-sm font-semibold text-[#FFF8EE] hover:bg-[#4F1E30]"
        >
          Try again
        </button>
      </div>
    </div>
  );
}

function getCurrentPath(): string {
  let path = window.location.pathname || '/';
  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const isGoogleAuthCallback = search.get('oauth') === 'google';
  const isRecoveryCallback =
    !isGoogleAuthCallback && (
      hash.get('type') === 'recovery' ||
      search.get('type') === 'recovery' ||
      (search.get('error') === 'access_denied' && search.has('error_code'))
    );

  if (isRecoveryCallback) {
    const resetUrl = new URL('/admin/reset-password', window.location.origin);
    resetUrl.search = window.location.search;
    resetUrl.hash = window.location.hash;
    window.history.replaceState({}, '', resetUrl.toString());
    return resetUrl.pathname;
  }

  if (path === '/collections') {
    window.history.replaceState({}, '', `/store${window.location.search}${window.location.hash}`);
    path = '/store';
  }
  return path;
}

export default function App() {
  const [currentPath, setCurrentPath] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return getCurrentPath();
    }
    return '/';
  });

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartEntry[]>(() => {
    try {
      const saved = window.localStorage.getItem('kt-cart');
      const parsed = saved ? JSON.parse(saved) as CartEntry[] : [];
      return Array.isArray(parsed)
        ? parsed.filter((item) => item && typeof item.productId === 'string' && Number.isFinite(item.quantity) && item.quantity > 0)
        : [];
    } catch {
      return [];
    }
  });
  const [cartNotice, setCartNotice] = useState('');
  const [settings, setSettings] = useState<WebsiteSettings>(defaultSettings);
  const [isLoading, setIsLoading] = useState(true);
  const [publicDataError, setPublicDataError] = useState<string | null>(null);
  const publicDataStatus: PublicDataStatus = isLoading
    ? 'loading'
    : publicDataError
      ? 'error'
      : 'ready';

  useEffect(() => {
    const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!favicon) return;
    const url = resolveSiteMedia(settings, 'favicon').url;
    favicon.href = url;
    const extension = url.split(/[?#]/, 1)[0].split('.').pop()?.toLowerCase();
    favicon.type = extension === 'jpg' || extension === 'jpeg'
      ? 'image/jpeg'
      : extension === 'webp'
        ? 'image/webp'
        : extension === 'gif'
          ? 'image/gif'
          : 'image/png';
  }, [settings]);

  useEffect(() => {
    try {
      window.localStorage.setItem('kt-cart', JSON.stringify(cart));
    } catch (error) {
      console.error('Could not persist cart:', error);
    }
  }, [cart]);

  const addToCart = useCallback((product: Product, variantId: string | undefined, quantity: number): boolean => {
    const variant = product.variants?.find((item) => item.id === variantId);
    const price = getProductPriceDisplay(product, variant);
    const stock = variant?.stockQuantity ?? product.stockQuantity ?? 0;
    const minimum = product.minimumQuantity || 1;
    const step = product.quantityStep || 1;
    const existing = cart.find((item) => item.productId === product.id && item.variantId === variantId);
    const newQuantity = (existing?.quantity || 0) + quantity;
    if (
      !product.onlinePurchaseEnabled ||
      !product.onlinePurchaseConfigured ||
      !price ||
      (product.variants?.length && !variant) ||
      !Number.isFinite(quantity) ||
      quantity < minimum ||
      Math.abs((quantity - minimum) / step - Math.round((quantity - minimum) / step)) > 1e-8 ||
      newQuantity > stock
    ) {
      setCartNotice(`Not enough available stock for ${product.name}.`);
      window.setTimeout(() => setCartNotice(''), 2500);
      return false;
    }

    setCart((previous) => {
      const index = previous.findIndex((item) => item.productId === product.id && item.variantId === variantId);
      if (index < 0) return [...previous, { productId: product.id, variantId, quantity }];
      return previous.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: newQuantity } : item);
    });
    setCartNotice(`${product.name} added to cart.`);
    window.setTimeout(() => setCartNotice(''), 2500);
    return true;
  }, [cart]);

  const changeCartQuantity = (entry: CartEntry, quantity: number) => {
    setCart((previous) => previous.map((item) =>
      item.productId === entry.productId && item.variantId === entry.variantId
        ? { ...item, quantity }
        : item
    ));
  };

  const removeCartItem = (entry: CartEntry) => {
    setCart((previous) => previous.filter((item) =>
      item.productId !== entry.productId || item.variantId !== entry.variantId
    ));
  };

  const handlePaymentVerified = useCallback((statusToken: string) => {
    const key = `kt-clear-cart-on-payment-${statusToken}`;
    const purchasedEntries = sessionStorage.getItem(key);
    if (!purchasedEntries) return;
    try {
      const purchased = JSON.parse(purchasedEntries) as CartEntry[];
      setCart((current) => current.flatMap((entry) => {
        const purchase = purchased.find((item) => item.productId === entry.productId && item.variantId === entry.variantId);
        const remaining = entry.quantity - (purchase?.quantity || 0);
        return remaining > 0 ? [{ ...entry, quantity: remaining }] : [];
      }));
      sessionStorage.removeItem(key);
    } catch (error) {
      console.error('Could not update cart after verified payment:', error);
    }
  }, []);

  const retryOrder = (items: CartEntry[], purchasedCartEntries: CartEntry[] | null) => {
    sessionStorage.setItem('kt-retry-order-items', JSON.stringify(items));
    if (purchasedCartEntries) {
      sessionStorage.setItem('kt-retry-cart-snapshot', JSON.stringify(purchasedCartEntries));
    } else {
      sessionStorage.removeItem('kt-retry-cart-snapshot');
    }
    const retryKey = `kt-checkout-${items.map((item) => `${item.productId}-${item.variantId || ''}-${item.quantity}`).join('|')}`;
    sessionStorage.removeItem(retryKey);
    navigate('/checkout?retry=1');
  };

  // Authentication state
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [adminAuthStatus, setAdminAuthStatus] = useState<'checking' | 'signedOut' | 'signedIn' | 'error'>('checking');
  const [adminDataReady, setAdminDataReady] = useState(false);
  const [adminDataError, setAdminDataError] = useState<string | null>(null);

  // Active product modal
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedCategoryName, setSelectedCategoryName] = useState<string | null>(null);

  // Sync route with browser history
  const navigate = useCallback((path: string) => {
    if (typeof window !== 'undefined') {
      const target = new URL(path, window.location.origin);
      if (target.pathname === '/collections') target.pathname = '/store';
      window.history.pushState({}, '', `${target.pathname}${target.search}${target.hash}`);
      setCurrentPath(target.pathname);

      // Check query params
      const params = target.searchParams;
      const catParam = params.get('category');
      const prodParam = params.get('product');

      if (catParam) {
        setSelectedCategoryName(catParam);
      }
      if (prodParam) {
        const found = products.find((p) => p.id === prodParam);
        if (found) setSelectedProduct(found);
      }
    }
  }, [products]);

  // Handle browser back/forward buttons
  useEffect(() => {
    const handlePopState = () => {
      const path = getCurrentPath();
      setCurrentPath(path);

      const params = new URLSearchParams(window.location.search);
      const catParam = params.get('category');
      const prodParam = params.get('product');

      if (catParam) {
        setSelectedCategoryName(catParam);
      } else {
        setSelectedCategoryName(null);
      }

      if (prodParam) {
        const found = products.find((p) => p.id === prodParam);
        if (found) setSelectedProduct(found);
      } else {
        setSelectedProduct(null);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [products]);

  // Load public data on mount
  const loadPublicData = useCallback(async () => {
    try {
      setIsLoading(true);
      setPublicDataError(null);
      const res = await fetch('/api/public/data', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`Public data request failed with status ${res.status}`);
      }

      const data = await res.json() as Partial<PublicBootstrapData>;
      if (
        !Array.isArray(data.categories) ||
        !Array.isArray(data.products) ||
        !data.settings ||
        typeof data.settings !== 'object' ||
        typeof data.settings.heroImage !== 'string'
      ) {
        throw new Error('Public data response was incomplete');
      }

      setCategories(data.categories);
      setProducts(data.products);
      setSettings({ ...defaultSettings, ...data.settings });

      // Check query param for product modal
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const prodId = params.get('product');
        const catName = params.get('category');
        if (catName) setSelectedCategoryName(catName);
        if (prodId) {
          const found = data.products.find((p: Product) => p.id === prodId);
          if (found) setSelectedProduct(found);
        }
      }
    } catch (err) {
      console.error('Error fetching public data:', err);
      setPublicDataError('We could not load the latest products and store details right now.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Check auth session
  const checkAuth = useCallback(async () => {
    setAdminAuthStatus('checking');
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data.authenticated) {
          setIsAuthenticated(true);
          setAdminAuthStatus('signedIn');
          // If on admin route, fetch all admin data
          await loadAdminData();
        } else {
          setIsAuthenticated(false);
          setAdminAuthStatus('signedOut');
        }
      } else if (res.status === 401) {
        setIsAuthenticated(false);
        setAdminAuthStatus('signedOut');
      } else {
        throw new Error(`Admin session request failed with status ${res.status}`);
      }
    } catch (error) {
      console.error('Could not check admin session:', error);
      setIsAuthenticated(false);
      setAdminAuthStatus('error');
    }
  }, []);

  const loadAdminData = useCallback(async () => {
    setAdminDataError(null);
    try {
      const res = await fetch('/api/admin/data', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`Admin data request failed with status ${res.status}`);
      }
      const data = await res.json();
      if (
        !Array.isArray(data.categories) ||
        !Array.isArray(data.products) ||
        !data.settings ||
        typeof data.settings !== 'object'
      ) {
        throw new Error('Admin data response was incomplete');
      }
      setCategories(data.categories);
      setProducts(data.products);
      setSettings({ ...defaultSettings, ...data.settings });
      setAdminDataReady(true);
    } catch (error) {
      console.error('Error fetching admin data:', error);
      setAdminDataError('We couldn’t load your products and store settings.');
    }
  }, []);

  useEffect(() => {
    if (import.meta.env.DEV && window.location.pathname.startsWith('/preview/')) return;
    loadPublicData();
    checkAuth();
  }, [loadPublicData, checkAuth]);

  // Handle direct product link URL updates
  const handleOpenProduct = (product: Product) => {
    setSelectedProduct(product);
    if (typeof window !== 'undefined') {
      const currentUrl = new URL(window.location.href);
      currentUrl.searchParams.set('product', product.id);
      window.history.replaceState({}, '', currentUrl.toString());
    }
  };

  const handleCloseProduct = () => {
    setSelectedProduct(null);
    if (typeof window !== 'undefined') {
      const currentUrl = new URL(window.location.href);
      currentUrl.searchParams.delete('product');
      window.history.replaceState({}, '', currentUrl.toString());
    }
  };

  // Auth actions
  const handleLogin = async (user: string, pass: string): Promise<boolean> => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: user, password: pass }),
      });
      if (res.ok) {
        const data = await res.json();
        setIsAuthenticated(true);
        setAdminAuthStatus('signedIn');
        if (data.token) setAuthToken(data.token);
        await loadAdminData();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {}
    setIsAuthenticated(false);
    setAdminAuthStatus('signedOut');
    setAuthToken(null);
    setCategories([]);
    setProducts([]);
    setAdminDataReady(false);
    setAdminDataError(null);
    await loadPublicData();
    navigate('/');
  };

  // Admin Mutations
  const handleSaveProduct = async (productData: Partial<Product>): Promise<boolean> => {
    try {
      const isEdit = Boolean(productData.id);
      const url = isEdit ? `/api/admin/products/${productData.id}` : '/api/admin/products';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify(productData),
      });

      if (res.ok) {
        await loadAdminData();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const handleDeleteProduct = async (productId: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/admin/products/${productId}`, {
        method: 'DELETE',
        headers: {
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
      });
      if (res.ok) {
        await loadAdminData();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const handleSaveCategory = async (catData: Partial<Category>): Promise<boolean> => {
    try {
      const isEdit = Boolean(catData.id);
      const url = isEdit ? `/api/admin/categories/${catData.id}` : '/api/admin/categories';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify(catData),
      });

      if (res.ok) {
        await loadAdminData();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const handleDeleteCategory = async (
    categoryId: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch(`/api/admin/categories/${categoryId}`, {
        method: 'DELETE',
        headers: {
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
      });

      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to delete category' };
      }

      await loadAdminData();
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  };

  const handleReorderCategories = async (orderedIds: string[]): Promise<boolean> => {
    try {
      const res = await fetch('/api/admin/categories/reorder', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ orderedIds }),
      });
      if (res.ok) {
        await loadAdminData();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const handleSaveSettings = async (settingsData: Partial<WebsiteSettings>): Promise<boolean> => {
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify(settingsData),
      });
      if (res.ok) {
        const updated = await res.json();
        setSettings({ ...defaultSettings, ...updated });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const handleSaveMediaSlot = async (slot: SiteMediaSlot, media: ManagedMediaReference): Promise<{ success: boolean; error?: string }> => {
    try {
      const response = await fetch(`/api/admin/media/slots/${encodeURIComponent(slot)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify(media),
      });
      const payload = await response.json() as WebsiteSettings & { error?: string };
      if (!response.ok) return { success: false, error: payload.error || 'The section media could not be saved.' };
      const updated = payload;
      setSettings((current) => ({ ...current, ...updated }));
      return { success: true };
    } catch (error) {
      console.error('Could not save section media:', error);
      return { success: false, error: 'The section media could not be saved. Please retry.' };
    }
  };

  // Determine current page view
  const isAdminRecoveryRoute = currentPath === '/admin/forgot-password' || currentPath === '/admin/reset-password';
  const isAdminRoute = !isAdminRecoveryRoute && (currentPath === '/admin' || currentPath.startsWith('/admin/'));
  const isCustomerPreviewRoute = import.meta.env.DEV && [
    '/preview/account',
    '/preview/my-orders',
    '/preview/order-confirmation',
    '/preview/track-order',
  ].includes(currentPath);
  const isAdminPreviewRoute = import.meta.env.DEV && currentPath.startsWith('/preview/admin/orders');
  const isProductRoute = /^\/store\/product\/[^/]+\/[^/]+$/.test(currentPath);
  const isOrderStatusRoute = /^\/order-status\/[^/]+$/.test(currentPath);
  const isCustomerOrdersRoute =
    currentPath === '/account' ||
    currentPath === '/my-orders' ||
    /^\/order-confirmation\/[^/]+$/.test(currentPath) ||
    /^\/track-order\/[^/]+$/.test(currentPath);
  const isKnownPublicRoute =
    currentPath === '/' ||
    currentPath === '/collections' ||
    currentPath === '/store' ||
    isProductRoute ||
    currentPath === '/checkout' ||
    currentPath === '/cart' ||
    isOrderStatusRoute ||
    isCustomerOrdersRoute ||
    currentPath === '/our-story' ||
    currentPath === '/visit-us' ||
    currentPath === '/privacy-policy';
  const hangingDecorationPage = currentPath === '/'
    ? 'home'
    : currentPath === '/store'
      ? 'store'
      : currentPath === '/our-story'
        ? 'story'
        : currentPath === '/visit-us'
          ? 'visit'
          : null;

  // Admin initial tab
  let adminInitialTab: 'products' | 'categories' | 'orders' | 'settings' | 'media' = 'products';
  if (currentPath.includes('/categories')) adminInitialTab = 'categories';
  if (currentPath.includes('/orders')) adminInitialTab = 'orders';
  if (currentPath.includes('/settings')) adminInitialTab = 'settings';
  if (currentPath.includes('/media')) adminInitialTab = 'media';

  return (
    <SiteMediaProvider settings={settings}>
    <div className="min-h-screen flex flex-col bg-[#FFF8EE] text-[#352D2F]">
      {isAdminPreviewRoute ? (
        <AdminOrdersPreview currentPath={currentPath} onNavigate={navigate} />
      ) : isCustomerPreviewRoute ? (
        <>
          <Navbar
            currentPath={currentPath}
            onNavigate={navigate}
            settings={settings}
            settingsStatus="ready"
            cartQuantity={cart.reduce((sum, item) => sum + item.quantity, 0)}
          />
          <main className="relative flex-1">
            <CustomerOrderPreviewPage currentPath={currentPath} onNavigate={navigate} />
          </main>
          <Footer
            settings={settings}
            settingsStatus="ready"
            onNavigatePage={navigate}
            onNavigateCategory={(catName) => {
              setSelectedCategoryName(catName);
              navigate(`/store?category=${encodeURIComponent(catName)}`);
            }}
          />
        </>
      ) : isAdminRecoveryRoute ? (
        <AdminPasswordRecoveryPage mode={currentPath === '/admin/forgot-password' ? 'request' : 'reset'} />
      ) : isAdminRoute ? (
        adminAuthStatus === 'checking' ? (
          <PublicDataLoading page="your admin session" />
        ) : adminAuthStatus === 'error' ? (
          <AdminDataError message="We couldn’t verify your admin session." onRetry={checkAuth} />
        ) : isAuthenticated && !adminDataReady ? (
          adminDataError ? (
            <AdminDataError message={adminDataError} onRetry={loadAdminData} />
          ) : (
            <PublicDataLoading page="admin content" />
          )
        ) : (
          <AdminPage
            categories={categories}
            products={products}
            settings={settings}
            isAuthenticated={isAuthenticated}
            onLogin={handleLogin}
            onLogout={handleLogout}
            onNavigateWebsite={() => navigate('/')}
            onSaveProduct={handleSaveProduct}
            onDeleteProduct={handleDeleteProduct}
            onSaveCategory={handleSaveCategory}
            onDeleteCategory={handleDeleteCategory}
            onReorderCategories={handleReorderCategories}
            onSaveSettings={handleSaveSettings}
            onSaveMediaSlot={handleSaveMediaSlot}
            initialTab={adminInitialTab}
          />
        )
      ) : (
        /* Public Customer-Facing Layout */
        <>
          <Navbar
            currentPath={currentPath}
            onNavigate={navigate}
            settings={settings}
            settingsStatus={publicDataStatus}
            cartQuantity={cart.reduce((sum, item) => sum + item.quantity, 0)}
          />

          <main className="relative flex-1">
            {cartNotice && <div role="status" className="fixed right-4 top-24 z-[60] rounded-lg border border-[#B58A42]/60 bg-[#FFF8EE] px-4 py-3 text-sm font-medium text-[#682D42] shadow-lg">{cartNotice}</div>}
            {hangingDecorationPage && <HangingDecorations page={hangingDecorationPage} />}
            {isCustomerOrdersRoute && (
              <CustomerOrdersPage currentPath={currentPath} onNavigate={navigate} />
            )}
            {currentPath === '/' && (
              isLoading ? (
                <HomePageLoading />
              ) : publicDataError ? (
                <PublicDataError page="the homepage" onRetry={loadPublicData} />
              ) : (
                <HomePage
                  categories={categories}
                  products={products}
                  settings={settings}
                  onNavigate={navigate}
                  onSelectProduct={handleOpenProduct}
                />
              )
            )}

            {currentPath === '/store' && (
              isLoading ? (
                <PublicDataLoading page="the Store" />
              ) : publicDataError ? (
                <PublicDataError page="the Store" onRetry={loadPublicData} />
              ) : (
                <CollectionsPage
                  categories={categories}
                  products={products}
                  settings={settings}
                  selectedCategoryName={selectedCategoryName}
                  onSelectCategoryName={setSelectedCategoryName}
                  onShopNow={(product) => navigate(`/store/product/${encodeURIComponent(product.id)}/${encodeURIComponent(product.slug)}`)}
                  onAddToCart={addToCart}
                  onNavigateHome={() => navigate('/')}
                />
              )
            )}

            {isProductRoute && (() => {
              const productId = decodeURIComponent(currentPath.split('/')[3] || '');
              const product = products.find((candidate) => candidate.id === productId);
              return product ? (
                <ProductDetailPage
                  product={product}
                  category={categories.find((category) => category.id === product.categoryId)}
                  onBack={() => navigate('/store')}
                  onAddToCart={addToCart}
                  onContinueCheckout={(variantId, quantity) => {
                    const params = new URLSearchParams({
                      productId: product.id,
                      quantity: String(quantity),
                      direct: '1',
                    });
                    if (variantId) params.set('variantId', variantId);
                    navigate(`/checkout?${params.toString()}`);
                  }}
                />
              ) : (
                isLoading ? (
                  <PublicDataLoading page="the product" />
                ) : publicDataError ? (
                  <PublicDataError page="the product" onRetry={loadPublicData} />
                ) : (
                  <NotFoundPage onNavigate={navigate} />
                )
              );
            })()}

            {currentPath === '/checkout' && (
              isLoading ? (
                <PublicDataLoading page="checkout" />
              ) : publicDataError ? (
                <PublicDataError page="checkout" onRetry={loadPublicData} />
              ) : (
                <CheckoutPage
                  products={products}
                  cart={cart}
                  directItems={(() => {
                    const params = new URLSearchParams(window.location.search);
                    if (params.get('retry') === '1') {
                      try {
                        const saved = JSON.parse(sessionStorage.getItem('kt-retry-order-items') || '[]') as CartEntry[];
                        if (Array.isArray(saved)) return saved;
                      } catch (error) {
                        console.error('Could not read retry order details:', error);
                      }
                    }
                    const productId = params.get('productId');
                    const quantity = Number(params.get('quantity'));
                    return productId && Number.isFinite(quantity) && quantity > 0
                      ? [{ productId, variantId: params.get('variantId') || undefined, quantity }]
                      : undefined;
                  })()}
                  settings={settings}
                  onNavigate={navigate}
                  onOrderCreated={(statusToken, cartPurchase, paymentMethod) => {
                    const retrySnapshot = sessionStorage.getItem('kt-retry-cart-snapshot');
                    if (cartPurchase) {
                      sessionStorage.setItem(`kt-clear-cart-on-payment-${statusToken}`, JSON.stringify(cart));
                      if (paymentMethod === 'cod') handlePaymentVerified(statusToken);
                    } else if (retrySnapshot) {
                      sessionStorage.setItem(`kt-clear-cart-on-payment-${statusToken}`, retrySnapshot);
                      if (paymentMethod === 'cod') handlePaymentVerified(statusToken);
                    }
                    sessionStorage.removeItem('kt-retry-cart-snapshot');
                  }}
                />
              )
            )}

            {currentPath === '/cart' && (
              isLoading ? (
                <PublicDataLoading page="your cart" />
              ) : publicDataError ? (
                <PublicDataError page="your cart" onRetry={loadPublicData} />
              ) : (
                <CartPage
                  cart={cart}
                  products={products}
                  settings={settings}
                  onChangeQuantity={changeCartQuantity}
                  onRemove={removeCartItem}
                  onNavigate={navigate}
                />
              )
            )}

            {isOrderStatusRoute && (
              <OrderStatusPage
                token={decodeURIComponent(currentPath.split('/')[2] || '')}
                settings={settings}
                settingsReady={publicDataStatus === 'ready'}
                onContinueShopping={() => navigate('/store')}
                onPaymentVerified={handlePaymentVerified}
                onRetry={retryOrder}
              />
            )}

            {currentPath === '/our-story' && (
              isLoading ? (
                <PublicDataLoading page="our story" />
              ) : publicDataError ? (
                <PublicDataError page="our story" onRetry={loadPublicData} />
              ) : (
                <OurStoryPage settings={settings} onNavigate={navigate} />
              )
            )}

            {currentPath === '/visit-us' && (
              isLoading ? (
                <PublicDataLoading page="visit details" />
              ) : publicDataError ? (
                <PublicDataError page="visit details" onRetry={loadPublicData} />
              ) : (
                <VisitUsPage settings={settings} onNavigate={navigate} />
              )
            )}

            {currentPath === '/privacy-policy' && (
              isLoading ? (
                <PublicDataLoading page="the privacy policy" />
              ) : publicDataError ? (
                <PublicDataError page="the privacy policy" onRetry={loadPublicData} />
              ) : (
                <PrivacyPolicyPage settings={settings} />
              )
            )}

            {!isKnownPublicRoute && <NotFoundPage onNavigate={navigate} />}
          </main>

          <Footer
            settings={settings}
            settingsStatus={publicDataStatus}
            onRetrySettings={loadPublicData}
            onNavigatePage={navigate}
            onNavigateCategory={(catName) => {
              setSelectedCategoryName(catName);
              navigate(`/store?category=${encodeURIComponent(catName)}`);
            }}
          />

          {/* Product Detail Modal */}
          <ProductModal
            product={selectedProduct}
            category={
              selectedProduct
                ? categories.find((c) => c.id === selectedProduct.categoryId)
                : undefined
            }
            settings={settings}
            onClose={handleCloseProduct}
          />
        </>
      )}
    </div>
    </SiteMediaProvider>
  );
}
