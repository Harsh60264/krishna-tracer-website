import type { ManagedMediaReference, SiteMediaSlot, WebsiteSettings } from '../types';

export interface SiteMediaSlotDefinition {
  id: SiteMediaSlot;
  page: string;
  section: string;
  label: string;
  recommendedDimensions: string;
  optional?: boolean;
  defaultMedia: ManagedMediaReference;
}

export const SITE_MEDIA_SLOTS: SiteMediaSlotDefinition[] = [
  {
    id: 'homeHero',
    page: 'Homepage',
    section: 'Hero',
    label: 'Hero photograph',
    recommendedDimensions: 'At least 1600 × 1000 px; landscape',
    defaultMedia: { url: '/assets/images/hero_photography.jpg', alt: 'Krishna Tracer wedding details and shringaar', objectPosition: '50% 50%' },
  },
  {
    id: 'homeStory',
    page: 'Homepage',
    section: 'Short brand story',
    label: 'Story photograph',
    recommendedDimensions: 'At least 1200 × 750 px; landscape',
    defaultMedia: { url: '/assets/images/story_shop_detail.jpg', alt: 'Krishna Tracer heritage collection and laces', objectPosition: '50% 50%' },
  },
  {
    id: 'homeVisitShop',
    page: 'Homepage',
    section: 'Visit Krishna Tracer',
    label: 'Optional shop photograph',
    recommendedDimensions: 'At least 1200 × 750 px; landscape',
    optional: true,
    defaultMedia: { url: '', alt: 'Krishna Tracer shop', objectPosition: '50% 50%' },
  },
  {
    id: 'storeBanner',
    page: 'Store',
    section: 'Banner',
    label: 'Store banner photograph',
    recommendedDimensions: 'At least 1600 × 700 px; wide landscape',
    defaultMedia: { url: '/assets/images/collections_hero_clean.jpg', alt: 'Wedding essentials, shringaar, and thoughtful details', objectPosition: '0% 50%' },
  },
  {
    id: 'ourStoryHero',
    page: 'Our Story',
    section: 'Introduction',
    label: 'Story hero photograph',
    recommendedDimensions: 'At least 1200 × 900 px; landscape',
    defaultMedia: { url: '/assets/images/collections_hero_clean.jpg', alt: 'Krishna Tracer heritage craftsmanship', objectPosition: '50% 50%' },
  },
  {
    id: 'storyCelebrations',
    page: 'Our Story',
    section: 'For your celebrations',
    label: 'Celebrations photograph',
    recommendedDimensions: 'At least 1200 × 675 px; landscape',
    defaultMedia: { url: '/assets/images/story_celebrations.jpg', alt: 'Wedding celebration essentials', objectPosition: '50% 50%' },
  },
  {
    id: 'storyDevotion',
    page: 'Our Story',
    section: 'For your devotion',
    label: 'Devotion photograph',
    recommendedDimensions: 'At least 1200 × 675 px; landscape',
    defaultMedia: { url: '/assets/images/story_devotion.jpg', alt: 'Bhagwan Ji shringaar poshaak and accessories', objectPosition: '50% 50%' },
  },
  {
    id: 'storyCreativity',
    page: 'Our Story',
    section: 'For your creativity',
    label: 'Creativity photograph',
    recommendedDimensions: 'At least 1200 × 675 px; landscape',
    defaultMedia: { url: '/assets/images/story_creativity.jpg', alt: 'Artisan latkans, tassels, and craft supplies', objectPosition: '50% 50%' },
  },
  {
    id: 'visitUsHero',
    page: 'Visit Us',
    section: 'Store introduction',
    label: 'Visit page photograph',
    recommendedDimensions: 'At least 1200 × 900 px; landscape',
    defaultMedia: { url: '/assets/images/collections_hero_clean.jpg', alt: 'Krishna Tracer store visit', objectPosition: '50% 50%' },
  },
  {
    id: 'brandLogo',
    page: 'Brand',
    section: 'Header and footer',
    label: 'Round brand emblem',
    recommendedDimensions: 'Square; at least 512 × 512 px',
    defaultMedia: { url: '/assets/images/logo_emblem.png', alt: 'Krishna Tracer, established 1955', objectPosition: '50% 50%' },
  },
  {
    id: 'favicon',
    page: 'Brand',
    section: 'Browser tab',
    label: 'Favicon',
    recommendedDimensions: 'Square; 32 × 32 px or larger',
    defaultMedia: { url: '/assets/images/krishna-tracer-favicon.png', alt: 'Krishna Tracer favicon', objectPosition: '50% 50%' },
  },
  {
    id: 'hangingOrnament',
    page: 'Decorative artwork',
    section: 'Hanging ornaments',
    label: 'Hanging ornament artwork',
    recommendedDimensions: 'Transparent PNG or WebP; portrait, at least 200 × 300 px',
    defaultMedia: { url: '/assets/images/hanging-lantern.svg', alt: '', objectPosition: '50% 50%' },
  },
  {
    id: 'botanicalSprig',
    page: 'Decorative artwork',
    section: 'Botanical flourishes',
    label: 'Botanical sprig artwork',
    recommendedDimensions: 'Transparent PNG or WebP; portrait, at least 160 × 240 px',
    optional: true,
    defaultMedia: { url: '', alt: '', objectPosition: '50% 50%' },
  },
  {
    id: 'floralDivider',
    page: 'Decorative artwork',
    section: 'Floral dividers',
    label: 'Floral divider artwork',
    recommendedDimensions: 'Transparent PNG or WebP; landscape, at least 440 × 80 px',
    optional: true,
    defaultMedia: { url: '', alt: '', objectPosition: '50% 50%' },
  },
  {
    id: 'footerMandala',
    page: 'Decorative artwork',
    section: 'Footer',
    label: 'Footer corner artwork',
    recommendedDimensions: 'Transparent PNG or WebP; square, at least 256 × 256 px',
    optional: true,
    defaultMedia: { url: '', alt: '', objectPosition: '50% 50%' },
  },
  {
    id: 'photoEnquiryGraphic',
    page: 'Decorative artwork',
    section: 'Homepage photo enquiry',
    label: 'Photo enquiry illustration',
    recommendedDimensions: 'Transparent PNG or WebP; landscape, at least 240 × 160 px',
    optional: true,
    defaultMedia: { url: '', alt: '', objectPosition: '50% 50%' },
  },
];

const LEGACY_MEDIA_FIELDS: Partial<Record<SiteMediaSlot, keyof WebsiteSettings>> = {
  homeHero: 'heroImage',
  homeStory: 'storyImage',
  homeVisitShop: 'visitShopPhoto',
};

export function resolveSiteMedia(
  settings: Partial<WebsiteSettings>,
  slot: SiteMediaSlot,
): ManagedMediaReference {
  const definition = SITE_MEDIA_SLOTS.find((item) => item.id === slot);
  if (!definition) throw new Error(`Unknown site media slot: ${slot}`);

  const stored = settings.siteMedia?.[slot];
  const legacyField = LEGACY_MEDIA_FIELDS[slot];
  const legacyUrl = legacyField ? settings[legacyField] : undefined;
  const url = typeof stored?.url === 'string'
    ? stored.url
    : typeof legacyUrl === 'string'
      ? legacyUrl
      : definition.defaultMedia.url;

  return {
    ...definition.defaultMedia,
    ...settings.mediaMetadata?.[slot],
    ...stored,
    url: !url && !definition.optional ? definition.defaultMedia.url : url,
  };
}

export function isSiteMediaSlot(value: string): value is SiteMediaSlot {
  return SITE_MEDIA_SLOTS.some((slot) => slot.id === value);
}
