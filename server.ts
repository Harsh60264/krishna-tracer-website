import express, { Request, Response, NextFunction } from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import crypto from 'crypto';
import type {
  DeliveryAddress,
  ManagedMediaReference,
  MediaAsset,
  MediaPresentation,
  PaymentStatus,
  ProductVariant,
  SiteMediaSlot,
  StoreOrder,
} from './src/types';
import { DEFAULT_PRIVACY_POLICY } from './src/utils/privacyPolicy.js';
import { SITE_MEDIA_SLOTS, isSiteMediaSlot } from './src/utils/siteMedia.js';
import {
  getMediaFileError,
  getMediaFileMetadataError,
  isValidMediaObjectPosition,
  MAX_MEDIA_FILE_BYTES,
} from './src/utils/mediaValidation.js';
import { isValidIndianPinCode } from './src/utils/delivery.js';
import { consumeCashOnDeliveryInventory, markCodPaymentCollected } from './src/utils/codOrders.js';
import {
  applyFulfilmentUpdate,
  attachOrdersToCustomer,
  createWhatsAppOrder,
  customerOrderForIdentity,
  type CustomerIdentity,
  type WhatsAppOrderRequest,
} from './src/utils/customerOrders.js';
import {
  createCustomerInvoicePdf,
  customerInvoiceFilename,
  resolveCustomerInvoiceAccess,
} from './src/utils/customerInvoice.js';
import {
  createSupabaseOtpVerificationRequest,
  isValidCustomerOtp,
} from './src/utils/customerOtp.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: ['.env.local', '.env'] });

const PORT = parseInt(process.env.PORT || '3000', 10);
const JWT_SECRET = process.env.JWT_SECRET || '';
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'database.json');
const UPLOADS_DIR = path.join(__dirname, 'public', 'uploads');
const useSupabasePersistence = () =>
  process.env.PERSISTENCE_PROVIDER === 'supabase' || process.env.VERCEL === '1';

// Ensure directories exist
if (!useSupabasePersistence() && !fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!useSupabasePersistence() && !fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Setup multer for image uploads
const storage = useSupabasePersistence() ? multer.memoryStorage() : multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, `img-${uniqueSuffix}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_MEDIA_FILE_BYTES },
  fileFilter: (_req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const expectedMime: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
    };
    if (expectedMime[extension] === file.mimetype.toLowerCase()) {
      return cb(null, true);
    }
    cb(new Error('Use a matching JPEG, PNG, WebP, GIF, MP4, or WebM file. SVG and other formats are not supported.'));
  },
});

interface DatabaseSchema {
  admin: {
    username: string;
    passwordHash: string;
  };
  settings: {
    heroHeadline: string;
    heroSupportingText: string;
    heroImage: string;
    siteMedia?: Partial<Record<SiteMediaSlot, ManagedMediaReference>>;
    mediaMetadata?: Partial<Record<SiteMediaSlot, MediaPresentation>>;
    whatsappNumber: string;
    primaryCallNumber: string;
    secondaryCallNumber: string;
    address: string;
    timings: string;
    closedDay: string;
    instagramHandle: string;
    instagramUrl: string;
    privacyPolicy?: string;
    serviceablePinCodes?: string[];
    shippingCharge?: number;
    freeShippingThreshold?: number | null;
    shippingPolicy?: string;
    returnsPolicy?: string;
    pickupEnabled?: boolean;
    showVideosSection?: boolean;
    videosHeading?: string;
    videosSubtitle?: string;
    productVideos?: Array<{
      id: string;
      title: string;
      posterImage: string;
      videoUrl: string;
      displayOrder: number;
      isVisible: boolean;
      posterAlt?: string;
      posterObjectPosition?: string;
      autoPlay?: boolean;
      muted?: boolean;
      loop?: boolean;
    }>;
    showStorySection?: boolean;
    storyHeading?: string;
    storyDescription?: string;
    storyImage?: string;
    showPhotoEnquirySection?: boolean;
    photoEnquiryHeading?: string;
    photoEnquiryText?: string;
    photoEnquiryButtonText?: string;
    showVisitSection?: boolean;
    visitHeading?: string;
    visitShopPhoto?: string;
    visitDirectionsUrl?: string;
  };
  categories: Array<{
    id: string;
    name: string;
    slug: string;
    image: string;
    imageAlt?: string;
    imageObjectPosition?: string;
    isVisible: boolean;
    displayOrder: number;
  }>;
  products: Array<{
    id: string;
    name: string;
    slug: string;
    categoryId: string;
    description: string;
    price: number | null;
    salePrice?: number | null;
    isVisible: boolean;
    isHighlighted: boolean;
    image: string;
    imageAlt?: string;
    imageObjectPosition?: string;
    onlinePurchaseEnabled?: boolean;
    sellingUnit?: string;
    minimumQuantity?: number;
    quantityStep?: number;
    stockQuantity?: number;
    variants?: ProductVariant[];
    additionalImages?: string[];
    additionalImageMedia?: MediaPresentation[];
    taxRatePercent?: number;
  }>;
  orders?: StoreOrder[];
  processedWebhookEvents?: string[];
  paymentAttempts?: Array<{
    id: string;
    orderReference: string;
    providerOrderId: string;
    status: string;
    createdAt: string;
  }>;
  paymentEvents?: Array<{
    id: string;
    orderReference: string;
    eventType: string;
    providerPaymentId?: string;
    createdAt: string;
  }>;
}

let supabaseRevision = 0;
let supabaseStateDirty = false;
let supabaseRequestActive = false;

function getInitialDatabase(): DatabaseSchema {
  let passwordHash = '';
  if (!useSupabasePersistence()) {
    const initialPassword = process.env.ADMIN_INITIAL_PASSWORD;
    if (!initialPassword || initialPassword.length < 12 || JWT_SECRET.length < 32) {
      throw new Error('Set ADMIN_INITIAL_PASSWORD (12+ characters) and JWT_SECRET (32+ characters) before initializing a local database.');
    }
    const salt = bcrypt.genSaltSync(10);
    passwordHash = bcrypt.hashSync(initialPassword, salt);
  }

  return {
    admin: {
      username: useSupabasePersistence() ? '' : process.env.ADMIN_USERNAME?.trim() || 'admin',
      passwordHash,
    },
    settings: {
      heroHeadline: 'Little details. Beautiful celebrations.',
      heroSupportingText: 'Wedding essentials, divine shringaar and festive décor — all in one place.',
      heroImage: '/assets/images/hero_photography.jpg',
      whatsappNumber: '+91 98912 99770',
      primaryCallNumber: '+91 98912 99770',
      secondaryCallNumber: '+91 99117 62720',
      address: '11/6A, Central Market,\nNear Verma Watch, Tilak Nagar,\nNew Delhi – 110018',
      timings: '10:45 AM – 8:30 PM',
      closedDay: 'Wednesday',
      instagramHandle: '@krishnatracer',
      instagramUrl: 'https://instagram.com/krishnatracer',
      privacyPolicy: DEFAULT_PRIVACY_POLICY,
    },
    categories: [
      {
        id: 'cat-1',
        name: 'Wedding Essentials',
        slug: 'wedding-essentials',
        image: '/assets/images/cat_wedding.jpg',
        isVisible: true,
        displayOrder: 1,
      },
      {
        id: 'cat-2',
        name: 'Bhagwan Ji Shringaar',
        slug: 'bhagwan-ji-shringaar',
        image: '/assets/images/cat_shringaar.jpg',
        isVisible: true,
        displayOrder: 2,
      },
      {
        id: 'cat-3',
        name: 'Laces & Latkans',
        slug: 'laces-and-latkans',
        image: '/assets/images/prod_laces.jpg',
        isVisible: true,
        displayOrder: 3,
      },
      {
        id: 'cat-4',
        name: 'Festive Décor',
        slug: 'festive-decor',
        image: '/assets/images/prod_bandhanwar.jpg',
        isVisible: true,
        displayOrder: 4,
      },
      {
        id: 'cat-5',
        name: 'Art & Craft',
        slug: 'art-and-craft',
        image: '/assets/images/cat_craft.jpg',
        isVisible: true,
        displayOrder: 5,
      },
    ],
    products: [
      {
        id: 'prod-1',
        name: 'Wedding Thali',
        slug: 'wedding-thali',
        categoryId: 'cat-1',
        description: 'Decorative handcrafted thali with intricate pearl work, velvet base, and brass katoris for wedding ceremonies.',
        price: null,
        isVisible: true,
        isHighlighted: true,
        image: '/assets/images/prod_thali.jpg',
      },
      {
        id: 'prod-2',
        name: 'Designer Lace',
        slug: 'designer-lace',
        categoryId: 'cat-3',
        description: 'Heavy embroidered bridal zari border lace with intricate sequins, stones, and floral jaal work.',
        price: null,
        isVisible: true,
        isHighlighted: true,
        image: '/assets/images/prod_laces.jpg',
      },
      {
        id: 'prod-3',
        name: 'Pink Latkan Set',
        slug: 'pink-latkan-set',
        categoryId: 'cat-3',
        description: 'Artisanal hand-tied silk thread tassels and latkans with golden pearl jhumkis for lehengas and dupattas.',
        price: null,
        isVisible: true,
        isHighlighted: true,
        image: '/assets/images/prod_latkans.jpg',
      },
      {
        id: 'prod-4',
        name: 'Shringaar Dress',
        slug: 'shringaar-dress',
        categoryId: 'cat-2',
        description: 'Ornate deity poshaak with hand-stitched zardozi embroidery, peacock feather motif, and matching mukut.',
        price: null,
        isVisible: true,
        isHighlighted: true,
        image: '/assets/images/prod_shringaar.jpg',
      },
      {
        id: 'prod-5',
        name: 'Floral Bandhanwar',
        slug: 'floral-bandhanwar',
        categoryId: 'cat-4',
        description: 'Festive entrance toran embellished with brass bells, handcrafted pom-poms, and marigold accents.',
        price: null,
        isVisible: true,
        isHighlighted: true,
        image: '/assets/images/prod_bandhanwar.jpg',
      },
      {
        id: 'prod-6',
        name: 'Festive Diya & Lantern',
        slug: 'festive-diya-lantern',
        categoryId: 'cat-4',
        description: 'Antique finish brass lantern and ornate diya holder for festive home celebrations and mandir décor.',
        price: null,
        isVisible: true,
        isHighlighted: true,
        image: '/assets/images/prod_decor.jpg',
      },
      {
        id: 'prod-7',
        name: 'Decorative Buttons',
        slug: 'decorative-buttons',
        categoryId: 'cat-5',
        description: 'Royal heritage kundan-finish handcrafted buttons for sherwanis, blazers, and custom festive outfits.',
        price: null,
        isVisible: true,
        isHighlighted: false,
        image: '/assets/images/prod_buttons.jpg',
      },
    ],
  };
}

// Database helper functions with atomic local writes
function readLocalDatabase(): DatabaseSchema {
  if (!fs.existsSync(DB_FILE)) {
    const initial = getInitialDatabase();
    saveDb(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const stored = JSON.parse(raw) as DatabaseSchema;
    let migrated = false;
    if (!Array.isArray(stored.orders)) {
      stored.orders = [];
      migrated = true;
    }
    if (!Array.isArray(stored.processedWebhookEvents)) {
      stored.processedWebhookEvents = [];
      migrated = true;
    }
    if (!Array.isArray(stored.paymentAttempts)) {
      stored.paymentAttempts = [];
      migrated = true;
    }
    if (!Array.isArray(stored.paymentEvents)) {
      stored.paymentEvents = [];
      migrated = true;
    }
    for (const product of stored.products) {
      if (product.onlinePurchaseEnabled === undefined) { product.onlinePurchaseEnabled = false; migrated = true; }
      if (!product.sellingUnit) { product.sellingUnit = 'piece'; migrated = true; }
      if (!product.minimumQuantity) { product.minimumQuantity = 1; migrated = true; }
      if (!product.quantityStep) { product.quantityStep = 1; migrated = true; }
      if (!product.additionalImages) { product.additionalImages = []; migrated = true; }
    }
    if (migrated) saveDb(stored);
    return stored;
  } catch (err) {
    console.error('Error reading database, restoring defaults:', err);
    const initial = getInitialDatabase();
    saveDb(initial);
    return initial;
  }
}

function saveDb(data: DatabaseSchema): void {
  if (useSupabasePersistence()) {
    supabaseStateDirty = true;
    return;
  }
  const tempFile = `${DB_FILE}.tmp-${Date.now()}`;
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tempFile, DB_FILE);
}

// Initialize database
let db = useSupabasePersistence() ? getInitialDatabase() : readLocalDatabase();
supabaseStateDirty = false;

function loadDb(): DatabaseSchema {
  return useSupabasePersistence() ? db : readLocalDatabase();
}

function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, '');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  const allowedAdminEmails = (process.env.SUPABASE_ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (!url || !serviceRoleKey || !anonKey || allowedAdminEmails.length === 0) {
    throw new Error('Supabase persistence requires SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_ADMIN_EMAILS.');
  }
  return { url, serviceRoleKey, anonKey, allowedAdminEmails };
}

async function loadSupabaseState(): Promise<{ revision: number; state: DatabaseSchema }> {
  const config = getSupabaseConfig();
  const response = await fetch(
    `${config.url}/rest/v1/store_state?select=revision,state_data&id=eq.primary`,
    {
      headers: {
        apikey: config.serviceRoleKey,
        Authorization: `Bearer ${config.serviceRoleKey}`,
      },
    },
  );
  if (!response.ok) throw new Error(`Supabase state read failed (${response.status}).`);
  const [record] = await response.json() as Array<{ revision: number; state_data: DatabaseSchema }>;
  if (!record || !record.state_data || !Array.isArray(record.state_data.products) || !Array.isArray(record.state_data.categories)) {
    throw new Error('Supabase store state is missing or invalid; apply the migration and import the catalog.');
  }
  return {
    revision: Number(record.revision),
    state: {
      ...record.state_data,
      orders: record.state_data.orders || [],
      processedWebhookEvents: record.state_data.processedWebhookEvents || [],
      paymentAttempts: record.state_data.paymentAttempts || [],
      paymentEvents: record.state_data.paymentEvents || [],
    },
  };
}

async function persistSupabaseState(): Promise<void> {
  if (!supabaseStateDirty) return;
  const config = getSupabaseConfig();
  const response = await fetch(`${config.url}/rest/v1/rpc/save_store_state`, {
    method: 'POST',
    headers: {
      apikey: config.serviceRoleKey,
      Authorization: `Bearer ${config.serviceRoleKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_expected_revision: supabaseRevision, p_next_state: db }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Supabase state write failed (${response.status}): ${detail.slice(0, 300)}`);
  }
  supabaseRevision = Number(await response.json());
  supabaseStateDirty = false;
}

const CASHFREE_API_VERSION = '2026-01-01';
const ORDER_HOLD_MS = 20 * 60 * 1000;

function getCashfreeConfig() {
  const configuredMode = process.env.CASHFREE_MODE;
  const validMode = !configuredMode || configuredMode === 'sandbox' || configuredMode === 'production';
  const mode = configuredMode === 'production' ? 'production' : 'sandbox';
  const publicBaseUrl = process.env.PUBLIC_BASE_URL?.replace(/\/+$/, '');
  const credentialsPresent = Boolean(
    process.env.CASHFREE_CLIENT_ID?.trim() &&
    process.env.CASHFREE_CLIENT_SECRET?.trim() &&
    publicBaseUrl &&
    (publicBaseUrl.startsWith('https://') ||
      (mode === 'sandbox' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(publicBaseUrl)))
  );
  const secureAdminAuth = useSupabasePersistence()
    ? Boolean(
      process.env.SUPABASE_URL &&
      process.env.SUPABASE_ANON_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY &&
      process.env.SUPABASE_ADMIN_EMAILS?.trim()
    )
    : JWT_SECRET.length >= 32;
  const liveModeApproved = mode !== 'production' ||
    (process.env.CASHFREE_LIVE_ENABLED === 'true' &&
      process.env.CASHFREE_LIVE_CHECKLIST_COMPLETED === 'true' &&
      secureAdminAuth);
  const credentialsConfigured = validMode && credentialsPresent && liveModeApproved;
  return {
    mode,
    publicBaseUrl,
    credentialsPresent,
    credentialsConfigured,
    apiBase: mode === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg',
  };
}

async function cashfreeRequest<T>(route: string, init: RequestInit = {}): Promise<T> {
  const config = getCashfreeConfig();
  if (!config.credentialsConfigured) {
    throw new Error('Cashfree server credentials or a secure public base URL are not configured.');
  }
  const response = await fetch(`${config.apiBase}${route}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'x-client-id': process.env.CASHFREE_CLIENT_ID!,
      'x-client-secret': process.env.CASHFREE_CLIENT_SECRET!,
      'x-api-version': CASHFREE_API_VERSION,
      ...init.headers,
    },
  });
  if (!response.ok) {
    console.error(`Cashfree request failed with HTTP ${response.status}`);
    throw new Error(`Payment provider request failed (${response.status}).`);
  }
  return response.json() as Promise<T>;
}

