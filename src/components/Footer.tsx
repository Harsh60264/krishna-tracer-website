import React, { useEffect, useState } from 'react';
import { ChevronDown, MapPin, Clock, Phone, Instagram } from 'lucide-react';
import { BrandLogo, FooterCornerMandala } from './Ornaments';
import type { WebsiteSettings } from '../types';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DELHI_WEEKDAY_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Kolkata',
  weekday: 'long',
});
const DELHI_TIME_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function getDelhiWeekday(date: Date): string {
  return DELHI_WEEKDAY_FORMATTER.format(date);
}

function getMillisecondsUntilDelhiMidnight(date: Date): number {
  const parts = DELHI_TIME_FORMATTER.formatToParts(date);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value);
  const second = Number(parts.find((part) => part.type === 'second')?.value);
  const elapsedMilliseconds =
    ((hour * 60 + minute) * 60 + second) * 1000 + date.getUTCMilliseconds();

  return 24 * 60 * 60 * 1000 - elapsedMilliseconds;
}

interface FooterProps {
  settings: WebsiteSettings;
  onNavigateCategory?: (categoryName: string) => void;
  onNavigatePage?: (path: string) => void;
  settingsStatus?: 'loading' | 'ready' | 'error';
  onRetrySettings?: () => void;
}

export function Footer({
  settings,
  onNavigateCategory,
  onNavigatePage,
  settingsStatus = 'ready',
  onRetrySettings,
}: FooterProps) {
  const [today, setToday] = useState(() => getDelhiWeekday(new Date()));

  useEffect(() => {
    let timeoutId: number;
    const updateAtDelhiMidnight = () => {
      const now = new Date();
      setToday(getDelhiWeekday(now));
      timeoutId = window.setTimeout(
        updateAtDelhiMidnight,
        getMillisecondsUntilDelhiMidnight(now) + 10,
      );
    };

    timeoutId = window.setTimeout(
      updateAtDelhiMidnight,
      getMillisecondsUntilDelhiMidnight(new Date()) + 10,
    );
    return () => window.clearTimeout(timeoutId);
  }, []);

  // Format address for Google Maps directions
  const mapQuery = encodeURIComponent(`${settings.address.replace(/\n/g, ' ')}, Delhi`);
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${mapQuery}`;
  const isClosed = (day: string) =>
    day.toLowerCase() === settings.closedDay.trim().toLowerCase();

  // Collection tags matching the compact footer reference
  const collectionTags = [
    { label: 'WEDDING ESSENTIALS', query: 'Wedding Essentials' },
    { label: 'SHRINGAAR', query: 'Bhagwan Ji Shringaar' },
    { label: 'FESTIVE DÉCOR', query: 'Festive Décor' },
    { label: 'LACES & BORDERS', query: 'Laces & Latkans' },
    { label: 'DEVOTIONAL WEAR', query: 'Bhagwan Ji Shringaar' },
  ];

  return (
    <footer className="relative w-full bg-[#682D42] text-[#FFF8EE] overflow-hidden border-t border-[#B58A42]/30 selection:bg-[#B58A42] selection:text-[#682D42]">
      {/* Corner mandala flourishes */}
      <FooterCornerMandala className="absolute top-0 right-0 w-24 h-24 text-[#B58A42] pointer-events-none" />
      <FooterCornerMandala className="absolute bottom-0 left-0 w-24 h-24 text-[#B58A42] pointer-events-none -scale-x-100 -scale-y-100" />

      <div className="public-container py-6 sm:py-7 relative z-10">
        {/* ROW 1: Address | Timings | Call/WhatsApp */}
        {settingsStatus === 'ready' && (
          <div className="grid grid-cols-1 gap-6 pb-6 border-b border-[#B58A42]/25 md:grid-cols-[repeat(3,minmax(0,1fr))] md:gap-0">
          {/* Address */}
          <div className="flex items-start gap-3.5 self-center md:justify-self-start">
            <div className="p-2 rounded-full bg-[#B58A42]/15 text-[#DFBE7A] shrink-0 mt-0.5">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs sm:text-[13px] leading-relaxed text-[#FFF8EE]/90 hover:text-[#DFBE7A] transition-colors block"
                title="View on Google Maps"
              >
                {settings.address.split('\n').map((line, idx) => (
                  <span key={idx} className="block">
                    {line}
                  </span>
                ))}
              </a>
            </div>
          </div>

          {/* Timings */}
          <div className="relative flex items-start gap-3.5 self-center md:justify-self-center md:before:absolute md:before:left-0 md:before:top-1/2 md:before:h-8 md:before:-translate-y-1/2 md:before:border-l md:before:border-[#B58A42]/20">
            <div className="p-2 rounded-full bg-[#B58A42]/15 text-[#DFBE7A] shrink-0 mt-0.5">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <span className="block font-serif text-sm font-semibold tracking-wide text-[#DFBE7A]">
                Timings
              </span>
              <p className="text-xs sm:text-[13px] text-[#FFF8EE]/90 mt-0.5">
                Today, {today} <span className="text-[#B58A42] mx-1">·</span>{' '}
                {isClosed(today) ? 'Closed' : settings.timings}
              </p>
              <details className="group mt-0.5">
                <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs text-[#DFBE7A] underline underline-offset-2 transition-colors hover:text-[#FFF8EE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DFBE7A] [&::-webkit-details-marker]:hidden">
                  Weekly hours
                  <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <ul className="mt-1.5 space-y-0.5 text-xs text-[#FFF8EE]/90" aria-label="Weekly store hours">
                  {WEEKDAYS.map((day) => (
                    <li key={day} className="flex items-center justify-between gap-4">
                      <span>{day}</span>
                      <span>{isClosed(day) ? 'Closed' : settings.timings}</span>
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          </div>

          {/* Call / WhatsApp */}
          <div className="relative flex items-start gap-3.5 self-center md:justify-self-end md:before:absolute md:before:left-0 md:before:top-1/2 md:before:h-8 md:before:-translate-y-1/2 md:before:border-l md:before:border-[#B58A42]/20">
            <div className="p-2 rounded-full bg-[#B58A42]/15 text-[#DFBE7A] shrink-0 mt-0.5">
              <Phone className="w-4 h-4" />
            </div>
            <div>
              <span className="block font-serif text-sm font-semibold tracking-wide text-[#DFBE7A]">
                Call / WhatsApp
              </span>
              <div className="text-xs sm:text-[13px] text-[#FFF8EE]/90 mt-0.5 space-y-0.5">
                <a
                  href={`tel:${settings.primaryCallNumber.replace(/\s+/g, '')}`}
                  className="block hover:text-[#DFBE7A] transition-colors"
                >
                  {settings.primaryCallNumber}
                </a>
                {settings.secondaryCallNumber && (
                  <a
                    href={`tel:${settings.secondaryCallNumber.replace(/\s+/g, '')}`}
                    className="block hover:text-[#DFBE7A] transition-colors"
                  >
                    {settings.secondaryCallNumber}
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
        )}
        {settingsStatus !== 'ready' && (
          <div
            role={settingsStatus === 'error' ? 'alert' : 'status'}
            aria-busy={settingsStatus === 'loading'}
            className="grid min-h-[190px] grid-cols-1 gap-6 border-b border-[#B58A42]/25 pb-6 md:min-h-[80px] md:grid-cols-[repeat(3,minmax(0,1fr))] md:gap-0"
          >
            {['Address', 'Timings', 'Call / WhatsApp'].map((label) => (
              <div key={label} className="flex min-h-12 items-center gap-3.5 md:px-4">
                <span className="h-9 w-9 shrink-0 rounded-full bg-[#B58A42]/15" aria-hidden="true" />
                <span>
                  <span className="block font-serif text-sm font-semibold tracking-wide text-[#DFBE7A]">
                    {settingsStatus === 'error' ? 'Store details unavailable' : label}
                  </span>
                  <span className="mt-1 block h-3 w-36 max-w-full animate-pulse rounded bg-[#FFF8EE]/15" aria-hidden="true" />
                </span>
              </div>
            ))}
            <div className="col-span-full flex items-center justify-center gap-3 text-xs text-[#FFF8EE]/75">
              {settingsStatus === 'error' ? (
                <>
                  <span>Store details could not be loaded.</span>
                  {onRetrySettings && (
                    <button
                      type="button"
                      onClick={onRetrySettings}
                      className="rounded-full border border-[#DFBE7A]/60 px-3 py-1.5 font-semibold text-[#FFF8EE] hover:bg-[#FFF8EE]/10"
                    >
                      Try again
                    </button>
                  )}
                </>
              ) : (
                'Loading saved store details…'
              )}
            </div>
          </div>
        )}

        {/* ROW 2: Brand & Since 1955 | Inline Store Categories | Instagram */}
        <div className="pt-5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-4 text-left xl:grid-cols-[minmax(200px,auto)_minmax(0,1fr)_auto] xl:gap-4">
          {/* Logo & Brand Wordmark */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-3 md:shrink-0">
            <BrandLogo
              size={32}
              settingsReady={settingsStatus !== 'loading'}
              className="border-[#B58A42]/50 bg-[#FFF8EE]"
            />
            <div className="flex min-w-0 flex-col gap-1 md:flex-row md:items-center md:gap-2.5">
              <span className="font-serif text-base sm:text-lg font-bold tracking-tight text-[#FFF8EE]">
                Krishna Tracer
              </span>
              <span className="text-[9px] sm:text-[10px] tracking-widest text-[#DFBE7A] uppercase font-sans font-medium">
                — SINCE 1955 —
              </span>
            </div>
          </div>

          {/* Compact Inline Collection Labels */}
          <div className="hidden xl:flex min-w-0 items-center justify-center gap-2 text-[10px] tracking-wider text-[#FFF8EE]/80 font-medium px-4 border-x border-[#B58A42]/20">
            {collectionTags.map((tag, idx) => (
              <React.Fragment key={tag.label}>
                <button
                  onClick={() => onNavigateCategory && onNavigateCategory(tag.query)}
                  className="hover:text-[#DFBE7A] transition-colors uppercase whitespace-nowrap focus:outline-none"
                >
                  {tag.label}
                </button>
                {idx < collectionTags.length - 1 && (
                  <span className="text-[#B58A42] mx-1">•</span>
                )}
              </React.Fragment>
            ))}
          </div>

          {/* Instagram Link */}
          <div className="flex min-w-0 flex-col items-end justify-center gap-1.5 sm:flex-row sm:gap-3 lg:shrink-0">
            {settingsStatus === 'ready' && settings.instagramUrl &&
            settings.instagramUrl.trim().startsWith('https://') &&
            settings.instagramUrl.includes('instagram.com') ? (
              <a
                href={settings.instagramUrl.trim()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-w-0 items-center gap-2 text-xs sm:text-[13px] text-[#FFF8EE]/90 hover:text-[#DFBE7A] transition-colors"
                title="Follow Krishna Tracers on Instagram"
              >
                <Instagram className="w-4 h-4 text-[#DFBE7A] shrink-0" />
                <span className="min-w-0 break-words font-medium tracking-wide">Krishna Tracers</span>
              </a>
            ) : settingsStatus === 'ready' ? (
              <span className="inline-flex min-w-0 items-center gap-2 text-xs sm:text-[13px] text-[#FFF8EE]/60 cursor-default">
                <Instagram className="w-4 h-4 text-[#DFBE7A]/60 shrink-0" />
                <span className="min-w-0 break-words font-medium tracking-wide">Krishna Tracers</span>
              </span>
            ) : (
              <span className="h-4 w-28 animate-pulse rounded bg-[#FFF8EE]/15" aria-hidden="true" />
            )}

            <span className="hidden sm:block h-4 border-l border-[#B58A42]/35" aria-hidden="true" />
            <a
              href="/privacy-policy"
              onClick={(event) => {
                if (onNavigatePage) {
                  event.preventDefault();
                  onNavigatePage('/privacy-policy');
                }
              }}
              className="text-xs text-[#FFF8EE]/75 underline decoration-[#B58A42]/50 underline-offset-4 transition-colors hover:text-[#DFBE7A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DFBE7A] whitespace-nowrap"
            >
              Privacy Policy
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
