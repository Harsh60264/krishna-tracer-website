import React, { useState, useEffect, useRef, useCallback } from 'react';
import { LogOut, Menu, X, MessageCircle, ExternalLink, ShoppingCart, UserRound } from 'lucide-react';
import { BrandLogo } from './Ornaments';
import { createWhatsAppGeneralLink } from '../utils/whatsapp';
import { apiResponseError, readJsonResponse } from '../utils/customerApi';
import {
  CUSTOMER_AUTH_CHANGE_EVENT,
  getCustomerAuthChange,
  notifyCustomerAuthChange,
} from '../utils/customerAuthEvents';
import type { WebsiteSettings } from '../types';

interface NavbarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  settings: WebsiteSettings;
  cartQuantity: number;
  settingsStatus?: 'loading' | 'ready' | 'error';
}

export function Navbar({
  currentPath,
  onNavigate,
  settings,
  cartQuantity,
  settingsStatus = 'ready',
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [customerSession, setCustomerSession] = useState<'checking' | 'signedOut' | 'signedIn' | 'unavailable'>('checking');
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [signOutBusy, setSignOutBusy] = useState(false);
  const [accountMenuError, setAccountMenuError] = useState('');
  const accountControlRef = useRef<HTMLDivElement>(null);
  const accountButtonRef = useRef<HTMLButtonElement>(null);
  const customerSessionRequest = useRef(0);

  const checkCustomerSession = useCallback(async () => {
    const requestId = ++customerSessionRequest.current;
    try {
      const response = await fetch('/api/customer/auth/me');
      if (requestId !== customerSessionRequest.current) return;
      if (response.status === 401) {
        setCustomerSession('signedOut');
        return;
      }
      const data = await readJsonResponse<{
        authenticated?: boolean;
        user?: { id?: string; email?: string };
      }>(response);
      if (requestId !== customerSessionRequest.current) return;
      if (!response.ok || !data) {
        setCustomerSession('unavailable');
        return;
      }
      if (data.authenticated === false) {
        setCustomerSession('signedOut');
      } else if (data.authenticated === true && data.user?.id && data.user.email) {
        setCustomerSession('signedIn');
      } else {
        setCustomerSession('unavailable');
      }
    } catch {
      if (requestId === customerSessionRequest.current) setCustomerSession('unavailable');
    }
  }, []);

  useEffect(() => {
    void checkCustomerSession();
    const handleCustomerAuthChange = (event: Event) => {
      const authenticated = getCustomerAuthChange(event);
      if (authenticated === false) {
        customerSessionRequest.current += 1;
        setCustomerSession('signedOut');
        setAccountMenuOpen(false);
      } else if (authenticated === true) {
        void checkCustomerSession();
      }
    };
    window.addEventListener(CUSTOMER_AUTH_CHANGE_EVENT, handleCustomerAuthChange);
    return () => window.removeEventListener(CUSTOMER_AUTH_CHANGE_EVENT, handleCustomerAuthChange);
  }, [checkCustomerSession, currentPath]);

  useEffect(() => {
    setAccountMenuOpen(false);
    setAccountMenuError('');
  }, [currentPath]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !accountControlRef.current?.contains(event.target)) {
        setAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false);
        accountButtonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

  // Close mobile menu on resize to desktop
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navLinks = [
    { name: 'Home', path: '/' },
    { name: 'Store', path: '/store' },
    { name: 'Our Story', path: '/our-story' },
    { name: 'Visit Us', path: '/visit-us' },
  ];

  const handleLinkClick = (path: string) => {
    onNavigate(path);
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAccountClick = () => {
    if (customerSession !== 'signedIn') {
      handleLinkClick('/account');
      return;
    }
    setAccountMenuError('');
    setAccountMenuOpen((open) => !open);
  };

  const handleCustomerSignOut = async () => {
    setSignOutBusy(true);
    setAccountMenuError('');
    try {
      const response = await fetch('/api/customer/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error(apiResponseError(null, response, 'Could not sign out.'));
      notifyCustomerAuthChange(false);
      setAccountMenuOpen(false);
      onNavigate('/account');
    } catch (error) {
      setAccountMenuError(error instanceof Error ? error.message : 'Could not sign out. Please try again.');
    } finally {
      setSignOutBusy(false);
    }
  };

  const whatsappUrl = createWhatsAppGeneralLink(settings.whatsappNumber);

  return (
    <>
      {/* Top Announcement Bar */}
      <div className="bg-[#682D42] text-[#FFF8EE] text-[11px] sm:text-xs py-1.5 px-4 text-center font-medium tracking-wide flex items-center justify-center gap-2 border-b border-[#B58A42]/30">
        <span className="hidden sm:inline text-[#DFBE7A] text-xs">❖</span>
        <span>Wedding essentials, festive favourites & beautiful little details</span>
        <span className="hidden sm:inline text-[#DFBE7A] text-xs">❖</span>
      </div>

      <header className="sticky top-0 z-40 w-full border-b border-[#B58A42]/35 bg-[#FFF8EE] shadow-sm">
      {/* Main Navbar */}
      <nav className="public-container h-18 sm:h-20 flex items-center justify-between border-b border-[#B58A42]/20 bg-[#FFF8EE]">
        {/* Brand Left Lockup */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => handleLinkClick('/')}
            className="flex items-center gap-3 text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B58A42] rounded-md"
            aria-label="Krishna Tracer Home"
          >
            <BrandLogo
              size={46}
              settingsReady={settingsStatus !== 'loading'}
              className="sm:w-[48px] sm:h-[48px] w-[36px] h-[36px] transition-transform group-hover:scale-105"
            />
            <div className="flex flex-col">
              <span className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-[#682D42] leading-none">
                Krishna Tracer
              </span>
              <span className="text-[9px] sm:text-[10px] tracking-[0.2em] text-[#B58A42] font-semibold uppercase mt-0.5">
                TILAK NAGAR · DELHI
              </span>
            </div>
          </button>
        </div>

        {/* Center Navigation Links (Desktop) */}
        <div className="hidden lg:flex items-center gap-5 lg:gap-10">
          {navLinks.map((link) => {
            const isActive = link.path === '/store'
              ? currentPath === '/store' || currentPath.startsWith('/store/') || currentPath === '/cart' || currentPath === '/checkout' || currentPath.startsWith('/order-status/')
              : currentPath === link.path;
            return (
              <button
                key={link.path}
                onClick={() => handleLinkClick(link.path)}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B58A42] rounded-xs ${
                  isActive
                    ? 'text-[#682D42] font-semibold'
                    : 'text-[#352D2F]/80 hover:text-[#682D42]'
                }`}
              >
                {link.name}
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#682D42] rounded-full" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 lg:gap-3">
          <div className="relative" ref={accountControlRef}>
            <button
              ref={accountButtonRef}
              type="button"
              onClick={handleAccountClick}
              aria-label="My Account"
              aria-expanded={accountMenuOpen}
              aria-controls={accountMenuOpen && customerSession === 'signedIn' ? 'customer-account-menu' : undefined}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#E8C0CC] bg-[#F6DCE3] text-[#682D42] transition-colors hover:bg-[#F0CAD5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B58A42] lg:h-10 lg:w-10"
            >
              <UserRound className="h-5 w-5" aria-hidden="true" />
            </button>
            {accountMenuOpen && customerSession === 'signedIn' && (
              <div id="customer-account-menu" aria-label="My Account" className="absolute right-0 top-full z-50 mt-2 w-44 rounded-xl border border-[#B58A42]/40 bg-[#FFF8EE] p-2 shadow-lg">
                <button
                  type="button"
                  onClick={() => handleLinkClick('/my-orders')}
                  className="min-h-10 w-full rounded-lg px-3 text-left text-sm font-semibold text-[#682D42] hover:bg-[#F6DCE3]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B58A42]"
                >
                  My Orders
                </button>
                <button
                  type="button"
                  disabled={signOutBusy}
                  onClick={() => void handleCustomerSignOut()}
                  className="inline-flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold text-[#682D42] hover:bg-[#F6DCE3]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B58A42] disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign out
                </button>
                {accountMenuError && <p role="alert" className="px-3 py-2 text-xs text-rose-800">{accountMenuError}</p>}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => handleLinkClick('/cart')}
            aria-label={`Cart${cartQuantity ? `, ${cartQuantity} items` : ''}`}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-[#682D42] hover:bg-[#F6DCE3]/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B58A42]"
          >
            <ShoppingCart className="h-5 w-5" />
            {cartQuantity > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-[#682D42] px-1 text-center text-[10px] leading-5 text-[#FFF8EE]">{cartQuantity > 99 ? '99+' : cartQuantity}</span>}
          </button>
          {settingsStatus === 'ready' ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-2 rounded-full border border-[#B58A42]/80 bg-[#FFF8EE] px-4 py-2 text-xs font-semibold tracking-wide text-[#682D42] shadow-xs transition-all hover:bg-[#682D42] hover:text-[#FFF8EE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B58A42] lg:inline-flex"
              aria-label="WhatsApp Us"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-600 fill-emerald-600/20" />
              <span>WhatsApp Us</span>
            </a>
          ) : (
            <span className="hidden h-9 w-[132px] animate-pulse rounded-full bg-[#F6DCE3]/60 lg:inline-flex" aria-hidden="true" />
          )}
          {settingsStatus === 'ready' ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#B58A42]/50 bg-[#FFF8EE] text-[#682D42] text-xs lg:hidden"
              aria-label="WhatsApp Us"
            >
              <MessageCircle className="w-4 h-4 text-emerald-600" />
            </a>
          ) : (
            <span className="inline-flex h-10 w-10 animate-pulse rounded-full bg-[#F6DCE3]/60 lg:hidden" aria-hidden="true" />
          )}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#682D42] hover:bg-[#F6DCE3]/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B58A42] lg:hidden"
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle Navigation Menu"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </nav>

      {/* Mobile Drawer / Dropdown */}
      {mobileMenuOpen && (
        <div className="lg:hidden max-h-[calc(100dvh-4.5rem)] overflow-y-auto overscroll-contain border-b border-[#B58A42]/30 bg-[#FFF8EE] px-5 py-5 space-y-4 shadow-lg animate-in slide-in-from-top duration-200">
          <div className="flex flex-col space-y-2">
            {navLinks.map((link) => {
              const isActive = link.path === '/store'
                ? currentPath === '/store' || currentPath.startsWith('/store/') || currentPath === '/cart' || currentPath === '/checkout' || currentPath.startsWith('/order-status/')
                : currentPath === link.path;
              return (
                <button
                  key={link.path}
                  onClick={() => handleLinkClick(link.path)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-base font-serif text-left transition-colors ${
                    isActive
                      ? 'bg-[#F6DCE3] text-[#682D42] font-bold'
                      : 'text-[#352D2F] hover:bg-[#F6DCE3]/40'
                  }`}
                >
                  <span>{link.name}</span>
                  {isActive && <span className="w-1.5 h-1.5 rounded-full bg-[#682D42]" />}
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[#B58A42]/20 flex flex-col gap-3">
            {settingsStatus === 'ready' ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2.5 w-full py-2.5 rounded-full bg-[#682D42] text-[#FFF8EE] text-sm font-medium tracking-wide shadow-xs"
              >
                <MessageCircle className="w-4 h-4 text-emerald-300" />
                <span>Chat on WhatsApp</span>
              </a>
            ) : (
              <p role={settingsStatus === 'error' ? 'alert' : 'status'} className="py-2.5 text-center text-xs text-[#682D42]/75">
                {settingsStatus === 'error' ? 'Store contact details are unavailable.' : 'Loading store contact details…'}
              </p>
            )}

            <div className="flex items-center justify-between text-xs text-[#352D2F]/70 pt-2 px-1">
              <span>Tilak Nagar, New Delhi</span>
              <button
                onClick={() => handleLinkClick('/admin/products')}
                className="text-[#B58A42] hover:underline inline-flex items-center gap-1 font-medium"
              >
                <span>Store Admin</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      )}
      </header>
    </>
  );
}