interface CashfreeOrderResponse {
  order_id: string;
  order_amount: number;
  order_currency: string;
  order_status: string;
  payment_session_id?: string;
}

function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

function getProductVariant(product: DatabaseSchema['products'][number], variantId?: string) {
  if (!product.variants?.length) {
    return variantId ? null : {
      label: undefined,
      regularPrice: product.price ?? 0,
      salePrice: product.salePrice,
      stock: product.stockQuantity ?? 0,
      image: product.image,
    };
  }
  return product.variants.find((variant) => variant.id === variantId)
    ? {
        label: product.variants.find((variant) => variant.id === variantId)!.label,
        regularPrice: product.variants.find((variant) => variant.id === variantId)!.price,
        salePrice: product.variants.find((variant) => variant.id === variantId)!.salePrice,
        stock: product.variants.find((variant) => variant.id === variantId)!.stockQuantity,
        image: product.variants.find((variant) => variant.id === variantId)!.image || product.image,
      }
    : null;
}

function getSalePrice(regularPrice: number, salePrice?: number | null): number {
  return Number.isFinite(salePrice) && Number(salePrice) > 0 && Number(salePrice) < regularPrice
    ? Number(salePrice)
    : regularPrice;
}

function isOnlineProductConfigured(product: DatabaseSchema['products'][number]): boolean {
  const validNumber = (value: number | undefined) => Number.isFinite(value) && (value ?? 0) > 0;
  const stockIsValid = (value: number | undefined) => Number.isFinite(value) && (value ?? -1) >= 0;
  const validSale = (salePrice: number | null | undefined, regularPrice: number) =>
    salePrice == null || (Number.isFinite(salePrice) && salePrice > 0 && salePrice < regularPrice);
  return Boolean(
    product.onlinePurchaseEnabled &&
    product.sellingUnit?.trim() &&
    validNumber(product.minimumQuantity) &&
    validNumber(product.quantityStep) &&
    stockIsValid(product.stockQuantity) &&
    (product.taxRatePercent === undefined || (Number.isFinite(product.taxRatePercent) && product.taxRatePercent >= 0 && product.taxRatePercent <= 100)) &&
    (product.variants?.length
      ? product.variants.every((variant) => variant.id && variant.label.trim() && validNumber(variant.price) && validSale(variant.salePrice, variant.price) && stockIsValid(variant.stockQuantity))
      : validNumber(product.price ?? undefined) && validSale(product.salePrice, product.price ?? 0))
  );
}

function normalizeProductVariants(value: unknown, requirePrices: boolean): ProductVariant[] | null {
  if (!Array.isArray(value)) return null;
  const variants: ProductVariant[] = [];
  for (const candidate of value) {
    if (!candidate || typeof candidate !== 'object') return null;
    const option = candidate as Record<string, unknown>;
    if (
      typeof option.id !== 'string' || !option.id.trim() ||
      typeof option.label !== 'string' || !option.label.trim() ||
      !Number.isFinite(Number(option.price)) || Number(option.price) < 0 ||
      (requirePrices && Number(option.price) <= 0) ||
      !Number.isFinite(Number(option.stockQuantity)) || Number(option.stockQuantity) < 0 ||
      (option.salePrice != null && (!Number.isFinite(Number(option.salePrice)) || Number(option.salePrice) <= 0 || Number(option.salePrice) >= Number(option.price))) ||
      (option.image !== undefined && typeof option.image !== 'string') ||
      (option.imageAlt !== undefined && typeof option.imageAlt !== 'string') ||
      (option.imageObjectPosition !== undefined &&
        (typeof option.imageObjectPosition !== 'string' || !isValidMediaObjectPosition(option.imageObjectPosition)))
    ) return null;
    variants.push({
      id: option.id.trim(),
      label: option.label.trim(),
      price: Number(option.price),
      salePrice: option.salePrice == null || option.salePrice === '' ? undefined : Number(option.salePrice),
      stockQuantity: Number(option.stockQuantity),
      image: typeof option.image === 'string' ? option.image : undefined,
      imageAlt: typeof option.imageAlt === 'string' ? option.imageAlt.slice(0, 300) : undefined,
      imageObjectPosition: typeof option.imageObjectPosition === 'string' && isValidMediaObjectPosition(option.imageObjectPosition)
        ? option.imageObjectPosition
        : undefined,
    });
  }
  return new Set(variants.map((variant) => variant.id)).size === variants.length ? variants : null;
}

function reservedQuantity(productId: string, variantId?: string, exceptReference?: string): number {
  return (db.orders || []).reduce((reserved, order) => {
    if (order.reference !== exceptReference && order.inventoryReserved && new Date(order.orderExpiryTime).getTime() > Date.now()) {
      const items = order.items || [{
        productId: order.productId,
        variantId: order.variantId,
        quantity: order.item.quantity,
      }];
      return reserved + items
        .filter((item) => item.productId === productId && item.variantId === variantId)
        .reduce((sum, item) => sum + item.quantity, 0);
    }
    return reserved;
  }, 0);
}

function hasActiveInventoryReservation(productId?: string): boolean {
  const now = Date.now();
  return (db.orders || []).some((order) =>
    order.inventoryReserved &&
    new Date(order.orderExpiryTime).getTime() > now &&
    (!productId || order.productId === productId || order.items?.some((item) => item.productId === productId))
  );
}

function releaseOrderReservation(order: StoreOrder, nextStatus: PaymentStatus): void {
  if (!order.inventoryReserved) return;
  order.inventoryReserved = false;
  order.paymentStatus = nextStatus;
  order.updatedAt = new Date().toISOString();
}

function finalisePaidOrder(order: StoreOrder, providerOrder: CashfreeOrderResponse): void {
  if (
    providerOrder.order_id !== order.providerOrderId ||
    providerOrder.order_status !== 'PAID' ||
    providerOrder.order_currency !== 'INR' ||
    Math.abs(providerOrder.order_amount - order.total) > 0.01
  ) {
    throw new Error('Payment provider order does not match the stored order amount.');
  }
  if (order.paymentStatus === 'PAID') return;

  const items = order.items || [{
    productId: order.productId,
    variantId: order.variantId,
    quantity: order.item.quantity,
  }];
  for (const orderItem of items) {
    const product = db.products.find((item) => item.id === orderItem.productId);
    const variant = orderItem.variantId ? product?.variants?.find((item) => item.id === orderItem.variantId) : undefined;
    const stock = orderItem.variantId ? variant?.stockQuantity : product?.stockQuantity;
    const availableAfterOtherReservations = product
      ? (stock ?? 0) - reservedQuantity(orderItem.productId, orderItem.variantId, order.reference)
      : 0;
    if (order.inventoryReserved && product && (!orderItem.variantId || variant) && availableAfterOtherReservations >= orderItem.quantity) {
      if (variant) variant.stockQuantity -= orderItem.quantity;
      else product.stockQuantity = (product.stockQuantity ?? 0) - orderItem.quantity;
    } else {
      order.inventoryException = 'Payment verified without a valid stock reservation. Contact the customer before fulfilment.';
    }
  }
  order.inventoryReserved = false;
  order.paymentStatus = 'PAID';
  order.updatedAt = new Date().toISOString();
  saveDb(db);
}

async function refreshProviderOrder(order: StoreOrder): Promise<void> {
  if (!order.providerOrderId || !order.inventoryReserved) return;
  const reference = order.reference;
  const providerOrder = await cashfreeRequest<CashfreeOrderResponse>(
    `/orders/${encodeURIComponent(order.providerOrderId)}`
  );
  db = loadDb();
  const storedOrder = db.orders!.find((candidate) => candidate.reference === reference);
  if (!storedOrder || !storedOrder.inventoryReserved) return;
  if (providerOrder.order_status === 'PAID') {
    finalisePaidOrder(storedOrder, providerOrder);
  } else if (
    ['EXPIRED', 'TERMINATED', 'CANCELLED'].includes(providerOrder.order_status) &&
    Date.now() >= new Date(storedOrder.orderExpiryTime).getTime()
  ) {
    releaseOrderReservation(storedOrder, 'CANCELLED');
    saveDb(db);
  }
}

function isValidDeliveryAddress(address: DeliveryAddress): boolean {
  return Boolean(
    address &&
    typeof address.fullName === 'string' && address.fullName.trim().length >= 2 &&
    typeof address.mobile === 'string' && address.mobile.replace(/\D/g, '').length >= 10 && address.mobile.replace(/\D/g, '').length <= 13 &&
    (!address.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.email)) &&
    typeof address.address === 'string' && address.address.trim().length >= 5 &&
    typeof address.pinCode === 'string' && isValidIndianPinCode(address.pinCode) &&
    typeof address.city === 'string' && address.city.trim().length >= 2 &&
    typeof address.state === 'string' && address.state.trim().length >= 2
  );
}

function publicOrder(order: StoreOrder) {
  const {
    statusTokenHash: _statusTokenHash,
    idempotencyKey: _idempotencyKey,
    customerUserId: _customerUserId,
    productId: _productId,
    variantId: _variantId,
    providerOrderId: _providerOrderId,
    paymentSessionId: _paymentSessionId,
    inventoryReserved: _inventoryReserved,
    orderExpiryTime: _orderExpiryTime,
    ...safeOrder
  } = order;
  return safeOrder;
}

function safeWebsiteSettings(): Record<string, unknown> {
  const settings: Record<string, unknown> = { ...db.settings };
  for (const key of Object.keys(settings)) {
    if (/(cashfree|secret|private|api.?key|payment.*key)/i.test(key)) delete settings[key];
  }
  return settings;
}

// Express app
const app = express();

let supabaseRequestTail = Promise.resolve();
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  if (!useSupabasePersistence()) {
    next();
    return;
  }

  const previous = supabaseRequestTail;
  let releaseLock!: () => void;
  supabaseRequestTail = new Promise<void>((resolve) => {
    releaseLock = resolve;
  });
  void previous.then(async () => {
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      supabaseRequestActive = false;
      releaseLock();
    };
    try {
      const snapshot = await loadSupabaseState();
      db = snapshot.state;
      supabaseRevision = snapshot.revision;
      supabaseStateDirty = false;
      supabaseRequestActive = true;
      res.once('finish', release);
      res.once('close', release);

      const sendJson = res.json.bind(res);
      res.json = ((body: unknown) => {
        void persistSupabaseState()
          .then(() => sendJson(body))
          .catch((error: unknown) => {
            console.error('Supabase store state could not be persisted:', error);
            res.status(503);
            sendJson({ error: 'Store data could not be saved. Please retry.' });
          });
        return res;
      }) as Response['json'];
      next();
    } catch (error) {
      release();
      console.error('Supabase store state could not be loaded:', error);
      res.status(503).json({ error: 'Store data is temporarily unavailable.' });
    }
  });
});

