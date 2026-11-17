import { createContext, useContext, type ReactNode } from 'react';
import type { ManagedMediaReference, SiteMediaSlot, WebsiteSettings } from '../types';
import { resolveSiteMedia } from '../utils/siteMedia';

const SiteMediaContext = createContext<Partial<WebsiteSettings> | null>(null);

export function SiteMediaProvider({
  settings,
  children,
}: {
  settings: WebsiteSettings;
  children: ReactNode;
}) {
  return <SiteMediaContext.Provider value={settings}>{children}</SiteMediaContext.Provider>;
}

export function useSiteMedia(slot: SiteMediaSlot): ManagedMediaReference {
  return resolveSiteMedia(useContext(SiteMediaContext) || {}, slot);
}