app.post('/api/webhooks/cashfree', express.raw({ type: 'application/json' }), async (req: Request, res: Response) => {
  const secret = process.env.CASHFREE_CLIENT_SECRET;
  const signature = req.header('x-webhook-signature');
  const timestamp = req.header('x-webhook-timestamp');
  if (!secret || !signature || !timestamp || !Buffer.isBuffer(req.body)) {
    res.status(400).json({ error: 'Invalid webhook request.' });
    return;
  }

  const rawBody = req.body as Buffer;
  const expected = crypto.createHmac('sha256', secret).update(timestamp + rawBody.toString('utf8')).digest('base64');
  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(signature);
  if (expectedBuffer.length !== receivedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, receivedBuffer)) {
    res.status(401).json({ error: 'Invalid webhook signature.' });
    return;
  }

  let event: any;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    res.status(400).json({ error: 'Invalid webhook payload.' });
    return;
  }
  const eventHash = crypto.createHash('sha256').update(rawBody).digest('hex');
  db = loadDb();
  if (
    db.processedWebhookEvents!.includes(eventHash) ||
    db.paymentEvents!.some((paymentEvent) => paymentEvent.id === eventHash)
  ) {
    res.json({ received: true, duplicate: true });
    return;
  }

  const providerOrderId = event?.data?.order?.order_id;
  let order = db.orders!.find((candidate) => candidate.providerOrderId === providerOrderId);
  const paymentStatus = event?.data?.payment?.payment_status;
  const orderReference = order?.reference;
  const latestAttempt = orderReference
    ? [...db.paymentAttempts!].reverse().find((attempt) => attempt.orderReference === orderReference)
    : undefined;
  if (latestAttempt && typeof paymentStatus === 'string') {
    latestAttempt.status = `provider_${paymentStatus.toLowerCase()}`.slice(0, 100);
  }
  db.paymentEvents!.push({
    id: eventHash,
    orderReference: order?.reference || '',
    eventType: String(event?.type || event?.data?.payment?.payment_status || 'unknown').slice(0, 100),
    providerPaymentId: event?.data?.payment?.cf_payment_id
      ? String(event.data.payment.cf_payment_id).slice(0, 100)
      : undefined,
    createdAt: new Date().toISOString(),
  });
  if (order && event?.data?.payment?.payment_status === 'SUCCESS') {
    try {
      const verified = await cashfreeRequest<CashfreeOrderResponse>(
        `/orders/${encodeURIComponent(order.providerOrderId!)}`
      );
      db = loadDb();
      order = db.orders!.find((candidate) => candidate.providerOrderId === providerOrderId);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      finalisePaidOrder(order, verified);
      order.paymentReference = String(event.data.payment.cf_payment_id || order.paymentReference || '');
    } catch (error) {
      console.error('Cashfree payment verification failed for an order.');
      res.status(503).json({ error: 'Payment verification is temporarily unavailable.' });
      return;
    }
  } else if (order && event?.data?.payment?.payment_status === 'FAILED') {
    releaseOrderReservation(order, 'FAILED');
  } else if (order && event?.data?.refund?.refund_status) {
    const refundStatus = String(event.data.refund.refund_status).toUpperCase();
    if (refundStatus === 'SUCCESS') {
      const amount = Number(event.data.refund.refund_amount || 0);
      order.refundAmount = roundMoney((order.refundAmount || 0) + amount);
      order.paymentStatus = order.refundAmount >= order.total ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
      order.updatedAt = new Date().toISOString();
    }
  }
  db.processedWebhookEvents!.push(eventHash);
  saveDb(db);
  res.json({ received: true });
});

app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());

// Static uploads and assets
app.use('/uploads', express.static(UPLOADS_DIR));
app.use('/assets', express.static(path.join(__dirname, 'public', 'assets')));

// Authentication middleware
async function getSupabaseAdmin(
  token: string,
  config: ReturnType<typeof getSupabaseConfig>,
): Promise<{ username: string; role: 'admin' } | null> {
  const response = await fetch(`${config.url}/auth/v1/user`, {
    headers: { apikey: config.anonKey, Authorization: `Bearer ${token}` },
  });
  if (!response.ok) return null;
  const user = await response.json() as {
    email?: string;
    app_metadata?: { role?: string };
  };
  const email = user.email?.trim().toLowerCase();
  if (!email || (!config.allowedAdminEmails.includes(email) && user.app_metadata?.role !== 'admin')) return null;
  return { username: email, role: 'admin' };
}

function setSupabaseSessionCookies(
  res: Response,
  session: { access_token: string; refresh_token: string; expires_in?: number },
): void {
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production' || process.env.VERCEL === '1',
    path: '/',
  };
  res.cookie('auth_token', session.access_token, {
    ...cookieOptions,
    maxAge: Math.max(60, session.expires_in || 3600) * 1000,
  });
  res.cookie('auth_refresh', session.refresh_token, {
    ...cookieOptions,
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

interface SupabaseCustomerSession {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
}

function setCustomerSessionCookies(res: Response, session: SupabaseCustomerSession): void {
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production' || process.env.VERCEL === '1',
    path: '/',
  };
  res.cookie('customer_access_token', session.access_token, {
    ...cookieOptions,
    maxAge: Math.max(60, session.expires_in || 3600) * 1000,
  });
  res.cookie('customer_refresh_token', session.refresh_token, {
    ...cookieOptions,
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

function clearCustomerSessionCookies(res: Response): void {
  const options = {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production' || process.env.VERCEL === '1',
    path: '/',
  };
  res.clearCookie('customer_access_token', options);
  res.clearCookie('customer_refresh_token', options);
}

async function getSupabaseCustomer(
  token: string,
  config: ReturnType<typeof getSupabaseConfig>,
): Promise<CustomerIdentity | null> {
  const response = await fetch(`${config.url}/auth/v1/user`, {
    headers: { apikey: config.anonKey, Authorization: `Bearer ${token}` },
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error(`Supabase customer verification failed (${response.status}).`);
  const user = await response.json() as {
    id?: string;
    email?: string;
    email_confirmed_at?: string | null;
    confirmed_at?: string | null;
  };
  const email = user.email?.trim().toLowerCase();
  if (!user.id || !email || !(user.email_confirmed_at || user.confirmed_at)) return null;
  return { id: user.id, email };
}

async function getAuthenticatedCustomer(
  req: Request,
  res: Response,
): Promise<CustomerIdentity | null> {
  const config = getSupabaseConfig();
  const accessToken = req.cookies?.customer_access_token;
  if (accessToken) {
    const identity = await getSupabaseCustomer(accessToken, config);
    if (identity) return identity;
  }

  const refreshToken = req.cookies?.customer_refresh_token;
  if (!refreshToken) return null;
  const response = await fetch(`${config.url}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: { apikey: config.anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!response.ok) {
    clearCustomerSessionCookies(res);
    return null;
  }
  const session = await response.json() as SupabaseCustomerSession;
  const identity = await getSupabaseCustomer(session.access_token, config);
  if (!identity) {
    clearCustomerSessionCookies(res);
    return null;
  }
  setCustomerSessionCookies(res, session);
  return identity;
}

type EnvironmentAdminConfig =
  | { status: 'disabled' }
  | { status: 'invalid' }
  | { status: 'configured'; username: string; password: string };

function getEnvironmentAdminConfig(): EnvironmentAdminConfig {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return { status: 'disabled' };

  const username = process.env.ADMIN_USERNAME?.trim();
  if (
    !username ||
    username.length > 128 ||
    password.length < 12 ||
    password.length > 128 ||
    JWT_SECRET.length < 32
  ) {
    return { status: 'invalid' };
  }
  return { status: 'configured', username, password };
}

function matchesSecret(value: string, expected: string): boolean {
  const valueHash = crypto.createHash('sha256').update(value).digest();
  const expectedHash = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(valueHash, expectedHash);
}

function getEnvironmentAdminFromRequest(req: Request): { username: string; role: 'admin' } | null {
  const config = getEnvironmentAdminConfig();
  const token = req.cookies?.environment_admin_token;
  if (config.status !== 'configured' || !token) return null;

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (
      typeof decoded === 'object' &&
      decoded !== null &&
      decoded.authMethod === 'environment' &&
      typeof decoded.username === 'string' &&
      matchesSecret(decoded.username.toLowerCase(), config.username.toLowerCase())
    ) {
      return { username: config.username, role: 'admin' };
    }
  } catch {
    return null;
  }
  return null;
}

async function getAuthenticatedSupabaseAdmin(
  req: Request,
  res: Response,
): Promise<{ username: string; role: 'admin' } | null> {
  const config = getSupabaseConfig();
  const token = req.cookies?.auth_token || req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (token) {
    const identity = await getSupabaseAdmin(token, config);
    if (identity) return identity;
  }
  const refreshToken = req.cookies?.auth_refresh;
  if (!refreshToken) return null;

  const refreshResponse = await fetch(`${config.url}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: { apikey: config.anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!refreshResponse.ok) return null;
  const session = await refreshResponse.json() as {
    access_token: string;
    refresh_token: string;
    expires_in?: number;
  };
  const identity = await getSupabaseAdmin(session.access_token, config);
  if (!identity) return null;
  setSupabaseSessionCookies(res, session);
  return identity;
}

function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  const environmentAdminConfig = getEnvironmentAdminConfig();
  if (environmentAdminConfig.status !== 'disabled') {
    if (environmentAdminConfig.status === 'invalid') {
      res.status(503).json({ error: 'Environment administrator sign-in is misconfigured.' });
      return;
    }
    const identity = getEnvironmentAdminFromRequest(req);
    if (!identity) {
      res.status(401).json({ error: 'Unauthorized: Administrator sign-in required.' });
      return;
    }
    res.locals.user = identity;
    next();
    return;
  }

  if (useSupabasePersistence()) {
    void getAuthenticatedSupabaseAdmin(req, res)
      .then((identity) => {
        if (!identity) {
          res.status(401).json({ error: 'Unauthorized: Administrator sign-in required.' });
          return;
        }
        res.locals.user = identity;
        next();
      })
      .catch((error: unknown) => {
        console.error('Supabase administrator authorization failed:', error);
        res.status(503).json({ error: 'Administrator authorization is temporarily unavailable.' });
      });
    return;
  }

  if (JWT_SECRET.length < 32) {
    res.status(503).json({ error: 'Set a strong JWT_SECRET to use local administrator authentication.' });
    return;
  }
  const token = req.cookies?.auth_token || req.headers.authorization?.replace('Bearer ', '');
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Authentication required' });
    return;
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { username: string };
    if (decoded && decoded.username === db.admin?.username) {
      return next();
    }
    res.status(401).json({ error: 'Unauthorized: Invalid token' });
  } catch {
    res.status(401).json({ error: 'Unauthorized: Session expired or invalid' });
  }
}

// --- Auth Routes ---
app.post('/api/auth/password-recovery', async (req: Request, res: Response) => {
  if (getEnvironmentAdminConfig().status !== 'disabled') {
    res.status(503).json({ error: 'Environment administrator passwords are managed in deployment settings.' });
    return;
  }
  if (!useSupabasePersistence()) {
    res.status(503).json({ error: 'Password recovery is not available for local administrator accounts.' });
    return;
  }

  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Enter a valid administrator email address.' });
    return;
  }

  try {
    const config = getSupabaseConfig();
    const baseUrl = process.env.PUBLIC_BASE_URL;
    if (!baseUrl) {
      res.status(503).json({ error: 'Password recovery is not configured for this website.' });
      return;
    }
    const redirectUrl = new URL('/admin/reset-password', baseUrl);
    if (process.env.VERCEL === '1' && redirectUrl.protocol !== 'https:') {
      res.status(503).json({ error: 'Password recovery requires a secure website URL.' });
      return;
    }

    const response = await fetch(`${config.url}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectUrl.toString())}`, {
      method: 'POST',
      headers: { apikey: config.anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    if (!response.ok) {
      console.error(`Supabase password recovery returned ${response.status}.`);
      if (response.status === 429) {
        res.status(429).json({ error: 'Too many reset requests. Please wait before requesting another email.' });
        return;
      }
      res.status(503).json({ error: 'Could not send a reset email right now. Please try again later.' });
      return;
    }
    res.json({ success: true });
  } catch (error) {
    console.error('Supabase password recovery request failed:', error);
    res.status(503).json({ error: 'Password recovery is temporarily unavailable.' });
  }
});

app.post('/api/auth/password-reset', async (req: Request, res: Response) => {
  if (getEnvironmentAdminConfig().status !== 'disabled') {
    res.status(503).json({ error: 'Environment administrator passwords are managed in deployment settings.' });
    return;
  }
  if (!useSupabasePersistence()) {
    res.status(503).json({ error: 'Password reset is not available for local administrator accounts.' });
    return;
  }

  const accessToken = typeof req.body?.accessToken === 'string' ? req.body.accessToken : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!accessToken || accessToken.length > 8192 || password.length < 12 || password.length > 128) {
    res.status(400).json({ error: 'Use a valid reset link and a password between 12 and 128 characters.' });
    return;
  }

  try {
    const config = getSupabaseConfig();
    const identity = await getSupabaseAdmin(accessToken, config);
    if (!identity) {
      res.status(401).json({ error: 'This reset link is invalid or expired. Request a new reset email.' });
      return;
    }

    const response = await fetch(`${config.url}/auth/v1/user`, {
      method: 'PUT',
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ password }),
    });
    if (!response.ok) {
      console.error(`Supabase password update returned ${response.status}.`);
      res.status(400).json({ error: 'Could not update the password. Request a new reset email and try again.' });
      return;
    }
    res.json({ success: true });
  } catch (error) {
    console.error('Supabase password update failed:', error);
    res.status(503).json({ error: 'Password reset is temporarily unavailable.' });
  }
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  const { username, password } = req.body;
  if (!username || !password) {
    res.status(400).json({ error: 'Email/username and password are required.' });
    return;
  }

  const environmentAdminConfig = getEnvironmentAdminConfig();
  if (environmentAdminConfig.status !== 'disabled') {
    if (environmentAdminConfig.status === 'invalid') {
      res.status(503).json({ error: 'Environment administrator sign-in is misconfigured.' });
      return;
    }
    if (
      typeof username !== 'string' ||
      typeof password !== 'string' ||
      !matchesSecret(username.trim().toLowerCase(), environmentAdminConfig.username.toLowerCase()) ||
      !matchesSecret(password, environmentAdminConfig.password)
    ) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = jwt.sign(
      { username: environmentAdminConfig.username, authMethod: 'environment' },
      JWT_SECRET,
      { expiresIn: '7d' },
    );
    res.cookie('environment_admin_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production' || process.env.VERCEL === '1',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.json({
      success: true,
      user: { username: environmentAdminConfig.username, role: 'admin' },
    });
    return;
  }

  if (useSupabasePersistence()) {
    try {
      const config = getSupabaseConfig();
      const response = await fetch(`${config.url}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: config.anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: String(username).trim(), password: String(password) }),
      });
      if (!response.ok) {
        res.status(401).json({ error: 'Invalid administrator email or password.' });
        return;
      }
      const session = await response.json() as {
        access_token: string;
        refresh_token: string;
        expires_in?: number;
        user?: { email?: string; app_metadata?: { role?: string } };
      };
      const identity = await getSupabaseAdmin(session.access_token, config);
      if (!identity) {
        await fetch(`${config.url}/auth/v1/logout`, {
          method: 'POST',
          headers: { apikey: config.anonKey, Authorization: `Bearer ${session.access_token}` },
        });
        res.status(403).json({ error: 'This account is not authorized to administer the store.' });
        return;
      }
      setSupabaseSessionCookies(res, session);
      res.json({ success: true, user: identity });
    } catch (error) {
      console.error('Supabase administrator login failed:', error);
      res.status(503).json({ error: 'Administrator sign-in is temporarily unavailable.' });
    }
    return;
  }

  if (JWT_SECRET.length < 32) {
    res.status(503).json({ error: 'Set a strong JWT_SECRET to use local administrator authentication.' });
    return;
  }

  // Refresh db
  db = loadDb();

  const isUserMatch = String(username).trim().toLowerCase() === db.admin?.username.toLowerCase();
  const isPassMatch = isUserMatch && db.admin && bcrypt.compareSync(password, db.admin.passwordHash);

  if (!isPassMatch) {
    res.status(401).json({ error: 'Invalid username or password' });
    return;
  }

  const token = jwt.sign({ username: db.admin!.username }, JWT_SECRET, { expiresIn: '7d' });

  res.cookie('auth_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.json({
    success: true,
    token,
    user: {
      username: db.admin!.username,
      role: 'admin',
    },
  });
});

app.post('/api/auth/logout', async (req: Request, res: Response) => {
  if (useSupabasePersistence() && getEnvironmentAdminConfig().status === 'disabled') {
    const config = getSupabaseConfig();
    const token = req.cookies?.auth_token;
    if (token) {
      try {
        const response = await fetch(`${config.url}/auth/v1/logout`, {
          method: 'POST',
          headers: { apikey: config.anonKey, Authorization: `Bearer ${token}` },
        });
        if (!response.ok && response.status !== 401) {
          console.error(`Supabase logout returned ${response.status}.`);
        }
      } catch (error) {
        console.error('Supabase logout request failed:', error);
      }
    }
  }
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production' || process.env.VERCEL === '1',
    path: '/',
  };
  res.clearCookie('auth_token', cookieOptions);
  res.clearCookie('auth_refresh', cookieOptions);
  res.clearCookie('environment_admin_token', cookieOptions);
  res.json({ success: true, message: 'Logged out successfully' });
});

app.get('/api/auth/me', async (req: Request, res: Response) => {
  const environmentAdminConfig = getEnvironmentAdminConfig();
  if (environmentAdminConfig.status !== 'disabled') {
    if (environmentAdminConfig.status === 'invalid') {
      res.status(503).json({ authenticated: false, error: 'Environment administrator sign-in is misconfigured.' });
      return;
    }
    const user = getEnvironmentAdminFromRequest(req);
    if (!user) {
      res.status(401).json({ authenticated: false });
      return;
    }
    res.json({ authenticated: true, user });
    return;
  }

  if (useSupabasePersistence()) {
    try {
      const user = await getAuthenticatedSupabaseAdmin(req, res);
      if (!user) {
        res.status(401).json({ authenticated: false });
        return;
      }
      res.json({ authenticated: true, user });
    } catch (error) {
      console.error('Supabase administrator session check failed:', error);
      res.status(503).json({ authenticated: false, error: 'Administrator session check is unavailable.' });
    }
    return;
  }
  if (JWT_SECRET.length < 32) {
    res.status(503).json({ authenticated: false, error: 'Local administrator authentication is not configured.' });
    return;
  }
  const token = req.cookies?.auth_token || req.headers.authorization?.replace('Bearer ', '');
  if (!token) {
    res.status(401).json({ authenticated: false });
    return;
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { username: string };
    db = loadDb();
    if (decoded && decoded.username === db.admin?.username) {
      res.json({
        authenticated: true,
        user: {
          username: db.admin!.username,
          role: 'admin',
        },
      });
      return;
    }
    res.status(401).json({ authenticated: false });
  } catch {
    res.status(401).json({ authenticated: false });
  }
});

app.post('/api/customer/auth/otp', async (req: Request, res: Response) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  try {
    const config = getSupabaseConfig();
    const response = await fetch(`${config.url}/auth/v1/otp`, {
      method: 'POST',
      headers: { apikey: config.anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, create_user: true }),
    });
    if (!response.ok) {
      res.status(response.status === 429 ? 429 : 503).json({
        error: 'The email code could not be sent right now. Please try again later.',
      });
      return;
    }
    res.json({ message: 'If this address can receive sign-in mail, a code has been sent.' });
  } catch {
    console.error('Supabase customer OTP request is unavailable.');
    res.status(503).json({ error: 'Customer email sign-in is temporarily unavailable.' });
  }
});

app.post('/api/customer/auth/verify', async (req: Request, res: Response) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  if (
    email.length > 320 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !isValidCustomerOtp(token)
  ) {
    res.status(400).json({ error: 'Enter a valid email and 8-digit code.' });
    return;
  }
  try {
    const config = getSupabaseConfig();
    const response = await fetch(`${config.url}/auth/v1/verify`, {
      ...createSupabaseOtpVerificationRequest(email, token, config.anonKey),
    });
    if (!response.ok) {
      res.status(401).json({ error: 'The email code is invalid or expired.' });
      return;
    }
    const session = await response.json() as SupabaseCustomerSession;
    if (!session.access_token || !session.refresh_token) {
      res.status(503).json({ error: 'Customer sign-in could not be completed. Please request a new code.' });
      return;
    }
    const identity = await getSupabaseCustomer(session.access_token, config);
    if (!identity || identity.email !== email) {
      res.status(401).json({ error: 'The email code is invalid or expired.' });
      return;
    }
    setCustomerSessionCookies(res, session);
    res.json({ user: identity });
  } catch {
    console.error('Supabase customer code verification failed.');
    res.status(503).json({ error: 'Customer sign-in is temporarily unavailable.' });
  }
});

app.get('/api/customer/auth/me', async (req: Request, res: Response) => {
  try {
    const user = await getAuthenticatedCustomer(req, res);
    if (!user) {
      res.status(401).json({ authenticated: false });
      return;
    }
    res.json({ authenticated: true, user });
  } catch {
    console.error('Supabase customer session check failed.');
    res.status(503).json({ authenticated: false, error: 'Customer session check is unavailable.' });
  }
});

app.get('/api/customer/auth/google/config', async (_req: Request, res: Response) => {
  try {
    const config = getSupabaseConfig();
    const response = await fetch(`${config.url}/auth/v1/settings`, {
      headers: { apikey: config.anonKey },
    });
    if (!response.ok) {
      console.error(`Supabase Google provider status request failed (${response.status}).`);
      res.status(503).json({ error: 'Google sign-in configuration is temporarily unavailable.' });
      return;
    }
    const settings = await response.json() as { external?: { google?: unknown } };
    res.set('Cache-Control', 'no-store').json({
      supabaseUrl: config.url,
      anonKey: config.anonKey,
      googleEnabled: settings.external?.google === true,
    });
  } catch {
    console.error('Supabase Google provider status request failed.');
    res.status(503).json({ error: 'Google sign-in configuration is temporarily unavailable.' });
  }
});

app.post('/api/customer/auth/google/session', async (req: Request, res: Response) => {
  const origin = req.get('origin');
  const host = req.get('host');
  let sameOrigin = false;
  if (origin && host) {
    try {
      const requestOrigin = new URL(origin);
      sameOrigin = requestOrigin.host.toLowerCase() === host.toLowerCase() &&
        (requestOrigin.protocol === 'http:' || requestOrigin.protocol === 'https:') &&
        (process.env.VERCEL !== '1' || requestOrigin.protocol === 'https:');
    } catch {
      sameOrigin = false;
    }
  }
  if (!sameOrigin) {
    res.status(403).json({ error: 'Google sign-in request origin is invalid.' });
    return;
  }

  const accessToken = typeof req.body?.accessToken === 'string' ? req.body.accessToken : '';
  const refreshToken = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : '';
  const expiresIn = req.body?.expiresIn;
  if (
    !accessToken ||
    accessToken.length > 8192 ||
    !refreshToken ||
    refreshToken.length > 8192 ||
    (expiresIn !== undefined && (!Number.isSafeInteger(expiresIn) || expiresIn <= 0 || expiresIn > 86400))
  ) {
    res.status(400).json({ error: 'The Google sign-in session is invalid.' });
    return;
  }

  try {
    const config = getSupabaseConfig();
    const identity = await getSupabaseCustomer(accessToken, config);
    if (!identity) {
      res.status(401).json({ error: 'Google sign-in could not be verified. Please try again.' });
      return;
    }
    setCustomerSessionCookies(res, {
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_in: expiresIn,
    });
    res.set('Cache-Control', 'no-store').json({ user: identity });
  } catch {
    console.error('Supabase Google customer session verification failed.');
    res.status(503).json({ error: 'Google sign-in is temporarily unavailable.' });
  }
});

app.post('/api/customer/auth/logout', async (req: Request, res: Response) => {
  const token = req.cookies?.customer_access_token;
  if (token) {
    try {
      const config = getSupabaseConfig();
      const response = await fetch(`${config.url}/auth/v1/logout?scope=local`, {
        method: 'POST',
        headers: { apikey: config.anonKey, Authorization: `Bearer ${token}` },
      });
      if (!response.ok && response.status !== 401) {
        console.error(`Supabase customer logout returned ${response.status}.`);
      }
    } catch {
      console.error('Supabase customer logout request failed.');
    }
  }
  clearCustomerSessionCookies(res);
  res.json({ success: true });
});

app.get('/api/customer/orders', async (req: Request, res: Response) => {
  try {
    const identity = await getAuthenticatedCustomer(req, res);
    if (!identity) {
      res.status(401).json({ error: 'Customer sign-in is required.' });
      return;
    }
    db = loadDb();
    const linked = attachOrdersToCustomer(db.orders || [], identity);
    if (linked.linked) saveDb(db);
    res.json({
      orders: [...linked.orders]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(publicOrder),
    });
  } catch {
    console.error('Customer order lookup failed.');
    res.status(503).json({ error: 'Customer orders are temporarily unavailable.' });
  }
});

app.get('/api/customer/orders/:reference', async (req: Request, res: Response) => {
  try {
    const identity = await getAuthenticatedCustomer(req, res);
    if (!identity) {
      res.status(401).json({ error: 'Customer sign-in is required.' });
      return;
    }
    db = loadDb();
    const result = customerOrderForIdentity(db.orders || [], req.params.reference, identity);
    if (result.linked) saveDb(db);
    if (!result.order) {
      res.status(404).json({ error: 'Order not found for this customer.' });
      return;
    }
    res.json({ order: publicOrder(result.order) });
  } catch {
    console.error('Customer order lookup failed.');
    res.status(503).json({ error: 'Customer order details are temporarily unavailable.' });
  }
});

app.get('/api/customer/orders/:reference/invoice', async (req: Request, res: Response) => {
  try {
    const identity = await getAuthenticatedCustomer(req, res);
    if (!identity) {
      res.status(401).json({ error: 'Customer sign-in is required.' });
      return;
    }

    db = loadDb();
    const access = resolveCustomerInvoiceAccess(db.orders || [], req.params.reference, identity);
    if (access.status !== 200) {
      res.status(access.status).json({
        error: access.status === 401
          ? 'Customer sign-in is required.'
          : 'Order not found for this customer.',
      });
      return;
    }
    if (access.linked) saveDb(db);

    const logo = fs.readFileSync(path.join(__dirname, 'public', 'assets', 'images', 'logo_emblem.png'));
    const pdf = await createCustomerInvoicePdf(access.order, logo);
    res.set({
      'Cache-Control': 'private, no-store, max-age=0, must-revalidate',
      'Content-Disposition': `attachment; filename="${customerInvoiceFilename(access.order.reference)}"`,
      'Content-Type': 'application/pdf',
      Expires: '0',
      Pragma: 'no-cache',
      Vary: 'Cookie',
      'X-Content-Type-Options': 'nosniff',
    });
    res.send(pdf);
  } catch (error) {
    console.error('Customer invoice download failed:', error);
    res.status(503).json({ error: 'The invoice is temporarily unavailable. Please try again.' });
  }
});

// --- Public Endpoints ---
app.get('/api/public/data', (_req: Request, res: Response) => {
  db = loadDb();

  // Filter only visible categories sorted by displayOrder
  const visibleCategories = db.categories
    .filter((c) => c.isVisible)
    .sort((a, b) => a.displayOrder - b.displayOrder);

  const visibleCategoryIds = new Set(visibleCategories.map((c) => c.id));

  // Filter visible products belonging to visible categories
  const visibleProducts = db.products.filter(
    (p) => p.isVisible && visibleCategoryIds.has(p.categoryId)
  ).map((product) => {
    const configured = isOnlineProductConfigured(product);
    return {
      ...product,
      onlinePurchaseEnabled: product.onlinePurchaseEnabled === true,
      onlinePurchaseConfigured: configured,
      price: product.price,
      salePrice: product.salePrice,
      stockQuantity: configured ? product.stockQuantity : undefined,
      variants: product.variants,
    };
  });

  const publicSettings = safeWebsiteSettings();
  delete publicSettings.serviceablePinCodes;
  res.set('Cache-Control', 'no-store').json({
    categories: visibleCategories,
    products: visibleProducts,
    settings: {
      ...publicSettings,
      shippingCharge: db.settings.shippingCharge,
      freeShippingThreshold: db.settings.freeShippingThreshold ?? null,
    },
  });
});

app.get('/api/public/commerce', (_req: Request, res: Response) => {
  db = loadDb();
  const config = getCashfreeConfig();
  const shippingConfigured = Boolean(
    Number.isFinite(db.settings.shippingCharge) &&
    (db.settings.shippingCharge ?? -1) >= 0
  );
  res.json({
    paymentReady: config.credentialsConfigured && shippingConfigured,
    providerConfigured: config.credentialsConfigured,
    provider: 'Cashfree',
    mode: config.mode,
    shippingConfigured,
  });
});

app.post('/api/public/orders', async (req: Request, res: Response) => {
  let customerIdentity: CustomerIdentity | null;
  try {
    customerIdentity = await getAuthenticatedCustomer(req, res);
  } catch {
    console.error('Supabase customer session verification failed before order creation.');
    res.status(503).json({ error: 'Customer sign-in is temporarily unavailable.' });
    return;
  }
  if (!customerIdentity) {
    res.status(401).json({ error: 'Sign in to place your order.' });
    return;
  }

  const {
    items: requestedItems,
    productId,
    variantId,
    quantity,
    address,
    idempotencyKey,
    statusToken,
    expectedUnitPrice,
    expectedTotal,
    paymentMethod: requestedPaymentMethod,
  } = req.body as {
    items?: Array<{
      productId?: string;
      variantId?: string;
      quantity?: number;
      expectedUnitPrice?: number;
    }>;
    productId?: string;
    variantId?: string;
    quantity?: number;
    address?: DeliveryAddress;
    idempotencyKey?: string;
    statusToken?: string;
    expectedUnitPrice?: number;
    expectedTotal?: number;
    paymentMethod?: 'cashfree' | 'cod';
  };
  if (requestedPaymentMethod !== undefined && requestedPaymentMethod !== 'cashfree' && requestedPaymentMethod !== 'cod') {
    res.status(400).json({ error: 'Select a valid payment method.' });
    return;
  }
  const paymentMethod = requestedPaymentMethod || 'cashfree';
  const isCod = paymentMethod === 'cod';
  const config = getCashfreeConfig();
  if (!isCod && !config.credentialsConfigured) {
    res.status(503).json({ error: 'Online payment is not available yet. Please contact the store.' });
    return;
  }
  const items = requestedItems || (productId && typeof quantity === 'number'
    ? [{ productId, variantId, quantity, expectedUnitPrice }]
    : []);
  if (
    !Array.isArray(items) ||
    items.length === 0 ||
    items.length > 30 ||
    items.some((item) =>
      !item ||
      typeof item !== 'object' ||
      typeof item.productId !== 'string' ||
      typeof item.quantity !== 'number' ||
      !Number.isFinite(item.quantity) ||
      item.quantity <= 0 ||
      (item.variantId !== undefined && typeof item.variantId !== 'string')
    ) ||
    typeof idempotencyKey !== 'string' ||
    idempotencyKey.length < 32 ||
    typeof statusToken !== 'string' ||
    statusToken.length < 32 ||
    !isValidDeliveryAddress(address as DeliveryAddress)
  ) {
    res.status(400).json({ error: 'Enter valid delivery details and try again.' });
    return;
  }

  db = loadDb();
  const statusTokenHash = crypto.createHash('sha256').update(statusToken).digest('hex');
  const duplicate = db.orders!.find((order) => order.idempotencyKey === idempotencyKey);
  if (duplicate) {
    if (duplicate.statusTokenHash !== statusTokenHash) {
      res.status(409).json({ error: 'This checkout request is already in use. Refresh checkout and try again.' });
      return;
    }
    if ((duplicate.paymentMethod === 'Cash on Delivery' ? 'cod' : 'cashfree') !== paymentMethod) {
      res.status(409).json({ error: 'This checkout request was already used with a different payment method. Refresh checkout and try again.' });
      return;
    }
    if (isCod) {
      res.json({ order: publicOrder(duplicate), statusToken, paymentMethod: 'cod' });
      return;
    }
    if (!duplicate.paymentSessionId) {
      try {
        const provider = await cashfreeRequest<CashfreeOrderResponse>('/orders', {
          method: 'POST',
          headers: { 'x-idempotency-key': duplicate.idempotencyKey },
          body: JSON.stringify({
            order_id: duplicate.providerOrderId,
            order_amount: duplicate.total,
            order_currency: 'INR',
            order_expiry_time: duplicate.orderExpiryTime,
            customer_details: {
              customer_id: duplicate.reference,
              customer_name: duplicate.address.fullName,
              customer_email: duplicate.address.email || undefined,
              customer_phone: duplicate.address.mobile.replace(/\D/g, '').slice(-10),
            },
            order_meta: {
              return_url: `${config.publicBaseUrl}/order-status/${statusToken}`,
              notify_url: `${config.publicBaseUrl}/api/webhooks/cashfree`,
            },
          }),
        });
        if (
          provider.order_id !== duplicate.providerOrderId ||
          provider.order_currency !== 'INR' ||
          Math.abs(provider.order_amount - duplicate.total) > 0.01
        ) throw new Error('Cashfree retry order does not match the saved order.');
        db = loadDb();
        const stored = db.orders!.find((order) => order.reference === duplicate.reference);
        if (!stored || !provider.payment_session_id) throw new Error('Cashfree did not return a payment session.');
        stored.paymentSessionId = provider.payment_session_id;
        db.paymentAttempts!.push({
          id: crypto.randomUUID(),
          orderReference: stored.reference,
          providerOrderId: stored.providerOrderId!,
          status: 'session_created',
          createdAt: new Date().toISOString(),
        });
        saveDb(db);
        res.json({ order: publicOrder(stored), statusToken, paymentSessionId: provider.payment_session_id, mode: config.mode });
        return;
      } catch {
        console.error('Cashfree checkout retry failed.');
        res.status(502).json({ error: 'Payment provider is temporarily unavailable. Your checkout is saved; retry safely.' });
        return;
      }
    }
    res.json({
      order: publicOrder(duplicate),
      statusToken,
      paymentSessionId: duplicate.paymentSessionId,
      mode: config.mode,
    });
    return;
  }

  const shippingConfigured = Boolean(
    Number.isFinite(db.settings.shippingCharge) &&
    (db.settings.shippingCharge ?? -1) >= 0
  );
  if (!shippingConfigured) {
    res.status(503).json({ error: 'Delivery settings are not configured. Please contact the store.' });
    return;
  }
  const visibleCategoryIds = new Set(db.categories.filter((category) => category.isVisible).map((category) => category.id));
  const mergedItems = new Map<string, { productId: string; variantId?: string; quantity: number; expectedUnitPrice?: number }>();
  for (const requested of items) {
    const key = `${requested.productId}:${requested.variantId || ''}`;
    const existing = mergedItems.get(key);
    if (existing) existing.quantity += requested.quantity!;
    else mergedItems.set(key, {
      productId: requested.productId!,
      variantId: requested.variantId,
      quantity: requested.quantity!,
      expectedUnitPrice: requested.expectedUnitPrice,
    });
  }

  const orderItems: NonNullable<StoreOrder['items']> = [];
  let subtotal = 0;
  let taxAmount = 0;
  for (const requested of mergedItems.values()) {
    const product = db.products.find((item) =>
      item.id === requested.productId &&
      item.isVisible &&
      visibleCategoryIds.has(item.categoryId)
    );
    if (!product || !isOnlineProductConfigured(product)) {
      res.status(400).json({ error: 'One or more products are not available for online purchase.' });
      return;
    }

    const selected = getProductVariant(product, requested.variantId);
    if (!selected) {
      res.status(400).json({ error: `Please select a valid option for ${product.name}.` });
      return;
    }
    const minimum = product.minimumQuantity || 1;
    const step = product.quantityStep || 1;
    const stepsFromMinimum = (requested.quantity - minimum) / step;
    if (requested.quantity < minimum || Math.abs(stepsFromMinimum - Math.round(stepsFromMinimum)) > 1e-8) {
      res.status(400).json({ error: `Quantity for ${product.name} must be at least ${minimum} and follow increments of ${step} ${product.sellingUnit}.` });
      return;
    }
    const stockAvailable = selected.stock - reservedQuantity(product.id, requested.variantId);
    if (requested.quantity > stockAvailable) {
      res.status(409).json({ error: `Only ${Math.max(0, stockAvailable)} ${product.sellingUnit} of ${product.name} are available.` });
      return;
    }

    const unitPrice = getSalePrice(selected.regularPrice, selected.salePrice);
    const discountAmount = roundMoney(selected.regularPrice - unitPrice);
    const discountPercent = discountAmount > 0
      ? Math.floor(discountAmount / selected.regularPrice * 100)
      : 0;
    orderItems.push({
      productId: product.id,
      variantId: requested.variantId,
      name: product.name,
      variantLabel: selected.label,
      quantity: requested.quantity,
      unit: product.sellingUnit!,
      unitPrice,
      regularUnitPrice: selected.regularPrice,
      discountAmount,
      discountPercent,
      image: selected.image,
    });
    subtotal += unitPrice * requested.quantity;
    taxAmount += unitPrice * requested.quantity * (product.taxRatePercent || 0) / 100;
  }
  subtotal = roundMoney(subtotal);
  taxAmount = roundMoney(taxAmount);
  const freeAbove = db.settings.freeShippingThreshold;
  const deliveryCharge = freeAbove != null && subtotal >= freeAbove
    ? 0
    : roundMoney(db.settings.shippingCharge!);
  const total = roundMoney(subtotal + deliveryCharge + taxAmount);
  const expectedPricesChanged = [...mergedItems.values()].some((requested) => {
    if (!Number.isFinite(requested.expectedUnitPrice)) return false;
    const actual = orderItems.find((item) =>
      item.productId === requested.productId && item.variantId === requested.variantId
    );
    return !actual || Math.abs(requested.expectedUnitPrice! - actual.unitPrice) > 0.01;
  });
  if (expectedPricesChanged || (Number.isFinite(expectedTotal) && Math.abs(expectedTotal! - total) > 0.01)) {
    res.status(409).json({
      code: 'PRICE_UPDATED',
      error: 'A product price or order total changed. Review the updated total before continuing.',
      current: {
        items: orderItems.map((item) => ({
          productId: item.productId,
          variantId: item.variantId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          regularUnitPrice: item.regularUnitPrice,
          salePrice: item.discountAmount ? item.unitPrice : undefined,
        })),
        subtotal,
        deliveryCharge,
        taxAmount,
        total,
      },
    });
    return;
  }

  const now = new Date();
  const orderExpiryTime = new Date(now.getTime() + ORDER_HOLD_MS).toISOString();
  const reference = `KT-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  const providerOrderId = `kt_${crypto.randomUUID().replace(/-/g, '')}`;
  const order: StoreOrder = {
    reference,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    source: 'Website',
    customerUserId: customerIdentity.id,
    paymentMethod: isCod ? 'Cash on Delivery' : 'Cashfree',
    statusTokenHash,
    idempotencyKey,
    productId: orderItems[0].productId,
    variantId: orderItems[0].variantId,
    item: {
      name: orderItems[0].name,
      variantLabel: orderItems[0].variantLabel,
      quantity: orderItems[0].quantity,
      unit: orderItems[0].unit,
      unitPrice: orderItems[0].unitPrice,
      regularUnitPrice: orderItems[0].regularUnitPrice,
      discountAmount: orderItems[0].discountAmount,
      discountPercent: orderItems[0].discountPercent,
      image: orderItems[0].image,
    },
    items: orderItems,
    address: {
      ...address!,
      fullName: address!.fullName.trim(),
      mobile: address!.mobile.trim(),
      email: address!.email?.trim(),
      address: address!.address.trim(),
      landmark: address!.landmark?.trim(),
      city: address!.city.trim(),
      state: address!.state.trim(),
    },
    subtotal,
    deliveryCharge,
    taxAmount,
    total,
    paymentStatus: 'PENDING',
    fulfilmentStatus: 'New',
    providerOrderId: isCod ? undefined : providerOrderId,
    inventoryReserved: true,
    orderExpiryTime,
    statusHistory: [{ status: 'New', at: now.toISOString() }],
  };
  if (isCod && !consumeCashOnDeliveryInventory(order, db.products, reservedQuantity)) {
    res.status(409).json({ error: 'One or more items no longer have enough stock. Update your cart and try again.' });
    return;
  }
  db.orders!.push(order);
  if (isCod) {
    saveDb(db);
    res.status(201).json({ order: publicOrder(order), statusToken, paymentMethod: 'cod' });
    return;
  }
  db.paymentAttempts!.push({
    id: crypto.randomUUID(),
    orderReference: order.reference,
    providerOrderId: order.providerOrderId!,
    status: 'pending',
    createdAt: now.toISOString(),
  });
  saveDb(db);
  if (useSupabasePersistence()) {
    try {
      await persistSupabaseState();
    } catch (error) {
      console.error('Could not persist the pending order before contacting Cashfree:', error);
      res.status(503).json({ error: 'Order storage is temporarily unavailable. No payment was started.' });
      return;
    }
  }

  try {
    const provider = await cashfreeRequest<CashfreeOrderResponse>('/orders', {
      method: 'POST',
      headers: { 'x-idempotency-key': idempotencyKey },
      body: JSON.stringify({
        order_id: providerOrderId,
        order_amount: total,
        order_currency: 'INR',
        order_expiry_time: orderExpiryTime,
        customer_details: {
          customer_id: reference,
          customer_name: order.address.fullName,
          customer_email: order.address.email || undefined,
          customer_phone: order.address.mobile.replace(/\D/g, '').slice(-10),
        },
        order_meta: {
          return_url: `${config.publicBaseUrl}/order-status/${statusToken}`,
          notify_url: `${config.publicBaseUrl}/api/webhooks/cashfree`,
        },
      }),
    });
    if (
      provider.order_id !== providerOrderId ||
      provider.order_currency !== 'INR' ||
      Math.abs(provider.order_amount - total) > 0.01
    ) throw new Error('Cashfree order does not match the saved order.');
    db = loadDb();
    const stored = db.orders!.find((candidate) => candidate.reference === reference);
    if (!stored || !provider.payment_session_id) throw new Error('Cashfree did not return a payment session.');
    stored.paymentSessionId = provider.payment_session_id;
    saveDb(db);
    res.status(201).json({ order: publicOrder(stored), statusToken, paymentSessionId: provider.payment_session_id, mode: config.mode });
  } catch {
    console.error(`Cashfree checkout creation failed for ${reference}.`);
    res.status(502).json({ error: 'Payment provider is temporarily unavailable. Your checkout is saved; retry safely.' });
  }
});

app.get('/api/public/orders/status/:token', async (req: Request, res: Response) => {
  const token = req.params.token;
  if (!/^[\w-]{32,128}$/.test(token)) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  db = loadDb();
  let order = db.orders!.find((candidate) => candidate.statusTokenHash === tokenHash);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  try {
    await refreshProviderOrder(order);
  } catch {
    console.error(`Cashfree status refresh failed for ${order.reference}.`);
  }
  db = loadDb();
  order = db.orders!.find((candidate) => candidate.statusTokenHash === tokenHash);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  res.json({ order: publicOrder(order) });
});

// --- Admin Endpoints (Protected) ---
app.get('/api/admin/data', authMiddleware, (_req: Request, res: Response) => {
  db = loadDb();
  // Sort categories by displayOrder
  const sortedCategories = [...db.categories].sort((a, b) => a.displayOrder - b.displayOrder);
  res.json({
    categories: sortedCategories,
    products: db.products.map((product) => ({
      ...product,
      onlinePurchaseConfigured: isOnlineProductConfigured(product),
    })),
    settings: safeWebsiteSettings(),
    user: {
      username: res.locals.user?.username || db.admin?.username || 'Administrator',
      role: 'admin',
    },
  });
});

app.get('/api/admin/orders', authMiddleware, (_req: Request, res: Response) => {
  db = loadDb();
  res.json({ orders: [...db.orders!].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) });
});

app.post('/api/admin/orders', authMiddleware, (req: Request, res: Response) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    res.status(400).json({ error: 'Enter valid confirmed WhatsApp order details.' });
    return;
  }
  db = loadDb();
  const now = new Date().toISOString();
  let reference: string;
  do {
    reference = `KT-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  } while (db.orders!.some((order) => order.reference === reference));

  let order: StoreOrder;
  try {
    order = createWhatsAppOrder(req.body as WhatsAppOrderRequest, db.products, {
      reference,
      at: now,
      statusTokenHash: crypto.createHash('sha256').update(crypto.randomUUID()).digest('hex'),
      idempotencyKey: `whatsapp:${crypto.randomUUID()}`,
    });
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Enter valid confirmed WhatsApp order details.',
    });
    return;
  }
  db.orders!.push(order);
  saveDb(db);
  res.status(201).json({ order });
});

app.post('/api/admin/orders/:reference/collect-cod', authMiddleware, (req: Request, res: Response) => {
  db = loadDb();
  const order = db.orders!.find((candidate) => candidate.reference === req.params.reference);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const admin = res.locals.user as { username?: unknown; email?: unknown } | undefined;
  const collectedBy = typeof admin?.username === 'string'
    ? admin.username
    : typeof admin?.email === 'string'
      ? admin.email
      : 'Administrator';
  const error = markCodPaymentCollected(order, new Date().toISOString(), collectedBy);
  if (error) {
    res.status(409).json({ error });
    return;
  }
  saveDb(db);
  res.json({ order });
});

app.put('/api/admin/orders/:reference/fulfilment', authMiddleware, (req: Request, res: Response) => {
  db = loadDb();
  const order = db.orders!.find((candidate) => candidate.reference === req.params.reference);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const error = applyFulfilmentUpdate(order, req.body || {}, new Date().toISOString());
  if (error) {
    res.status(400).json({ error });
    return;
  }
  saveDb(db);
  res.json({ order });
});

// Product Mutations
app.post('/api/admin/products', authMiddleware, (req: Request, res: Response) => {
  db = loadDb();
  const { name, categoryId, description, price, isVisible, isHighlighted, image } = req.body;

  if (!name || !name.trim()) {
    res.status(400).json({ error: 'Product name is required' });
    return;
  }
  if (!categoryId) {
    res.status(400).json({ error: 'Category is required' });
    return;
  }

  const onlinePurchaseEnabled = req.body.onlinePurchaseEnabled === true;
  const variants = normalizeProductVariants(req.body.variants ?? [], onlinePurchaseEnabled);
  if (!variants) {
    res.status(400).json({ error: 'Product options must have unique IDs, names, positive prices, and non-negative stock.' });
    return;
  }
  if (
    (req.body.imageObjectPosition !== undefined && !isValidMediaObjectPosition(String(req.body.imageObjectPosition))) ||
    (Array.isArray(req.body.additionalImageMedia) && req.body.additionalImageMedia.some((item: unknown) =>
      !item || typeof item !== 'object' ||
      typeof (item as MediaPresentation).alt !== 'string' ||
      typeof (item as MediaPresentation).objectPosition !== 'string' ||
      !isValidMediaObjectPosition((item as MediaPresentation).objectPosition)))
  ) {
    res.status(400).json({ error: 'Product image focal-point settings are invalid.' });
    return;
  }

  const newProduct = {
    id: `prod-${Date.now()}`,
    name: name.trim(),
    slug: name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
    categoryId,
    description: description ? description.trim() : '',
    price: price !== undefined && price !== '' && price !== null ? Number(price) : null,
    salePrice: req.body.salePrice !== undefined && req.body.salePrice !== '' && req.body.salePrice !== null
      ? Number(req.body.salePrice)
      : undefined,
    isVisible: isVisible !== false,
    isHighlighted: Boolean(isHighlighted),
    image: image || '/assets/images/prod_thali.jpg',
    imageAlt: typeof req.body.imageAlt === 'string' ? req.body.imageAlt.slice(0, 300) : name.trim(),
    imageObjectPosition: typeof req.body.imageObjectPosition === 'string' ? req.body.imageObjectPosition : '50% 50%',
    onlinePurchaseEnabled,
    sellingUnit: typeof req.body.sellingUnit === 'string' ? req.body.sellingUnit.trim() : 'piece',
    minimumQuantity: Number(req.body.minimumQuantity ?? 1),
    quantityStep: Number(req.body.quantityStep ?? 1),
    stockQuantity: Number(req.body.stockQuantity ?? 0),
    variants,
    additionalImages: Array.isArray(req.body.additionalImages)
      ? req.body.additionalImages.filter((url: unknown): url is string => typeof url === 'string')
      : [],
    additionalImageMedia: Array.isArray(req.body.additionalImageMedia)
      ? req.body.additionalImageMedia.map((item: MediaPresentation) => ({
          alt: item.alt.slice(0, 300),
          objectPosition: item.objectPosition,
        }))
      : [],
    taxRatePercent: req.body.taxRatePercent === undefined ? undefined : Number(req.body.taxRatePercent),
  };
  if (newProduct.onlinePurchaseEnabled && !isOnlineProductConfigured(newProduct)) {
    res.status(400).json({ error: 'Online purchase requires a valid unit, quantity limits, stock, and product or option pricing.' });
    return;
  }
  if (
    (newProduct.price !== null && (!Number.isFinite(newProduct.price) || newProduct.price <= 0)) ||
    (newProduct.onlinePurchaseEnabled && !newProduct.variants?.length && newProduct.price === null)
  ) {
    res.status(400).json({ error: 'Regular price must be greater than zero.' });
    return;
  }
  if (newProduct.salePrice != null && (
    !Number.isFinite(newProduct.salePrice) ||
    newProduct.salePrice <= 0 ||
    newProduct.price == null ||
    newProduct.salePrice >= newProduct.price
  )) {
    res.status(400).json({ error: 'Sale price must be greater than zero and lower than the regular price.' });
    return;
  }
  if (newProduct.taxRatePercent !== undefined && (!Number.isFinite(newProduct.taxRatePercent) || newProduct.taxRatePercent < 0 || newProduct.taxRatePercent > 100)) {
    res.status(400).json({ error: 'Tax rate must be between 0 and 100 percent.' });
    return;
  }

  db.products.push(newProduct);
  saveDb(db);

  res.status(201).json(newProduct);
});

app.put('/api/admin/products/:id', authMiddleware, (req: Request, res: Response) => {
  db = loadDb();
  const { id } = req.params;
  const index = db.products.findIndex((p) => p.id === id);

  if (index === -1) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }

  const { name, categoryId, description, price, isVisible, isHighlighted, image } = req.body;

  if (name && !name.trim()) {
    res.status(400).json({ error: 'Product name cannot be empty' });
    return;
  }
  if (
    (req.body.imageObjectPosition !== undefined && !isValidMediaObjectPosition(String(req.body.imageObjectPosition))) ||
    (Array.isArray(req.body.additionalImageMedia) && req.body.additionalImageMedia.some((item: unknown) =>
      !item || typeof item !== 'object' ||
      typeof (item as MediaPresentation).alt !== 'string' ||
      typeof (item as MediaPresentation).objectPosition !== 'string' ||
      !isValidMediaObjectPosition((item as MediaPresentation).objectPosition)))
  ) {
    res.status(400).json({ error: 'Product image focal-point settings are invalid.' });
    return;
  }

  let variants = db.products[index].variants;
  if (req.body.variants !== undefined) {
    const onlinePurchaseEnabled = req.body.onlinePurchaseEnabled !== undefined
      ? Boolean(req.body.onlinePurchaseEnabled)
      : db.products[index].onlinePurchaseEnabled === true;
    const parsedVariants = normalizeProductVariants(req.body.variants, onlinePurchaseEnabled);
    if (!parsedVariants) {
      res.status(400).json({ error: 'Product options must have unique IDs, names, positive prices, and non-negative stock.' });
      return;
    }
    variants = parsedVariants;
  }

  const updated: DatabaseSchema['products'][number] = {
    ...db.products[index],
    name: name !== undefined ? name.trim() : db.products[index].name,
    slug: name !== undefined ? name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') : db.products[index].slug,
    categoryId: categoryId !== undefined ? categoryId : db.products[index].categoryId,
    description: description !== undefined ? description.trim() : db.products[index].description,
    price: price !== undefined && price !== '' && price !== null ? Number(price) : (price === null || price === '' ? null : db.products[index].price),
    salePrice: req.body.salePrice === null || req.body.salePrice === ''
      ? undefined
      : req.body.salePrice !== undefined
        ? Number(req.body.salePrice)
        : db.products[index].salePrice,
    isVisible: isVisible !== undefined ? Boolean(isVisible) : db.products[index].isVisible,
    isHighlighted: isHighlighted !== undefined ? Boolean(isHighlighted) : db.products[index].isHighlighted,
    image: image !== undefined ? image : db.products[index].image,
    imageAlt: req.body.imageAlt !== undefined
      ? String(req.body.imageAlt).slice(0, 300)
      : db.products[index].imageAlt,
    imageObjectPosition: req.body.imageObjectPosition !== undefined
      ? String(req.body.imageObjectPosition)
      : db.products[index].imageObjectPosition,
    onlinePurchaseEnabled: req.body.onlinePurchaseEnabled !== undefined
      ? Boolean(req.body.onlinePurchaseEnabled)
      : db.products[index].onlinePurchaseEnabled,
    sellingUnit: req.body.sellingUnit !== undefined
      ? String(req.body.sellingUnit).trim()
      : db.products[index].sellingUnit,
    minimumQuantity: req.body.minimumQuantity !== undefined
      ? Number(req.body.minimumQuantity)
      : db.products[index].minimumQuantity,
    quantityStep: req.body.quantityStep !== undefined
      ? Number(req.body.quantityStep)
      : db.products[index].quantityStep,
    stockQuantity: req.body.stockQuantity !== undefined
      ? Number(req.body.stockQuantity)
      : db.products[index].stockQuantity,
    variants,
    additionalImages: req.body.additionalImages !== undefined
      ? (Array.isArray(req.body.additionalImages)
          ? req.body.additionalImages.filter((url: unknown): url is string => typeof url === 'string')
          : db.products[index].additionalImages)
      : db.products[index].additionalImages,
    additionalImageMedia: req.body.additionalImageMedia !== undefined
      ? (Array.isArray(req.body.additionalImageMedia)
          ? req.body.additionalImageMedia.map((item: MediaPresentation) => ({
              alt: item.alt.slice(0, 300),
              objectPosition: item.objectPosition,
            }))
          : db.products[index].additionalImageMedia)
      : db.products[index].additionalImageMedia,
    taxRatePercent: req.body.taxRatePercent === null || req.body.taxRatePercent === ''
      ? undefined
      : req.body.taxRatePercent !== undefined
        ? Number(req.body.taxRatePercent)
        : db.products[index].taxRatePercent,
  };

  if (updated.onlinePurchaseEnabled && !isOnlineProductConfigured(updated)) {
    res.status(400).json({ error: 'Online purchase requires a valid unit, quantity limits, stock, and product or option pricing.' });
    return;
  }
  if (
    (updated.price != null && (!Number.isFinite(updated.price) || updated.price <= 0)) ||
    (updated.onlinePurchaseEnabled && !updated.variants?.length && updated.price == null)
  ) {
    res.status(400).json({ error: 'Regular price must be greater than zero.' });
    return;
  }
  if (updated.salePrice != null && (
    !Number.isFinite(updated.salePrice) ||
    updated.salePrice <= 0 ||
    updated.price == null ||
    updated.salePrice >= updated.price
  )) {
    res.status(400).json({ error: 'Sale price must be greater than zero and lower than the regular price.' });
    return;
  }
  if (updated.taxRatePercent !== undefined && (!Number.isFinite(updated.taxRatePercent) || updated.taxRatePercent < 0 || updated.taxRatePercent > 100)) {
    res.status(400).json({ error: 'Tax rate must be between 0 and 100 percent.' });
    return;
  }
  if (updated.stockQuantity !== undefined && updated.stockQuantity < reservedQuantity(id)) {
    res.status(409).json({ error: 'Stock cannot be reduced below the quantity currently reserved for checkout.' });
    return;
  }
  const activeVariantReservations = (db.orders || []).filter(
    (order) => {
      const reservedItems = order.items || [{
        productId: order.productId,
        variantId: order.variantId,
      }];
      return reservedItems.some((item) => item.productId === id && item.variantId) &&
        order.inventoryReserved &&
        new Date(order.orderExpiryTime).getTime() > Date.now();
    }
  );
  if (activeVariantReservations.some((order) => {
    const reservedItems = order.items || [{ productId: order.productId, variantId: order.variantId }];
    return reservedItems.some((item) => item.productId === id && item.variantId && !updated.variants?.some((variant) => variant.id === item.variantId));
  })) {
    res.status(409).json({ error: 'A product option cannot be removed while a checkout is reserving its stock.' });
    return;
  }
  const currentProduct = db.products[index];
  const purchaseTermsChanged =
    updated.onlinePurchaseEnabled !== currentProduct.onlinePurchaseEnabled ||
    updated.price !== currentProduct.price ||
    updated.salePrice !== currentProduct.salePrice ||
    updated.taxRatePercent !== currentProduct.taxRatePercent ||
    updated.sellingUnit !== currentProduct.sellingUnit ||
    updated.minimumQuantity !== currentProduct.minimumQuantity ||
    updated.quantityStep !== currentProduct.quantityStep ||
    JSON.stringify((updated.variants || []).map(({ id: variantId, price: variantPrice, salePrice }) => [variantId, variantPrice, salePrice])) !==
    JSON.stringify((currentProduct.variants || []).map(({ id: variantId, price: variantPrice, salePrice }) => [variantId, variantPrice, salePrice]));
  if (purchaseTermsChanged && hasActiveInventoryReservation(id)) {
    res.status(409).json({ error: 'Purchase terms cannot change while a payment is active for this product. Retry after the checkout reservation expires.' });
    return;
  }
  for (const variant of updated.variants || []) {
    if (variant.stockQuantity < reservedQuantity(id, variant.id)) {
      res.status(409).json({ error: `Stock for ${variant.label} cannot be reduced below the quantity reserved for checkout.` });
      return;
    }
  }
  db.products[index] = updated;
  saveDb(db);

  res.json(updated);
});

app.delete('/api/admin/products/:id', authMiddleware, (req: Request, res: Response) => {
  db = loadDb();
  const { id } = req.params;
  if (!db.products.some((product) => product.id === id)) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }
  if ((db.orders || []).some((order) =>
    order.inventoryReserved &&
    (order.productId === id || order.items?.some((item) => item.productId === id))
  )) {
    res.status(409).json({ error: 'This product has stock reserved for an active checkout and cannot be deleted yet.' });
    return;
  }
  db.products = db.products.filter((p) => p.id !== id);

  saveDb(db);
  res.json({ success: true, message: 'Product deleted successfully' });
});

// Category Mutations
app.post('/api/admin/categories', authMiddleware, (req: Request, res: Response) => {
  db = loadDb();
  const { name, image, isVisible, displayOrder } = req.body;

  if (!name || !name.trim()) {
    res.status(400).json({ error: 'Category name is required' });
    return;
  }
  if (req.body.imageObjectPosition !== undefined && !isValidMediaObjectPosition(String(req.body.imageObjectPosition))) {
    res.status(400).json({ error: 'Category image focal-point settings are invalid.' });
    return;
  }

  const maxOrder = db.categories.reduce((max, c) => Math.max(max, c.displayOrder || 0), 0);

  const newCategory = {
    id: `cat-${Date.now()}`,
    name: name.trim(),
    slug: name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
    image: image || '/assets/images/cat_wedding.jpg',
    imageAlt: typeof req.body.imageAlt === 'string' ? req.body.imageAlt.slice(0, 300) : name.trim(),
    imageObjectPosition: typeof req.body.imageObjectPosition === 'string' ? req.body.imageObjectPosition : '50% 50%',
    isVisible: isVisible !== false,
    displayOrder: displayOrder !== undefined ? Number(displayOrder) : maxOrder + 1,
  };

  db.categories.push(newCategory);
  saveDb(db);

  res.status(201).json(newCategory);
});

app.put('/api/admin/categories/:id', authMiddleware, (req: Request, res: Response) => {
  db = loadDb();
  const { id } = req.params;
  const index = db.categories.findIndex((c) => c.id === id);

  if (index === -1) {
    res.status(404).json({ error: 'Category not found' });
    return;
  }

  const { name, image, isVisible, displayOrder } = req.body;
  if (req.body.imageObjectPosition !== undefined && !isValidMediaObjectPosition(String(req.body.imageObjectPosition))) {
    res.status(400).json({ error: 'Category image focal-point settings are invalid.' });
    return;
  }

  const updated = {
    ...db.categories[index],
    name: name !== undefined ? name.trim() : db.categories[index].name,
    slug: name !== undefined ? name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') : db.categories[index].slug,
    image: image !== undefined ? image : db.categories[index].image,
    imageAlt: req.body.imageAlt !== undefined
      ? String(req.body.imageAlt).slice(0, 300)
      : db.categories[index].imageAlt,
    imageObjectPosition: req.body.imageObjectPosition !== undefined
      ? String(req.body.imageObjectPosition)
      : db.categories[index].imageObjectPosition,
    isVisible: isVisible !== undefined ? Boolean(isVisible) : db.categories[index].isVisible,
    displayOrder: displayOrder !== undefined ? Number(displayOrder) : db.categories[index].displayOrder,
  };

  db.categories[index] = updated;
  saveDb(db);

  res.json(updated);
});

app.delete('/api/admin/categories/:id', authMiddleware, (req: Request, res: Response) => {
  db = loadDb();
  const { id } = req.params;

  // Requirement: Prevent deletion of a category containing products until those products are reassigned.
  const assignedProducts = db.products.filter((p) => p.categoryId === id);
  if (assignedProducts.length > 0) {
    res.status(400).json({
      error: `Cannot delete category: ${assignedProducts.length} product(s) are currently assigned to it. Please reassign or delete these products first.`,
    });
    return;
  }

  const initialLength = db.categories.length;
  db.categories = db.categories.filter((c) => c.id !== id);

  if (db.categories.length === initialLength) {
    res.status(404).json({ error: 'Category not found' });
    return;
  }

  saveDb(db);
  res.json({ success: true, message: 'Category deleted successfully' });
});

// Category Reorder
app.post('/api/admin/categories/reorder', authMiddleware, (req: Request, res: Response) => {
  db = loadDb();
  const { orderedIds } = req.body;

  if (!Array.isArray(orderedIds)) {
    res.status(400).json({ error: 'orderedIds must be an array of category IDs' });
    return;
  }

  orderedIds.forEach((id: string, index: number) => {
    const cat = db.categories.find((c) => c.id === id);
    if (cat) {
      cat.displayOrder = index + 1;
    }
  });

  saveDb(db);
  res.json({
    success: true,
    categories: [...db.categories].sort((a, b) => a.displayOrder - b.displayOrder),
  });
});

// Settings Mutation
app.put('/api/admin/settings', authMiddleware, (req: Request, res: Response) => {
  db = loadDb();
  const newSettings = req.body as Partial<DatabaseSchema['settings']> & Record<string, unknown>;
  if (Object.keys(newSettings).some((key) => /(cashfree|secret|private|api.?key|payment.*key)/i.test(key))) {
    res.status(400).json({ error: 'Payment credentials must be configured on the server, not in website settings.' });
    return;
  }
  if (
    newSettings.shippingCharge !== undefined &&
    (!Number.isFinite(newSettings.shippingCharge) || Number(newSettings.shippingCharge) < 0)
  ) {
    res.status(400).json({ error: 'Shipping charge must be zero or a positive amount.' });
    return;
  }
  if (
    newSettings.freeShippingThreshold != null &&
    (!Number.isFinite(newSettings.freeShippingThreshold) || Number(newSettings.freeShippingThreshold) < 0)
  ) {
    res.status(400).json({ error: 'Free-shipping threshold must be a non-negative amount.' });
    return;
  }
  const shippingSettingsChanged = ['shippingCharge', 'freeShippingThreshold', 'pickupEnabled']
    .some((key) => JSON.stringify(newSettings[key]) !== JSON.stringify(db.settings[key as keyof DatabaseSchema['settings']]));
  if (shippingSettingsChanged && hasActiveInventoryReservation()) {
    res.status(409).json({ error: 'Delivery rules cannot change while a payment is active. Retry after the checkout reservation expires.' });
    return;
  }

  db.settings = {
    ...db.settings,
    ...newSettings,
    siteMedia: newSettings.siteMedia
      ? { ...(db.settings.siteMedia || {}), ...newSettings.siteMedia }
      : db.settings.siteMedia,
    mediaMetadata: newSettings.mediaMetadata
      ? { ...(db.settings.mediaMetadata || {}), ...newSettings.mediaMetadata }
      : db.settings.mediaMetadata,
    heroHeadline: newSettings.heroHeadline?.trim() || db.settings.heroHeadline,
    heroSupportingText: newSettings.heroSupportingText?.trim() || db.settings.heroSupportingText,
    heroImage: newSettings.heroImage || db.settings.heroImage,
    whatsappNumber: newSettings.whatsappNumber?.trim() || db.settings.whatsappNumber,
    primaryCallNumber: newSettings.primaryCallNumber?.trim() || db.settings.primaryCallNumber,
    secondaryCallNumber: newSettings.secondaryCallNumber?.trim() || db.settings.secondaryCallNumber,
    address: newSettings.address?.trim() || db.settings.address,
    timings: newSettings.timings?.trim() || db.settings.timings,
    closedDay: newSettings.closedDay?.trim() || db.settings.closedDay,
    instagramHandle: newSettings.instagramHandle?.trim() || db.settings.instagramHandle,
    instagramUrl: typeof newSettings.instagramUrl === 'string'
      ? newSettings.instagramUrl.trim()
      : db.settings.instagramUrl,
  };
  const legacyMediaSlots: Array<[keyof DatabaseSchema['settings'], SiteMediaSlot]> = [
    ['heroImage', 'homeHero'],
    ['storyImage', 'homeStory'],
    ['visitShopPhoto', 'homeVisitShop'],
  ];
  for (const [field, slot] of legacyMediaSlots) {
    const updatedUrl = newSettings[field];
    if (typeof updatedUrl !== 'string') continue;
    const existing = db.settings.siteMedia?.[slot] ||
      SITE_MEDIA_SLOTS.find((item) => item.id === slot)!.defaultMedia;
    db.settings.siteMedia = {
      ...(db.settings.siteMedia || {}),
      [slot]: { ...existing, url: updatedUrl },
    };
  }

  saveDb(db);
  res.json(safeWebsiteSettings());
});

app.put('/api/admin/media/slots/:slot', authMiddleware, (req: Request, res: Response) => {
  db = loadDb();
  const { slot } = req.params;
  const candidate = req.body as Partial<ManagedMediaReference>;
  if (!isSiteMediaSlot(slot)) {
    res.status(404).json({ error: 'Media section not found.' });
    return;
  }
  if (
    typeof candidate.url !== 'string' ||
    typeof candidate.alt !== 'string' ||
    typeof candidate.objectPosition !== 'string' ||
    candidate.alt.length > 300 ||
    !isValidMediaObjectPosition(candidate.objectPosition)
  ) {
    res.status(400).json({ error: 'Enter valid media, alt text, and focal point settings.' });
    return;
  }

  const definition = SITE_MEDIA_SLOTS.find((item) => item.id === slot)!;
  const isDefaultAsset = candidate.url === definition.defaultMedia.url;
  const localUploadMatch = candidate.url.match(/^\/uploads\/(.+)$/);
  const isLocalUpload = Boolean(
    localUploadMatch &&
    isSupportedMediaFilename(localUploadMatch[1]) &&
    mediaContentType(localUploadMatch[1]).startsWith('image/'),
  );
  let isSupabaseUpload = false;
  if (useSupabasePersistence()) {
    const config = getSupabaseConfig();
    const prefix = `${config.url}/storage/v1/object/public/product-media/`;
    const storageName = candidate.url.startsWith(prefix)
      ? candidate.url.slice(prefix.length)
      : '';
    isSupabaseUpload = isSupportedMediaFilename(storageName) &&
      mediaContentType(storageName).startsWith('image/');
  }
  if (
    candidate.url !== '' &&
    !isDefaultAsset &&
    !isLocalUpload &&
    !isSupabaseUpload
  ) {
    res.status(400).json({ error: 'Choose a saved default or an uploaded media-library asset.' });
    return;
  }
  if (!candidate.url && !definition.optional) {
    res.status(400).json({ error: 'This image is required and cannot be cleared.' });
    return;
  }

  const media: ManagedMediaReference = {
    url: candidate.url || '',
    alt: candidate.alt.trim(),
    objectPosition: candidate.objectPosition,
  };
  db.settings.siteMedia = { ...(db.settings.siteMedia || {}), [slot]: media };
  if (slot === 'homeHero' && media.url) db.settings.heroImage = media.url;
  if (slot === 'homeStory' && media.url) db.settings.storyImage = media.url;
  if (slot === 'homeVisitShop') db.settings.visitShopPhoto = media.url;
  saveDb(db);
  res.set('Cache-Control', 'no-store').json(safeWebsiteSettings());
});

app.post('/api/admin/media/upload-url', authMiddleware, async (req: Request, res: Response) => {
  const candidate = req.body as { filename?: unknown; mimeType?: unknown; size?: unknown };
  if (
    typeof candidate.filename !== 'string' ||
    typeof candidate.mimeType !== 'string' ||
    typeof candidate.size !== 'number'
  ) {
    res.status(400).json({ error: 'Choose a supported image or video file to upload.' });
    return;
  }
  const metadataError = getMediaFileMetadataError(candidate.filename, candidate.mimeType, candidate.size);
  if (metadataError) {
    res.status(400).json({ error: metadataError });
    return;
  }

  if (!useSupabasePersistence()) {
    res.set('Cache-Control', 'no-store').json({ mode: 'proxy' });
    return;
  }

  try {
    const config = getSupabaseConfig();
    const extension = path.extname(candidate.filename).toLowerCase();
    const filename = `img-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${extension}`;
    const response = await fetch(
      `${config.url}/storage/v1/object/upload/sign/product-media/${encodeURIComponent(filename)}`,
      {
        method: 'POST',
        signal: AbortSignal.timeout(15_000),
        headers: {
          apikey: config.serviceRoleKey,
          Authorization: `Bearer ${config.serviceRoleKey}`,
        },
      },
    );
    if (!response.ok) {
      console.error(`Supabase signed media upload URL request failed (${response.status}).`);
      res.status(502).json({ error: 'Media storage is temporarily unavailable.' });
      return;
    }

    const result = await response.json() as { url?: unknown };
    if (typeof result.url !== 'string') {
      console.error('Supabase signed media upload URL response was invalid.');
      res.status(502).json({ error: 'Media storage is temporarily unavailable.' });
      return;
    }
    const signedUrl = new URL(result.url, `${config.url}/storage/v1/`);
    if (
      signedUrl.origin === new URL(config.url).origin &&
      signedUrl.pathname.startsWith('/object/upload/sign/product-media/')
    ) {
      signedUrl.pathname = `/storage/v1${signedUrl.pathname}`;
    }
    if (
      signedUrl.origin !== new URL(config.url).origin ||
      !signedUrl.pathname.includes('/storage/v1/object/upload/sign/product-media/')
    ) {
      console.error('Supabase signed media upload URL pointed to an unexpected destination.');
      res.status(502).json({ error: 'Media storage is temporarily unavailable.' });
      return;
    }
    res.set('Cache-Control', 'no-store').json({
      mode: 'signed',
      uploadUrl: signedUrl.toString(),
      filename,
      size: candidate.size,
    });
  } catch (error) {
    console.error('Supabase signed media upload URL request failed:', error);
    res.status(503).json({ error: 'Media storage is temporarily unavailable.' });
  }
});

app.post('/api/admin/media/upload-complete', authMiddleware, async (req: Request, res: Response) => {
  const candidate = req.body as { filename?: unknown; mimeType?: unknown; size?: unknown };
  if (
    typeof candidate.filename !== 'string' ||
    !isSupportedMediaFilename(candidate.filename) ||
    typeof candidate.mimeType !== 'string' ||
    typeof candidate.size !== 'number' ||
    !Number.isSafeInteger(candidate.size) ||
    candidate.size <= 0 ||
    candidate.size > MAX_MEDIA_FILE_BYTES
  ) {
    res.status(400).json({ error: 'The uploaded media details are invalid.' });
    return;
  }
  const metadataError = getMediaFileMetadataError(candidate.filename, candidate.mimeType, candidate.size);
  if (metadataError) {
    res.status(400).json({ error: metadataError });
    return;
  }
  if (!useSupabasePersistence()) {
    res.status(400).json({ error: 'This upload does not use cloud media storage.' });
    return;
  }

  const config = getSupabaseConfig();
  const storageUrl = `${config.url}/storage/v1/object/product-media/${encodeURIComponent(candidate.filename)}`;
  try {
    const storedFile = await fetch(storageUrl, {
      signal: AbortSignal.timeout(60_000),
      headers: {
        apikey: config.serviceRoleKey,
        Authorization: `Bearer ${config.serviceRoleKey}`,
      },
    });
    if (!storedFile.ok) {
      res.status(400).json({ error: 'The uploaded file could not be found in media storage. Retry the upload.' });
      return;
    }

    const storedContentLength = storedFile.headers.get('Content-Length');
    const declaredSize = storedContentLength === null ? null : Number(storedContentLength);
    if (
      declaredSize !== null &&
      (!Number.isSafeInteger(declaredSize) || declaredSize > MAX_MEDIA_FILE_BYTES || declaredSize !== candidate.size)
    ) {
      const deleteResponse = await fetch(storageUrl, {
        method: 'DELETE',
        signal: AbortSignal.timeout(15_000),
        headers: {
          apikey: config.serviceRoleKey,
          Authorization: `Bearer ${config.serviceRoleKey}`,
        },
      });
      if (!deleteResponse.ok) {
        console.error(`Oversized or mismatched uploaded media cleanup failed (${deleteResponse.status}).`);
      }
      res.status(400).json({ error: 'The uploaded file size did not match or exceeded 25 MiB. Retry the upload.' });
      return;
    }

    const fileBytes = new Uint8Array(await storedFile.arrayBuffer());
    const storedContentType = storedFile.headers.get('Content-Type')?.split(';', 1)[0] || '';
    const validationError = getMediaFileError(
      candidate.filename,
      storedContentType,
      fileBytes,
      fileBytes.byteLength,
    );
    if (fileBytes.byteLength !== candidate.size || validationError) {
      const deleteResponse = await fetch(storageUrl, {
        method: 'DELETE',
        signal: AbortSignal.timeout(15_000),
        headers: {
          apikey: config.serviceRoleKey,
          Authorization: `Bearer ${config.serviceRoleKey}`,
        },
      });
      if (!deleteResponse.ok) {
        console.error(`Invalid uploaded media cleanup failed (${deleteResponse.status}).`);
      }
      res.status(400).json({ error: validationError || 'The uploaded file size did not match. Retry the upload.' });
      return;
    }

    res.set('Cache-Control', 'no-store').json({
      success: true,
      url: `${config.url}/storage/v1/object/public/product-media/${encodeURIComponent(candidate.filename)}`,
      filename: candidate.filename,
      size: fileBytes.byteLength,
    });
  } catch (error) {
    console.error('Supabase uploaded media validation failed:', error);
    res.status(503).json({ error: 'The uploaded file could not be verified. Please retry.' });
  }
});

// Image Upload
app.post('/api/admin/upload', authMiddleware, (req: Request, res: Response, next: NextFunction) => {
  upload.single('image')(req, res, (error) => {
    if (!error) {
      next();
      return;
    }
    const status = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    res.status(status).json({
      error: error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE'
        ? 'Media files must be 25 MiB or smaller.'
        : error instanceof Error
          ? error.message
          : 'The media file could not be uploaded.',
    });
  });
}, async (req: Request, res: Response) => {
  if (!req.file) {
    res.status(400).json({ error: 'Choose an image or video file to upload.' });
    return;
  }
  const fileBytes = req.file.buffer || (await fs.promises.readFile(req.file.path));
  const validationError = getMediaFileError(
    req.file.originalname,
    req.file.mimetype,
    fileBytes,
    req.file.size,
  );
  if (validationError) {
    if (req.file.path) await fs.promises.unlink(req.file.path);
    res.status(400).json({ error: validationError });
    return;
  }

  if (useSupabasePersistence()) {
    try {
      const config = getSupabaseConfig();
      const extension = path.extname(req.file.originalname).toLowerCase() || '.jpg';
      const filename = `img-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${extension}`;
      const uploadResponse = await fetch(
        `${config.url}/storage/v1/object/product-media/${encodeURIComponent(filename)}`,
        {
          method: 'POST',
        signal: AbortSignal.timeout(60_000),
          headers: {
            apikey: config.serviceRoleKey,
            Authorization: `Bearer ${config.serviceRoleKey}`,
            'Content-Type': req.file.mimetype,
            'x-upsert': 'true',
          },
          body: new Uint8Array(fileBytes),
        },
      );
      if (!uploadResponse.ok) {
        console.error(`Supabase product media upload failed (${uploadResponse.status}).`);
        res.status(502).json({ error: 'Media storage is temporarily unavailable.' });
        return;
      }
      res.json({
        success: true,
        url: `${config.url}/storage/v1/object/public/product-media/${encodeURIComponent(filename)}`,
        filename,
        size: req.file.size,
      });
    } catch (error) {
      console.error('Supabase product media upload failed:', error);
      res.status(503).json({ error: 'Media storage is temporarily unavailable.' });
    }
    return;
  }

  const publicUrl = `/uploads/${req.file.filename}`;
  res.json({
    success: true,
    url: publicUrl,
    filename: req.file.filename,
    size: req.file.size,
  });
});

function isSupportedMediaFilename(filename: string): boolean {
  return /^img-[A-Za-z0-9._-]{1,180}$/.test(filename) &&
    path.basename(filename) === filename &&
    !filename.includes('..') &&
    ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.mp4', '.webm'].includes(path.extname(filename).toLowerCase());
}

function mediaContentType(filename: string): string {
  const extension = path.extname(filename).toLowerCase();
  const contentTypes: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
  };
  return contentTypes[extension] || 'application/octet-stream';
}

function mediaUsageCount(assetUrl: string): number {
  const countReferences = (value: unknown): number => {
    if (value === assetUrl) return 1;
    if (Array.isArray(value)) return value.reduce((total, item) => total + countReferences(item), 0);
    if (value && typeof value === 'object') {
      return Object.values(value as Record<string, unknown>)
        .reduce<number>((total, item) => total + countReferences(item), 0);
    }
    return 0;
  };
  return countReferences(db);
}

app.get('/api/admin/media/assets', authMiddleware, async (_req: Request, res: Response) => {
  db = loadDb();
  try {
    let assets: MediaAsset[];
    if (useSupabasePersistence()) {
      const config = getSupabaseConfig();
      const entries: Array<{
        name?: string;
        created_at?: string;
        metadata?: { mimetype?: string; size?: number };
      }> = [];
      for (let offset = 0; ; offset += 1000) {
        const response = await fetch(`${config.url}/storage/v1/object/list/product-media`, {
          method: 'POST',
          signal: AbortSignal.timeout(15_000),
          headers: {
            apikey: config.serviceRoleKey,
            Authorization: `Bearer ${config.serviceRoleKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            prefix: '',
            limit: 1000,
            offset,
            sortBy: { column: 'created_at', order: 'desc' },
          }),
        });
        if (!response.ok) {
          res.status(502).json({ error: 'The media library is temporarily unavailable.' });
          return;
        }
        const page = await response.json() as typeof entries;
        entries.push(...page);
        if (page.length < 1000) break;
      }
      assets = entries
        .filter((entry): entry is typeof entry & { name: string } =>
          typeof entry.name === 'string' && isSupportedMediaFilename(entry.name))
        .map((entry) => {
          const url = `${config.url}/storage/v1/object/public/product-media/${encodeURIComponent(entry.name)}`;
          return {
            url,
            filename: entry.name,
            contentType: entry.metadata?.mimetype || mediaContentType(entry.name),
            size: Number(entry.metadata?.size || 0),
            lastModified: entry.created_at,
            usageCount: mediaUsageCount(url),
          };
        });
    } else {
      const entries = await fs.promises.readdir(UPLOADS_DIR, { withFileTypes: true });
      assets = await Promise.all(entries
        .filter((entry) => entry.isFile() && isSupportedMediaFilename(entry.name))
        .map(async (entry) => {
          const stat = await fs.promises.stat(path.join(UPLOADS_DIR, entry.name));
          const url = `/uploads/${entry.name}`;
          return {
            url,
            filename: entry.name,
            contentType: mediaContentType(entry.name),
            size: stat.size,
            lastModified: stat.mtime.toISOString(),
            usageCount: mediaUsageCount(url),
          };
        }));
    }
    res.set('Cache-Control', 'no-store').json({ assets });
  } catch (error) {
    console.error('Admin media library could not be loaded:', error);
    res.status(503).json({ error: 'The media library is temporarily unavailable. Please retry.' });
  }
});

app.delete('/api/admin/media/assets/:filename', authMiddleware, async (req: Request, res: Response) => {
  db = loadDb();
  const { filename } = req.params;
  if (!isSupportedMediaFilename(filename)) {
    res.status(400).json({ error: 'Invalid media asset.' });
    return;
  }
  const assetUrl = useSupabasePersistence()
    ? `${getSupabaseConfig().url}/storage/v1/object/public/product-media/${encodeURIComponent(filename)}`
    : `/uploads/${filename}`;
  const usageCount = mediaUsageCount(assetUrl);
  if (usageCount > 0) {
    res.status(409).json({
      error: `This file is used in ${usageCount} saved media reference(s). Replace those references before deleting it.`,
      usageCount,
    });
    return;
  }
  try {
    if (useSupabasePersistence()) {
      const config = getSupabaseConfig();
      const response = await fetch(
        `${config.url}/storage/v1/object/product-media/${encodeURIComponent(filename)}`,
        {
          method: 'DELETE',
          signal: AbortSignal.timeout(15_000),
          headers: {
            apikey: config.serviceRoleKey,
            Authorization: `Bearer ${config.serviceRoleKey}`,
          },
        },
      );
      if (!response.ok) {
        res.status(502).json({ error: 'The media asset could not be deleted from storage.' });
        return;
      }
    } else {
      await fs.promises.unlink(path.join(UPLOADS_DIR, filename));
    }
    res.json({ success: true });
  } catch (error) {
    console.error('Admin media asset could not be deleted:', error);
    res.status(503).json({ error: 'The media asset could not be deleted. Please retry.' });
  }
});

// Setup Vite development server or production static serving
function isKnownClientRoute(pathname: string): boolean {
  const productRoute = pathname.match(/^\/store\/product\/([^/]+)\/[^/]+$/);
  if (productRoute) {
    return db.products.some((product) =>
      product.id === productRoute[1] || encodeURIComponent(product.id) === productRoute[1]
    );
  }

  return pathname === '/' ||
    pathname === '/collections' ||
    pathname === '/store' ||
    pathname === '/checkout' ||
    /^\/order-status\/[^/]+$/.test(pathname) ||
    pathname === '/account' ||
    pathname === '/my-orders' ||
    /^\/order-confirmation\/[^/]+$/.test(pathname) ||
    /^\/track-order\/[^/]+$/.test(pathname) ||
    pathname === '/our-story' ||
    pathname === '/visit-us' ||
    pathname === '/privacy-policy' ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/');
}

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (
        req.method !== 'GET' ||
        req.path.startsWith('/api/') ||
        req.path.startsWith('/assets/') ||
        req.path.startsWith('/uploads/') ||
        req.path.startsWith('/@') ||
        req.path.startsWith('/src/') ||
        req.path.startsWith('/node_modules/') ||
        req.path.includes('.') ||
        isKnownClientRoute(req.path)
      ) {
        next();
        return;
      }
      fs.readFile(path.join(__dirname, 'index.html'), 'utf8', (error, html) => {
        if (error) {
          next(error);
          return;
        }
        vite.transformIndexHtml(req.originalUrl, html).then(
          (transformedHtml) => res.status(404).type('html').send(transformedHtml),
          next
        );
      });
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.status(isKnownClientRoute(req.path) ? 200 : 404).sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Krishna Tracer full-stack server running on http://localhost:${PORT}`);
  });
}

export default app;

if (process.env.VERCEL !== '1') {
  startServer();
}
