import { SafeImage } from '../components/SafeImage';
import React, { useState, useRef } from 'react';
import {
  Package,
  ClipboardList,
  Tag,
  Settings as SettingsIcon,
  ExternalLink,
  LogOut,
  Plus,
  Search,
  Edit2,
  Trash2,
  ChevronUp,
  ChevronDown,
  Upload,
  Menu,
  X,
  Check,
  AlertCircle,
  MessageCircle,
  Phone,
  Clock,
  Calendar,
  Lock,
  Eye,
  EyeOff,
  Video,
  Film,
  Camera,
  Image as ImageIcon,
  MapPin,
  Sparkles,
  Library,
} from 'lucide-react';
import { BrandLogo } from '../components/Ornaments';
import { AdminOrders } from '../components/AdminOrders';
import { MediaAssetPicker } from '../components/MediaAssetPicker';
import { MediaManager } from '../components/MediaManager';
import { uploadMediaFile } from '../utils/mediaUpload';
import type { Category, ManagedMediaReference, MediaAsset, Product, ProductVariant, SiteMediaSlot, WebsiteSettings, ProductVideoItem } from '../types';
import { formatPrice, getPriceDisplay } from '../utils/pricing';

interface AdminPageProps {
  categories: Category[];
  products: Product[];
  settings: WebsiteSettings;
  isAuthenticated: boolean;
  onLogin: (username: string, password: string) => Promise<boolean>;
  onLogout: () => void;
  onNavigateWebsite: () => void;
  onSaveProduct: (productData: Partial<Product>) => Promise<boolean>;
  onDeleteProduct: (productId: string) => Promise<boolean>;
  onSaveCategory: (categoryData: Partial<Category>) => Promise<boolean>;
  onDeleteCategory: (categoryId: string) => Promise<{ success: boolean; error?: string }>;
  onReorderCategories: (orderedIds: string[]) => Promise<boolean>;
  onSaveSettings: (settingsData: Partial<WebsiteSettings>) => Promise<boolean>;
  onSaveMediaSlot: (slot: SiteMediaSlot, media: ManagedMediaReference) => Promise<{ success: boolean; error?: string }>;
  initialTab?: 'products' | 'categories' | 'orders' | 'settings' | 'media';
}

export function AdminPage({
  categories,
  products,
  settings,
  isAuthenticated,
  onLogin,
  onLogout,
  onNavigateWebsite,
  onSaveProduct,
  onDeleteProduct,
  onSaveCategory,
  onDeleteCategory,
  onReorderCategories,
  onSaveSettings,
  onSaveMediaSlot,
  initialTab = 'products',
}: AdminPageProps) {
  // Navigation tab
  const [activeTab, setActiveTab] = useState<'products' | 'categories' | 'orders' | 'settings' | 'media'>(initialTab);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Login form state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  // Products state
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('All');
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [productSaving, setProductSaving] = useState(false);
  const [productFeedback, setProductFeedback] = useState<string | null>(null);

  // Categories state
  const [categorySearch, setCategorySearch] = useState('');
  const [editingCategory, setEditingCategory] = useState<Partial<Category> | null>(null);
  const [isNewCategory, setIsNewCategory] = useState(false);
  const [categorySaving, setCategorySaving] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [categoryFeedback, setCategoryFeedback] = useState<string | null>(null);

  // Settings state
  const [localSettings, setLocalSettings] = useState<WebsiteSettings>(settings);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<string | null>(null);
  const [paymentConfigStatus, setPaymentConfigStatus] = useState<{ paymentReady: boolean; provider: string; mode: string } | null>(null);

  React.useEffect(() => {
    setLocalSettings(settings);
  }, [settings]);

  React.useEffect(() => {
    fetch('/api/public/commerce')
      .then((response) => response.ok ? response.json() : Promise.reject(new Error('Payment status unavailable')))
      .then((data) => setPaymentConfigStatus(data))
      .catch(() => setPaymentConfigStatus(null));
  }, []);

  // Upload helpers
  const productImageInputRef = useRef<HTMLInputElement>(null);
  const productGalleryInputRef = useRef<HTMLInputElement>(null);
  const categoryImageInputRef = useRef<HTMLInputElement>(null);
  const heroImageInputRef = useRef<HTMLInputElement>(null);
  const storyImageInputRef = useRef<HTMLInputElement>(null);
  const shopPhotoInputRef = useRef<HTMLInputElement>(null);
  const videoPosterInputRef = useRef<HTMLInputElement>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);
  const [activeVideoEditIndex, setActiveVideoEditIndex] = useState<number | null>(null);
  const [uploadingVideoIndex, setUploadingVideoIndex] = useState<number | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [mediaPickerTarget, setMediaPickerTarget] = useState<'product' | 'category' | 'gallery' | 'variant' | 'video-poster' | 'video-file' | null>(null);
  const [mediaPickerIndex, setMediaPickerIndex] = useState<number | null>(null);

  const openMediaPicker = (target: NonNullable<typeof mediaPickerTarget>, index: number | null = null) => {
    setMediaPickerIndex(index);
    setMediaPickerTarget(target);
  };

  // Generic Image Upload Handler
  const handleFileUpload = async (
    file: File,
    onSuccess: (url: string) => void,
    input?: HTMLInputElement,
  ) => {
    try {
      setUploadingImage(true);
      setUploadProgress(0);
      const uploaded = await uploadMediaFile(file, setUploadProgress);
      onSuccess(uploaded.url);
    } catch (err) {
      alert(`Upload error: ${err instanceof Error ? err.message : 'Please retry.'}`);
    } finally {
      setUploadingImage(false);
      setUploadProgress(null);
      if (input) input.value = '';
    }
  };

  const handleProductGalleryUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploadingImage(true);
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files)) {
        setUploadProgress(0);
        const result = await uploadMediaFile(file, setUploadProgress);
        uploaded.push(result.url);
      }
      setEditingProduct((previous) => previous
        ? {
            ...previous,
            additionalImages: [...(previous.additionalImages || []), ...uploaded],
            additionalImageMedia: [
              ...(previous.additionalImageMedia || []),
              ...uploaded.map(() => ({ alt: '', objectPosition: '50% 50%' })),
            ],
          }
        : previous);
    } catch (error) {
      alert(`Gallery upload error: ${error instanceof Error ? error.message : 'Upload failed'}`);
    } finally {
      setUploadingImage(false);
      setUploadProgress(null);
    }
  };

  const updateVariant = (index: number, updates: Partial<ProductVariant>) => {
    setEditingProduct((previous) => {
      if (!previous) return previous;
      const variants = [...(previous.variants || [])];
      variants[index] = { ...variants[index], ...updates };
      return { ...previous, variants };
    });
  };

  const moveGalleryImage = (index: number, direction: -1 | 1) => {
    setEditingProduct((previous) => {
      if (!previous) return previous;
      const images = [...(previous.additionalImages || [])];
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= images.length) return previous;
      [images[index], images[nextIndex]] = [images[nextIndex], images[index]];
      const metadata = [...(previous.additionalImageMedia || [])];
      while (metadata.length < images.length) metadata.push({ alt: '', objectPosition: '50% 50%' });
      [metadata[index], metadata[nextIndex]] = [metadata[nextIndex], metadata[index]];
      return { ...previous, additionalImages: images, additionalImageMedia: metadata };
    });
  };

  const updateGalleryPresentation = (index: number, updates: Partial<{ alt: string; objectPosition: string }>) => {
    setEditingProduct((previous) => {
      if (!previous) return previous;
      const metadata = [...(previous.additionalImageMedia || [])];
      while (metadata.length < (previous.additionalImages || []).length) metadata.push({ alt: '', objectPosition: '50% 50%' });
      metadata[index] = { ...metadata[index], ...updates };
      return { ...previous, additionalImageMedia: metadata };
    });
  };

  // Section expansion state in settings
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    hero: true,
    videos: true,
    story: true,
    photoEnquiry: true,
    visit: true,
    contact: true,
  });

  const toggleSection = (section: string) => {
    setExpandedSections((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  const handleUpdateVideoItem = (index: number, updates: Partial<ProductVideoItem>) => {
    const currentVideos = [...(localSettings.productVideos || [])];
    if (currentVideos[index]) {
      currentVideos[index] = { ...currentVideos[index], ...updates };
      setLocalSettings((prev) => ({ ...prev, productVideos: currentVideos }));
    }
  };

  const handleMediaAssetSelected = (asset: MediaAsset) => {
    if (mediaPickerTarget === 'product') {
      setEditingProduct((previous) => previous ? { ...previous, image: asset.url } : previous);
    } else if (mediaPickerTarget === 'category') {
      setEditingCategory((previous) => previous ? { ...previous, image: asset.url } : previous);
    } else if (mediaPickerTarget === 'gallery') {
      setEditingProduct((previous) => previous ? {
        ...previous,
        additionalImages: [...(previous.additionalImages || []), asset.url],
        additionalImageMedia: [...(previous.additionalImageMedia || []), { alt: '', objectPosition: '50% 50%' }],
      } : previous);
    } else if (mediaPickerTarget === 'variant' && mediaPickerIndex !== null) {
      updateVariant(mediaPickerIndex, { image: asset.url });
    } else if (mediaPickerTarget === 'video-poster' && activeVideoEditIndex !== null && asset.contentType.startsWith('image/')) {
      handleUpdateVideoItem(activeVideoEditIndex, { posterImage: asset.url });
    } else if (mediaPickerTarget === 'video-file' && activeVideoEditIndex !== null && asset.contentType.startsWith('video/')) {
      handleUpdateVideoItem(activeVideoEditIndex, { videoUrl: asset.url });
    }
    setMediaPickerTarget(null);
  };

  const handleAddVideoItem = () => {
    const currentVideos = [...(localSettings.productVideos || [])];
    if (currentVideos.length >= 4) return;
    const newIdx = currentVideos.length + 1;
    currentVideos.push({
      id: `vid-${Date.now()}`,
      title: `Product highlight ${newIdx}`,
      posterImage: '/assets/images/prod_thali_clean.jpg',
      videoUrl: '/assets/videos/lace_detailing.mp4',
      displayOrder: newIdx,
      isVisible: true,
      autoPlay: true,
      muted: true,
      loop: false,
    });
    setLocalSettings((prev) => ({ ...prev, productVideos: currentVideos }));
  };

  const handleDeleteVideoItem = (index: number) => {
    const currentVideos = (localSettings.productVideos || []).filter((_, i) => i !== index);
    setLocalSettings((prev) => ({ ...prev, productVideos: currentVideos }));
  };

  const moveVideoItem = (index: number, direction: -1 | 1) => {
    const videos = [...(localSettings.productVideos || [])];
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= videos.length) return;
    [videos[index], videos[nextIndex]] = [videos[nextIndex], videos[index]];
    setLocalSettings((previous) => ({
      ...previous,
      productVideos: videos.map((video, videoIndex) => ({ ...video, displayOrder: videoIndex + 1 })),
    }));
  };

  // Login handler
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginLoading(true);
    try {
      const ok = await onLogin(username, password);
      if (!ok) {
        setLoginError('Invalid username or password. Please verify credentials.');
      }
    } catch {
      setLoginError('An error occurred during authentication.');
    } finally {
      setLoginLoading(false);
    }
  };

  // If unauthenticated, render the Store Admin Login screen
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#FFF8EE] flex flex-col justify-center items-center px-4 py-12">
        <div className="w-full max-w-md bg-[#FFF8EE] rounded-2xl border border-[#B58A42]/40 shadow-xl p-8 text-[#352D2F]">
          <div className="flex flex-col items-center text-center mb-6">
            <BrandLogo size={56} className="mb-3" />
            <h1 className="font-serif text-2xl font-bold text-[#682D42]">
              Krishna Tracer
            </h1>
            <span className="text-[10px] tracking-widest text-[#B58A42] font-semibold uppercase mt-0.5">
              STORE ADMIN PANEL
            </span>
            <p className="text-xs text-[#352D2F]/70 mt-2">
              Sign in to manage your products, categories and store settings.
            </p>
          </div>

          {loginError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#682D42] mb-1">
                Administrator email
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#B58A42]/40 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#682D42]"
                placeholder="Administrator email"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#682D42] mb-1">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#B58A42]/40 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#682D42]"
                placeholder="••••••••"
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full py-3 rounded-lg bg-[#682D42] text-[#FFF8EE] text-sm font-semibold hover:bg-[#4F1E30] transition-colors shadow-sm disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4 text-[#DFBE7A]" />
              <span>{loginLoading ? 'Signing In...' : 'Sign In'}</span>
            </button>
          </form>

          <div className="mt-3 text-right">
            <a href="/admin/forgot-password" className="text-xs font-medium text-[#B58A42] hover:text-[#682D42] hover:underline">
              Forgot password?
            </a>
          </div>

          <div className="mt-6 pt-5 border-t border-[#B58A42]/20 flex flex-col items-center gap-2">
            <p className="text-[11px] text-center text-[#352D2F]/70">
              Administrator accounts are configured through the store’s authentication provider.
            </p>
            <button
              onClick={onNavigateWebsite}
              className="text-xs text-[#B58A42] hover:text-[#682D42] hover:underline inline-flex items-center gap-1 mt-1 font-medium"
            >
              <span>Return to Public Website</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- FILTERED PRODUCTS ---
  const filteredAdminProducts = products.filter((p) => {
    const matchesSearch =
      !productSearch.trim() ||
      p.name.toLowerCase().includes(productSearch.toLowerCase().trim()) ||
      p.description.toLowerCase().includes(productSearch.toLowerCase().trim());

    const matchesCat =
      productCategoryFilter === 'All' || p.categoryId === productCategoryFilter;

    return matchesSearch && matchesCat;
  });

  // --- FILTERED CATEGORIES ---
  const filteredAdminCategories = categories
    .filter((c) =>
      !categorySearch.trim() ||
      c.name.toLowerCase().includes(categorySearch.toLowerCase().trim())
    )
    .sort((a, b) => a.displayOrder - b.displayOrder);

  // Handle Category move up/down
  const handleCategoryMove = async (index: number, direction: 'up' | 'down') => {
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= filteredAdminCategories.length) return;

    const reordered = [...filteredAdminCategories];
    const temp = reordered[index];
    reordered[index] = reordered[newIndex];
    reordered[newIndex] = temp;

    const orderedIds = reordered.map((c) => c.id);
    await onReorderCategories(orderedIds);
  };

  // Handle Category delete
  const handleDeleteCategoryClick = async (cat: Category) => {
    // Check if products exist in category
    const count = products.filter((p) => p.categoryId === cat.id).length;
    if (count > 0) {
      setCategoryError(
        `Cannot delete "${cat.name}": ${count} product(s) are currently assigned to it. Please reassign or delete these products first.`
      );
      setTimeout(() => setCategoryError(null), 6000);
      return;
    }

    if (confirm(`Are you sure you want to delete category "${cat.name}"?`)) {
      const res = await onDeleteCategory(cat.id);
      if (!res.success) {
        setCategoryError(res.error || 'Failed to delete category');
        setTimeout(() => setCategoryError(null), 6000);
      } else {
        setCategoryFeedback(`Category "${cat.name}" deleted.`);
        setTimeout(() => setCategoryFeedback(null), 3000);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF8EE] flex flex-col md:flex-row text-[#352D2F]">
      {/* DESKTOP SIDEBAR */}
      <aside className="hidden md:flex flex-col w-64 bg-[#FFF8EE] border-r border-[#B58A42]/30 p-5 shrink-0 justify-between">
        <div className="space-y-6">
          {/* Brand Header */}
          <div className="flex items-center gap-3 pb-5 border-b border-[#B58A42]/20">
            <BrandLogo size={42} />
            <div className="flex flex-col">
              <span className="font-serif text-lg font-bold text-[#682D42] leading-tight">
                Krishna Tracer
              </span>
              <span className="text-[9px] tracking-widest text-[#B58A42] font-semibold uppercase">
                TILAK NAGAR · DELHI
              </span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1.5" aria-label="Admin Navigation">
            <button
              onClick={() => {
                setActiveTab('products');
                setEditingProduct(null);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                activeTab === 'products'
                  ? 'bg-[#F6DCE3] text-[#682D42] font-semibold shadow-2xs'
                  : 'text-[#352D2F]/80 hover:bg-[#F6DCE3]/40 hover:text-[#682D42]'
              }`}
            >
              <Package className="w-4 h-4 text-[#B58A42]" />
              <span>Products</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('categories');
                setEditingCategory(null);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                activeTab === 'categories'
                  ? 'bg-[#F6DCE3] text-[#682D42] font-semibold shadow-2xs'
                  : 'text-[#352D2F]/80 hover:bg-[#F6DCE3]/40 hover:text-[#682D42]'
              }`}
            >
              <Tag className="w-4 h-4 text-[#B58A42]" />
              <span>Categories</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('orders');
                setEditingProduct(null);
                setEditingCategory(null);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                activeTab === 'orders'
                  ? 'bg-[#F6DCE3] text-[#682D42] font-semibold shadow-2xs'
                  : 'text-[#352D2F]/80 hover:bg-[#F6DCE3]/40 hover:text-[#682D42]'
              }`}
            >
              <ClipboardList className="w-4 h-4 text-[#B58A42]" />
              <span>Orders</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('media');
                setEditingProduct(null);
                setEditingCategory(null);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                activeTab === 'media'
                  ? 'bg-[#F6DCE3] text-[#682D42] font-semibold shadow-2xs'
                  : 'text-[#352D2F]/80 hover:bg-[#F6DCE3]/40 hover:text-[#682D42]'
              }`}
            >
              <Library className="w-4 h-4 text-[#B58A42]" />
              <span>Website Media</span>
            </button>

            <button
              onClick={() => setActiveTab('settings')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                activeTab === 'settings'
                  ? 'bg-[#F6DCE3] text-[#682D42] font-semibold shadow-2xs'
                  : 'text-[#352D2F]/80 hover:bg-[#F6DCE3]/40 hover:text-[#682D42]'
              }`}
            >
              <SettingsIcon className="w-4 h-4 text-[#B58A42]" />
              <span>Website Settings</span>
            </button>
          </nav>
        </div>

        {/* Sidebar Bottom Actions */}
        <div className="pt-6 border-t border-[#B58A42]/20 space-y-2">
          <button
            onClick={onNavigateWebsite}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#682D42] hover:text-[#B58A42] transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>View Website</span>
          </button>

          <button
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-red-700 hover:text-red-900 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      {/* MOBILE TOP BAR */}
      <header className="md:hidden flex items-center justify-between px-4 py-3 bg-[#FFF8EE] border-b border-[#B58A42]/30">
        <div className="flex items-center gap-2.5">
          <BrandLogo size={32} />
          <span className="font-serif text-base font-bold text-[#682D42]">
            Krishna Tracer Admin
          </span>
        </div>

        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="p-2 rounded-lg text-[#682D42] hover:bg-[#F6DCE3]/50"
          aria-label="Toggle admin menu"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* MOBILE MENU DROPDOWN */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#FFF8EE] border-b border-[#B58A42]/30 p-4 space-y-2 shadow-md">
          <button
            onClick={() => {
              setActiveTab('products');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm ${
              activeTab === 'products' ? 'bg-[#F6DCE3] font-bold text-[#682D42]' : 'text-[#352D2F]'
            }`}
          >
            <Package className="w-4 h-4 text-[#B58A42]" />
            <span>Products</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('categories');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm ${
              activeTab === 'categories' ? 'bg-[#F6DCE3] font-bold text-[#682D42]' : 'text-[#352D2F]'
            }`}
          >
            <Tag className="w-4 h-4 text-[#B58A42]" />
            <span>Categories</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('orders');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm ${
              activeTab === 'orders' ? 'bg-[#F6DCE3] font-bold text-[#682D42]' : 'text-[#352D2F]'
            }`}
          >
            <ClipboardList className="w-4 h-4 text-[#B58A42]" />
            <span>Orders</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('media');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm ${
              activeTab === 'media' ? 'bg-[#F6DCE3] font-bold text-[#682D42]' : 'text-[#352D2F]'
            }`}
          >
            <Library className="w-4 h-4 text-[#B58A42]" />
            <span>Website Media</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('settings');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm ${
              activeTab === 'settings' ? 'bg-[#F6DCE3] font-bold text-[#682D42]' : 'text-[#352D2F]'
            }`}
          >
            <SettingsIcon className="w-4 h-4 text-[#B58A42]" />
            <span>Website Settings</span>
          </button>

          <div className="pt-2 border-t border-[#B58A42]/20 flex items-center justify-between text-xs">
            <button onClick={onNavigateWebsite} className="text-[#682D42] font-semibold hover:underline">
              View Website
            </button>
            <button onClick={onLogout} className="text-red-700 font-semibold hover:underline">
              Log out
            </button>
          </div>
        </div>
      )}

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Desktop Top Bar */}
        <div className="hidden md:flex items-center justify-between px-8 py-4 bg-[#FFF8EE] border-b border-[#B58A42]/20">
          <span className="font-serif text-lg font-bold text-[#682D42]">
            Store Admin
          </span>
          <div className="flex items-center gap-2 text-xs text-[#352D2F]/80">
            <div className="w-6 h-6 rounded-full bg-[#B58A42]/20 flex items-center justify-center text-[#682D42] font-bold">
              A
            </div>
            <span>Admin</span>
          </div>
        </div>

        {/* TAB 1: PRODUCTS */}
        {activeTab === 'products' && (
          <div className="w-full min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#682D42]">
                  Products
                </h1>
                <p className="text-xs sm:text-sm text-[#352D2F]/70 mt-0.5">
                  Manage your catalogue and homepage highlights.
                </p>
              </div>

              <button
                onClick={() => {
                  setIsNewProduct(true);
                  setEditingProduct({
                    name: '',
                    categoryId: categories[0]?.id || '',
                    description: '',
                    price: null,
                    isVisible: true,
                    isHighlighted: false,
                    image: '/assets/images/prod_thali.jpg',
                    onlinePurchaseEnabled: false,
                    sellingUnit: 'piece',
                    minimumQuantity: 1,
                    quantityStep: 1,
                    stockQuantity: 0,
                    variants: [],
                    additionalImages: [],
                  });
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#682D42] text-[#FFF8EE] text-xs font-semibold hover:bg-[#4F1E30] transition-colors shadow-2xs"
              >
                <Plus className="w-4 h-4" />
                <span>Add Product</span>
              </button>
            </div>

            {productFeedback && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                <Check className="w-4 h-4" />
                <span>{productFeedback}</span>
              </div>
            )}

            {/* Filter and Search Bar */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#B58A42]">
                  <Search className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search products..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs text-[#352D2F] placeholder:text-[#352D2F]/50 focus:outline-none focus:ring-1 focus:ring-[#682D42]"
                />
              </div>

              <select
                value={productCategoryFilter}
                onChange={(e) => setProductCategoryFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs text-[#352D2F] focus:outline-none focus:ring-1 focus:ring-[#682D42]"
              >
                <option value="All">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Desktop Products Table */}
            <div className="hidden md:block bg-[#FFF8EE] rounded-xl border border-[#B58A42]/30 overflow-hidden shadow-2xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FFF8EE] border-b border-[#B58A42]/30 text-[#682D42] font-serif font-bold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Visibility</th>
                    <th className="py-3 px-4">Highlight</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#B58A42]/15">
                  {filteredAdminProducts.map((p) => {
                    const cat = categories.find((c) => c.id === p.categoryId);
                    return (
                      <tr key={p.id} className="hover:bg-[#F6DCE3]/20 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <SafeImage
                              src={p.image}
                              alt=""
                              className="w-10 h-10 rounded-md object-cover border border-[#B58A42]/30"
                            />
                            <span className="font-serif font-bold text-sm text-[#682D42]">
                              {p.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[#352D2F]/80">
                          {cat ? cat.name : '—'}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                              p.isVisible
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {p.isVisible ? 'Visible' : 'Hidden'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          {/* Highlight toggle switch */}
                          <button
                            type="button"
                            onClick={async () => {
                              await onSaveProduct({ id: p.id, isHighlighted: !p.isHighlighted });
                            }}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              p.isHighlighted ? 'bg-[#682D42]' : 'bg-slate-300'
                            }`}
                            role="switch"
                            aria-checked={p.isHighlighted}
                            title="Toggle spotlight highlight"
                          >
                            <span
                              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                                p.isHighlighted ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2 text-xs">
                            <button
                              onClick={() => {
                                setIsNewProduct(false);
                                setEditingProduct(p);
                              }}
                              className="inline-flex items-center gap-1 text-[#682D42] hover:text-[#B58A42] font-semibold"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <span className="text-[#B58A42]/40">|</span>
                            <button
                              onClick={async () => {
                                if (confirm(`Delete product "${p.name}"?`)) {
                                  await onDeleteProduct(p.id);
                                  setProductFeedback(`Product "${p.name}" deleted.`);
                                  setTimeout(() => setProductFeedback(null), 3000);
                                }
                              }}
                              className="text-red-700 hover:text-red-900"
                              title="Delete product"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Product Cards matching reference */}
            <div className="md:hidden space-y-3">
              {filteredAdminProducts.map((p) => {
                const cat = categories.find((c) => c.id === p.categoryId);
                return (
                  <div
                    key={p.id}
                    className="bg-[#FFF8EE] rounded-xl border border-[#B58A42]/30 p-3.5 shadow-2xs flex gap-3"
                  >
                    <SafeImage
                      src={p.image}
                      alt=""
                      className="w-16 h-16 rounded-lg object-cover border border-[#B58A42]/30 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-1">
                        <h3 className="font-serif font-bold text-sm text-[#682D42] truncate">
                          {p.name}
                        </h3>
                        <span
                          className={`text-[9px] px-2 py-0.5 rounded-full font-semibold shrink-0 ${
                            p.isVisible
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {p.isVisible ? 'Visible' : 'Hidden'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#352D2F]/70 truncate mt-0.5">
                        {cat ? cat.name : '—'}
                      </p>

                      <div className="flex items-center justify-between pt-2 mt-1 border-t border-[#B58A42]/15">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-[#352D2F]/80">Highlight</span>
                          <button
                            type="button"
                            onClick={async () => {
                              await onSaveProduct({ id: p.id, isHighlighted: !p.isHighlighted });
                            }}
                            className={`relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                              p.isHighlighted ? 'bg-[#682D42]' : 'bg-slate-300'
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-3 w-3 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                                p.isHighlighted ? 'translate-x-3' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>

                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => {
                              setIsNewProduct(false);
                              setEditingProduct(p);
                            }}
                            className="text-[#682D42] font-semibold text-xs inline-flex items-center gap-1"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            onClick={async () => {
                              if (confirm(`Delete product "${p.name}"?`)) {
                                await onDeleteProduct(p.id);
                              }
                            }}
                            className="text-red-700"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="text-xs text-[#352D2F]/70 italic flex items-center gap-1.5 pt-1">
              <span>ⓘ Highlighted products appear in the homepage scrolling strip.</span>
            </p>

            {/* EDIT / ADD PRODUCT FORM */}
            {editingProduct && (
              <div className="mt-8 p-5 sm:p-7 rounded-2xl bg-[#F6DCE3]/40 border border-[#B58A42]/40 shadow-sm animate-in fade-in">
                <h2 className="font-serif text-xl font-bold text-[#682D42] mb-4">
                  {isNewProduct ? 'Add new product' : 'Edit product'}
                </h2>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!editingProduct.name?.trim()) {
                      alert('Product name is required');
                      return;
                    }
                    const hasVariants = Boolean(editingProduct.variants?.length);
                    const hasValidRegularPrice = Number.isFinite(editingProduct.price) && (editingProduct.price ?? 0) > 0;
                    if (editingProduct.onlinePurchaseEnabled && !hasVariants && !hasValidRegularPrice) {
                      alert('Regular price must be greater than zero.');
                      return;
                    }
                    if (editingProduct.salePrice != null && (
                      !Number.isFinite(editingProduct.salePrice) ||
                      editingProduct.salePrice <= 0 ||
                      !hasValidRegularPrice ||
                      editingProduct.salePrice >= (editingProduct.price ?? 0)
                    )) {
                      alert('Sale price must be greater than zero and lower than the regular price.');
                      return;
                    }
                    if (editingProduct.onlinePurchaseEnabled) {
                      const validVariants = (editingProduct.variants || []).every((variant) =>
                        variant.label.trim() &&
                        Number(variant.price) > 0 &&
                        Number(variant.stockQuantity) >= 0 &&
                        (variant.salePrice == null || (variant.salePrice > 0 && variant.salePrice < variant.price))
                      );
                      if (
                        !editingProduct.sellingUnit?.trim() ||
                        !(Number(editingProduct.minimumQuantity) > 0) ||
                        !(Number(editingProduct.quantityStep) > 0) ||
                        !(Number(editingProduct.stockQuantity) >= 0) ||
                        (hasVariants ? !validVariants : !(Number(editingProduct.price) > 0))
                      ) {
                        alert('To enable online purchase, enter a selling unit, positive minimum and quantity step, stock, and a valid price for the product or each option.');
                        return;
                      }
                    }
                    setProductSaving(true);
                    const success = await onSaveProduct(editingProduct);
                    setProductSaving(false);
                    if (success) {
                      setProductFeedback(
                        isNewProduct ? 'New product created!' : 'Product updated successfully!'
                      );
                      setTimeout(() => setProductFeedback(null), 3000);
                      setEditingProduct(null);
                    }
                  }}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                    {/* Photo preview & upload */}
                    <div className="md:col-span-4 flex flex-col items-center">
                      <div className="w-full aspect-[4/3] rounded-xl overflow-hidden bg-white border border-[#B58A42]/40 relative shadow-2xs">
                        <SafeImage
                          src={editingProduct.image || '/assets/images/prod_thali.jpg'}
                          alt={editingProduct.imageAlt || editingProduct.name || 'Product'}
                          className="w-full h-full object-cover"
                          style={{ objectPosition: editingProduct.imageObjectPosition || '50% 50%' }}
                        />
                      </div>

                      <input
                        type="file"
                        ref={productImageInputRef}
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            handleFileUpload(file, (url) => {
                              setEditingProduct((prev) => (prev ? { ...prev, image: url } : null));
                            }, e.currentTarget);
                          }
                        }}
                      />

                      <button
                        type="button"
                        onClick={() => productImageInputRef.current?.click()}
                        disabled={uploadingImage}
                        className="mt-2.5 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg border border-[#B58A42]/50 bg-white text-xs font-semibold text-[#682D42] hover:bg-[#FFF8EE] transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5 text-[#B58A42]" />
                        <span>{uploadingImage ? `Uploading ${uploadProgress ?? 0}%` : 'Change photo'}</span>
                      </button>
                      <button type="button" onClick={() => openMediaPicker('product')} className="mt-1 rounded-lg border border-[#B58A42]/50 px-3 py-1.5 text-xs font-semibold text-[#682D42] hover:bg-[#F6DCE3]/40">
                        Choose from media library
                      </button>
                      <label className="mt-2 block w-full text-left text-[11px] font-semibold text-[#682D42]">
                        Image alt text
                        <input value={editingProduct.imageAlt || ''} maxLength={300} onChange={(event) => setEditingProduct((previous) => previous ? { ...previous, imageAlt: event.target.value } : previous)} className="mt-1 w-full rounded border border-[#B58A42]/40 bg-white px-2 py-1.5 text-xs font-normal" placeholder={editingProduct.name || 'Describe the product image'} />
                      </label>
                      <div className="mt-1 grid w-full grid-cols-2 gap-2 text-[10px] text-[#682D42]">
                        {[['Horizontal', 0], ['Vertical', 1]].map(([label, axis]) => {
                          const coordinates = (editingProduct.imageObjectPosition || '50% 50%').split(/\s+/);
                          return (
                            <label key={label} className="min-w-0">
                              {label}
                              <input type="range" min="0" max="100" step="1" value={Number.parseFloat(coordinates[Number(axis)] || '50')} onChange={(event) => {
                                const next = [coordinates[0] || '50%', coordinates[1] || '50%'];
                                next[Number(axis)] = `${event.target.value}%`;
                                setEditingProduct((previous) => previous ? { ...previous, imageObjectPosition: next.join(' ') } : previous);
                              }} className="block w-full accent-[#682D42]" />
                            </label>
                          );
                        })}
                      </div>
                      <input
                        type="file"
                        ref={productGalleryInputRef}
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          void handleProductGalleryUpload(e.target.files);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => productGalleryInputRef.current?.click()}
                        disabled={uploadingImage}
                        className="mt-2 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg border border-[#B58A42]/50 bg-white text-xs font-semibold text-[#682D42] hover:bg-[#FFF8EE] transition-colors disabled:opacity-50"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-[#B58A42]" />
                        <span>Add gallery images</span>
                      </button>
                      <button type="button" onClick={() => openMediaPicker('gallery')} className="mt-1 rounded-lg border border-[#B58A42]/50 px-3 py-1.5 text-xs font-semibold text-[#682D42] hover:bg-[#F6DCE3]/40">
                        Add from media library
                      </button>
                      {(editingProduct.additionalImages || []).length > 0 && (
                        <div className="mt-3 w-full space-y-3">
                          {(editingProduct.additionalImages || []).map((image, index) => (
                            <div key={`${image}-${index}`} className="rounded-lg border border-[#B58A42]/25 bg-[#FFF8EE] p-2">
                              <div className="flex items-start gap-2">
                                <SafeImage src={image} alt={editingProduct.additionalImageMedia?.[index]?.alt || `${editingProduct.name || 'Product'} image ${index + 2}`} className="h-16 w-16 shrink-0 rounded-md border border-[#B58A42]/35 object-cover" style={{ objectPosition: editingProduct.additionalImageMedia?.[index]?.objectPosition || '50% 50%' }} />
                                <div className="min-w-0 flex-1 space-y-1">
                                  <input aria-label={`Alt text for gallery image ${index + 1}`} value={editingProduct.additionalImageMedia?.[index]?.alt || ''} maxLength={300} onChange={(event) => updateGalleryPresentation(index, { alt: event.target.value })} placeholder={`Image ${index + 1} alt text`} className="w-full rounded border border-[#B58A42]/30 px-2 py-1 text-[11px]" />
                                  {(['Horizontal', 'Vertical'] as const).map((axisLabel, axisIndex) => (
                                    <label key={axisLabel} className="block text-[10px] text-[#682D42]">{axisLabel} focal point
                                      <input type="range" min="0" max="100" value={Number.parseFloat((editingProduct.additionalImageMedia?.[index]?.objectPosition || '50% 50%').split(/\s+/)[axisIndex])} onChange={(event) => {
                                        const position = (editingProduct.additionalImageMedia?.[index]?.objectPosition || '50% 50%').split(/\s+/);
                                        position[axisIndex] = `${event.target.value}%`;
                                        updateGalleryPresentation(index, { objectPosition: position.join(' ') });
                                      }} className="block w-full accent-[#682D42]" />
                                    </label>
                                  ))}
                                  <div className="flex flex-wrap gap-1">
                                    <button type="button" onClick={() => moveGalleryImage(index, -1)} disabled={index === 0} aria-label={`Move gallery image ${index + 1} earlier`} className="rounded border border-[#B58A42]/35 px-2 py-1 text-[10px] disabled:opacity-40">Earlier</button>
                                    <button type="button" onClick={() => moveGalleryImage(index, 1)} disabled={index === (editingProduct.additionalImages || []).length - 1} aria-label={`Move gallery image ${index + 1} later`} className="rounded border border-[#B58A42]/35 px-2 py-1 text-[10px] disabled:opacity-40">Later</button>
                                    <button type="button" onClick={() => setEditingProduct((previous) => previous ? {
                                      ...previous,
                                      additionalImages: (previous.additionalImages || []).filter((_, itemIndex) => itemIndex !== index),
                                      additionalImageMedia: (previous.additionalImageMedia || []).filter((_, itemIndex) => itemIndex !== index),
                                    } : previous)} aria-label={`Remove additional image ${index + 1}`} className="rounded px-2 py-1 text-[10px] font-semibold text-red-700 hover:bg-red-50">Remove</button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Inputs */}
                    <div className="md:col-span-8 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-[#682D42] mb-1">
                            Product name *
                          </label>
                          <input
                            type="text"
                            value={editingProduct.name || ''}
                            onChange={(e) =>
                              setEditingProduct({ ...editingProduct, name: e.target.value })
                            }
                            required
                            className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42] focus:outline-none"
                            placeholder="e.g. Wedding Thali"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#682D42] mb-1">
                            Category *
                          </label>
                          <select
                            value={editingProduct.categoryId || categories[0]?.id || ''}
                            onChange={(e) =>
                              setEditingProduct({ ...editingProduct, categoryId: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42] focus:outline-none"
                          >
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#682D42] mb-1">
                          Description *
                        </label>
                        <textarea
                          rows={2}
                          value={editingProduct.description || ''}
                          onChange={(e) =>
                            setEditingProduct({ ...editingProduct, description: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42] focus:outline-none"
                          placeholder="Decorative thali for wedding ceremonies."
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label className="block text-xs font-semibold text-[#682D42]">
                          Regular Price (₹)
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            required
                            value={editingProduct.price ?? ''}
                            onChange={(e) => {
                              const value = e.target.value;
                              setEditingProduct({
                                ...editingProduct,
                                price: value === '' ? null : Number(value),
                              });
                            }}
                            className="mt-1 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#682D42]"
                            placeholder="Enter the saved regular price"
                          />
                        </label>
                        <label className="block text-xs font-semibold text-[#682D42]">
                          Sale Price (₹) <span className="font-normal text-[#352D2F]/65">optional</span>
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            value={editingProduct.salePrice ?? ''}
                            onChange={(e) => {
                              const value = e.target.value;
                              setEditingProduct({
                                ...editingProduct,
                                salePrice: value === '' ? null : Number(value),
                              });
                            }}
                            className="mt-1 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#682D42]"
                            placeholder="Leave empty for no discount"
                          />
                        </label>
                        {(() => {
                          const preview = getPriceDisplay(editingProduct.price, editingProduct.salePrice);
                          return (
                            <p className="sm:col-span-2 rounded-lg border border-[#B58A42]/25 bg-[#FFF8EE] px-3 py-2 text-xs">
                              <span className="font-semibold text-[#682D42]">Preview: </span>
                              {preview ? (
                                <>
                                  {preview.salePrice !== undefined && <span className="mr-2 text-[#352D2F]/60 line-through">{formatPrice(preview.regularPrice)}</span>}
                                  <span className="font-bold text-[#682D42]">{formatPrice(preview.sellingPrice)}</span>
                                  {preview.discountPercent > 0 && <span className="ml-2 rounded-full bg-[#F6DCE3] px-2 py-0.5 font-semibold text-[#682D42]">{preview.discountPercent}% OFF</span>}
                                </>
                              ) : <span className="text-[#352D2F]/65">Enter a regular price to preview pricing.</span>}
                            </p>
                          );
                        })()}
                      </div>

                      <div>
                        <p className="text-[11px] text-[#352D2F]/65">
                          Set a regular price for a single-option product, or set prices on each option. Leave pricing blank to keep this product enquiry-only.
                        </p>
                      </div>

                      <section className="rounded-xl border border-[#B58A42]/35 bg-[#FFF8EE]/80 p-4 space-y-3">
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(editingProduct.onlinePurchaseEnabled)}
                            onChange={(e) => setEditingProduct({ ...editingProduct, onlinePurchaseEnabled: e.target.checked })}
                            className="mt-0.5 h-4 w-4 accent-[#682D42]"
                          />
                          <span>
                            <span className="block text-xs font-semibold text-[#682D42]">Enable online purchase</span>
                            <span className="mt-0.5 block text-[11px] text-[#352D2F]/70">Off for existing products until pricing and stock are configured.</span>
                          </span>
                        </label>
                        {editingProduct.onlinePurchaseEnabled && (
                          <>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <label className="text-xs font-semibold text-[#682D42]">Selling unit
                                <input value={editingProduct.sellingUnit || ''} onChange={(e) => setEditingProduct({ ...editingProduct, sellingUnit: e.target.value })} placeholder="piece, pair, set, metre" className="mt-1 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 py-2 text-xs" required />
                              </label>
                              <label className="text-xs font-semibold text-[#682D42]">Minimum quantity
                                <input type="number" min="0.001" step="any" value={editingProduct.minimumQuantity ?? 1} onChange={(e) => setEditingProduct({ ...editingProduct, minimumQuantity: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 py-2 text-xs" required />
                              </label>
                              <label className="text-xs font-semibold text-[#682D42]">Quantity increment
                                <input type="number" min="0.001" step="any" value={editingProduct.quantityStep ?? 1} onChange={(e) => setEditingProduct({ ...editingProduct, quantityStep: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 py-2 text-xs" required />
                              </label>
                              <label className="text-xs font-semibold text-[#682D42]">Stock quantity
                                <input type="number" min="0" step="any" value={editingProduct.stockQuantity ?? 0} onChange={(e) => setEditingProduct({ ...editingProduct, stockQuantity: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 py-2 text-xs" required />
                              </label>
                              <label className="text-xs font-semibold text-[#682D42]">Tax rate (%) <span className="font-normal text-[#352D2F]/65">optional</span>
                                <input type="number" min="0" max="100" step="any" value={editingProduct.taxRatePercent ?? ''} onChange={(e) => setEditingProduct({ ...editingProduct, taxRatePercent: e.target.value === '' ? undefined : Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 py-2 text-xs" />
                              </label>
                            </div>
                            <div className="border-t border-[#B58A42]/25 pt-3">
                              <div className="flex items-center justify-between gap-3">
                                <div>
                                  <h3 className="text-xs font-semibold text-[#682D42]">Product options (optional)</h3>
                                  <p className="mt-0.5 text-[11px] text-[#352D2F]/65">For products with configured colour, finish or size options.</p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setEditingProduct({
                                    ...editingProduct,
                                    variants: [...(editingProduct.variants || []), { id: crypto.randomUUID(), label: '', price: 0, stockQuantity: 0 }],
                                  })}
                                  className="min-h-9 rounded-lg border border-[#B58A42]/50 px-3 text-xs font-semibold text-[#682D42]"
                                >Add option</button>
                              </div>
                              <div className="mt-3 space-y-2">
                                {(editingProduct.variants || []).map((variant, index) => {
                                  const variantPricePreview = getPriceDisplay(variant.price, variant.salePrice);
                                  return (
                                  <div key={variant.id} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_1fr_auto] gap-2 rounded-lg border border-[#B58A42]/25 bg-white/70 p-2">
                                    <label className="text-[11px] font-semibold text-[#682D42]">Option label
                                      <input value={variant.label} onChange={(e) => updateVariant(index, { label: e.target.value })} placeholder="Pink & Gold / Standard" className="mt-1 w-full rounded border border-[#B58A42]/40 px-2 py-2 text-xs" />
                                    </label>
                                    <label className="text-[11px] font-semibold text-[#682D42]">Price (₹)
                                      <input type="number" min="0.01" step="any" value={variant.price} onChange={(e) => updateVariant(index, { price: Number(e.target.value) })} className="mt-1 w-full rounded border border-[#B58A42]/40 px-2 py-2 text-xs" />
                                    </label>
                                    <label className="text-[11px] font-semibold text-[#682D42]">Sale price (₹)
                                      <input type="number" min="0.01" step="any" value={variant.salePrice ?? ''} onChange={(e) => updateVariant(index, { salePrice: e.target.value === '' ? null : Number(e.target.value) })} className="mt-1 w-full rounded border border-[#B58A42]/40 px-2 py-2 text-xs" />
                                    </label>
                                    <label className="text-[11px] font-semibold text-[#682D42]">Stock
                                      <input type="number" min="0" step="any" value={variant.stockQuantity} onChange={(e) => updateVariant(index, { stockQuantity: Number(e.target.value) })} className="mt-1 w-full rounded border border-[#B58A42]/40 px-2 py-2 text-xs" />
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => setEditingProduct({ ...editingProduct, variants: (editingProduct.variants || []).filter((_, itemIndex) => itemIndex !== index) })}
                                      className="self-end min-h-9 px-2 text-xs text-rose-700"
                                      aria-label={`Remove option ${index + 1}`}
                                    >Remove</button>
                                    <div className="text-[11px] font-semibold text-[#682D42] sm:col-span-3">
                                      <label>Option image URL (optional)
                                        <input value={variant.image || ''} onChange={(e) => updateVariant(index, { image: e.target.value })} placeholder="/uploads/..." className="mt-1 w-full rounded border border-[#B58A42]/40 px-2 py-2 text-xs font-normal" />
                                      </label>
                                      <button type="button" onClick={() => openMediaPicker('variant', index)} className="mt-1 rounded border border-[#B58A42]/40 px-2 py-1 text-[10px]">Choose saved image</button>
                                      <input value={variant.imageAlt || ''} maxLength={300} onChange={(event) => updateVariant(index, { imageAlt: event.target.value })} placeholder={`Alt text for ${variant.label || 'option'}`} className="mt-1 w-full rounded border border-[#B58A42]/40 px-2 py-2 text-xs font-normal" aria-label={`Option image alt text ${index + 1}`} />
                                      {(['Horizontal', 'Vertical'] as const).map((axisLabel, axisIndex) => (
                                        <label key={axisLabel} className="mt-1 block text-[10px] font-normal">{axisLabel} crop
                                          <input type="range" min="0" max="100" value={Number.parseFloat((variant.imageObjectPosition || '50% 50%').split(/\s+/)[axisIndex])} onChange={(event) => {
                                            const position = (variant.imageObjectPosition || '50% 50%').split(/\s+/);
                                            position[axisIndex] = `${event.target.value}%`;
                                            updateVariant(index, { imageObjectPosition: position.join(' ') });
                                          }} className="block w-full accent-[#682D42]" />
                                        </label>
                                      ))}
                                    </div>
                                    <p className="sm:col-span-2 lg:col-span-4 text-[11px] text-[#352D2F]/75">
                                      Preview: {variantPricePreview
                                        ? `${formatPrice(variantPricePreview.sellingPrice)}${variantPricePreview.discountPercent ? ` · ${variantPricePreview.discountPercent}% OFF` : ''}`
                                        : 'Enter a valid regular price.'}
                                    </p>
                                  </div>
                                  );
                                })}
                              </div>
                            </div>
                          </>
                        )}
                      </section>

                      <div className="flex flex-wrap items-center gap-6 pt-1">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <span className="text-xs font-semibold text-[#682D42]">Visible</span>
                          <input
                            type="checkbox"
                            checked={editingProduct.isVisible !== false}
                            onChange={(e) =>
                              setEditingProduct({
                                ...editingProduct,
                                isVisible: e.target.checked,
                              })
                            }
                            className="w-4 h-4 accent-[#682D42] rounded"
                          />
                        </label>

                        <label className="flex items-center gap-2 cursor-pointer">
                          <span className="text-xs font-semibold text-[#682D42]">
                            Highlight on homepage
                          </span>
                          <input
                            type="checkbox"
                            checked={Boolean(editingProduct.isHighlighted)}
                            onChange={(e) =>
                              setEditingProduct({
                                ...editingProduct,
                                isHighlighted: e.target.checked,
                              })
                            }
                            className="w-4 h-4 accent-[#682D42] rounded"
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-[#B58A42]/20">
                    <span className="text-[11px] text-[#352D2F]/70 italic flex items-center gap-1.5">
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                      <span>WhatsApp enquiries remain available. Online checkout uses Cashfree when configured.</span>
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingProduct(null)}
                        className="px-4 py-2 rounded-lg border border-[#B58A42]/50 bg-white text-xs font-semibold text-[#352D2F] hover:bg-[#FFF8EE]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={productSaving}
                        className="px-5 py-2 rounded-lg bg-[#682D42] text-[#FFF8EE] text-xs font-semibold hover:bg-[#4F1E30] shadow-xs"
                      >
                        {productSaving ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: CATEGORIES */}
        {activeTab === 'categories' && (
          <div className="w-full min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#682D42]">
                  Categories
                </h1>
                <p className="text-xs sm:text-sm text-[#352D2F]/70 mt-0.5">
                  Organise your collections and their display order.
                </p>
              </div>

              <button
                onClick={() => {
                  setIsNewCategory(true);
                  setEditingCategory({
                    name: '',
                    image: '/assets/images/cat_wedding.jpg',
                    isVisible: true,
                    displayOrder: categories.length + 1,
                  });
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#682D42] text-[#FFF8EE] text-xs font-semibold hover:bg-[#4F1E30] transition-colors shadow-2xs"
              >
                <Plus className="w-4 h-4" />
                <span>Add Category</span>
              </button>
            </div>

            {categoryError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-300 text-rose-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{categoryError}</span>
              </div>
            )}

            {categoryFeedback && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{categoryFeedback}</span>
              </div>
            )}

            {/* Search Categories */}
            <div className="relative w-full max-w-xl">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#B58A42]">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={categorySearch}
                onChange={(e) => setCategorySearch(e.target.value)}
                placeholder="Search categories..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs text-[#352D2F] placeholder:text-[#352D2F]/50 focus:outline-none focus:ring-1 focus:ring-[#682D42]"
              />
            </div>

            {/* Desktop Categories Table */}
            <div className="hidden md:block bg-[#FFF8EE] rounded-xl border border-[#B58A42]/30 overflow-hidden shadow-2xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FFF8EE] border-b border-[#B58A42]/30 text-[#682D42] font-serif font-bold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-3 px-4 w-28">Order</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Visibility</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#B58A42]/15">
                  {filteredAdminCategories.map((c, idx) => (
                    <tr key={c.id} className="hover:bg-[#F6DCE3]/20 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-[#682D42]">
                            {idx + 1}
                          </span>
                          <div className="flex flex-col">
                            <button
                              onClick={() => handleCategoryMove(idx, 'up')}
                              disabled={idx === 0}
                              className="p-0.5 rounded hover:bg-[#B58A42]/20 disabled:opacity-20 text-[#682D42]"
                              title="Move up"
                              aria-label="Move category up"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleCategoryMove(idx, 'down')}
                              disabled={idx === filteredAdminCategories.length - 1}
                              className="p-0.5 rounded hover:bg-[#B58A42]/20 disabled:opacity-20 text-[#682D42]"
                              title="Move down"
                              aria-label="Move category down"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <SafeImage
                            src={c.image}
                            alt=""
                            className="w-10 h-10 rounded-md object-cover border border-[#B58A42]/30"
                          />
                          <span className="font-serif font-bold text-sm text-[#682D42]">
                            {c.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                            c.isVisible
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {c.isVisible ? 'Visible' : 'Hidden'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2 text-xs">
                          <button
                            onClick={() => {
                              setIsNewCategory(false);
                              setEditingCategory(c);
                            }}
                            className="inline-flex items-center gap-1 text-[#682D42] hover:text-[#B58A42] font-semibold"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <span className="text-[#B58A42]/40">|</span>
                          <button
                            onClick={() => handleDeleteCategoryClick(c)}
                            className="text-red-700 hover:text-red-900"
                            title="Delete category"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Categories Cards */}
            <div className="md:hidden space-y-3">
              {filteredAdminCategories.map((c, idx) => (
                <div
                  key={c.id}
                  className="bg-[#FFF8EE] rounded-xl border border-[#B58A42]/30 p-3.5 shadow-2xs flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold text-sm text-[#682D42] w-4">
                      {idx + 1}
                    </span>
                    <SafeImage
                      src={c.image}
                      alt=""
                      className="w-12 h-12 rounded-lg object-cover border border-[#B58A42]/30 shrink-0"
                    />
                    <div>
                      <h3 className="font-serif font-bold text-sm text-[#682D42]">
                        {c.name}
                      </h3>
                      <div className="flex items-center gap-2 mt-1">
                        <span
                          className={`text-[9px] px-2 py-0.5 rounded-full font-semibold ${
                            c.isVisible
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {c.isVisible ? 'Visible' : 'Hidden'}
                        </span>
                        <button
                          onClick={() => {
                            setIsNewCategory(false);
                            setEditingCategory(c);
                          }}
                          className="text-[#682D42] font-semibold text-xs inline-flex items-center gap-0.5"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <button
                      onClick={() => handleCategoryMove(idx, 'up')}
                      disabled={idx === 0}
                      className="p-1 rounded bg-[#FFF8EE] border border-[#B58A42]/40 text-[#682D42] disabled:opacity-20"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleCategoryMove(idx, 'down')}
                      disabled={idx === filteredAdminCategories.length - 1}
                      className="p-1 rounded bg-[#FFF8EE] border border-[#B58A42]/40 text-[#682D42] disabled:opacity-20"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* EDIT / ADD CATEGORY FORM */}
            {editingCategory && (
              <div className="mt-8 p-5 sm:p-7 rounded-2xl bg-[#F6DCE3]/40 border border-[#B58A42]/40 shadow-sm animate-in fade-in">
                <h2 className="font-serif text-xl font-bold text-[#682D42] mb-4">
                  {isNewCategory ? 'Add new category' : 'Edit category'}
                </h2>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!editingCategory.name?.trim()) {
                      alert('Category name is required');
                      return;
                    }
                    setCategorySaving(true);
                    const success = await onSaveCategory(editingCategory);
                    setCategorySaving(false);
                    if (success) {
                      setCategoryFeedback(
                        isNewCategory ? 'Category added!' : 'Category updated!'
                      );
                      setTimeout(() => setCategoryFeedback(null), 3000);
                      setEditingCategory(null);
                    }
                  }}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                    {/* Category Image */}
                    <div className="md:col-span-4 flex flex-col items-center">
                      <div className="w-full aspect-[4/3] rounded-xl overflow-hidden bg-white border border-[#B58A42]/40 relative shadow-2xs">
                        <SafeImage
                          src={editingCategory.image || '/assets/images/cat_wedding.jpg'}
                          alt={editingCategory.imageAlt || editingCategory.name || 'Category'}
                          className="w-full h-full object-cover"
                          style={{ objectPosition: editingCategory.imageObjectPosition || '50% 50%' }}
                        />
                      </div>

                      <input
                        type="file"
                        ref={categoryImageInputRef}
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            handleFileUpload(file, (url) => {
                              setEditingCategory((prev) => (prev ? { ...prev, image: url } : null));
                            }, e.currentTarget);
                          }
                        }}
                      />

                      <button
                        type="button"
                        onClick={() => categoryImageInputRef.current?.click()}
                        disabled={uploadingImage}
                        className="mt-2.5 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg border border-[#B58A42]/50 bg-white text-xs font-semibold text-[#682D42] hover:bg-[#FFF8EE] transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5 text-[#B58A42]" />
                        <span>{uploadingImage ? `Uploading ${uploadProgress ?? 0}%` : 'Change image'}</span>
                      </button>
                      <button type="button" onClick={() => openMediaPicker('category')} className="mt-1 rounded-lg border border-[#B58A42]/50 px-3 py-1.5 text-xs font-semibold text-[#682D42] hover:bg-[#F6DCE3]/40">
                        Choose from media library
                      </button>
                    </div>

                    {/* Inputs */}
                    <div className="md:col-span-8 space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#682D42] mb-1">
                          Category name *
                        </label>
                        <input
                          type="text"
                          value={editingCategory.name || ''}
                          onChange={(e) =>
                            setEditingCategory({ ...editingCategory, name: e.target.value })
                          }
                          required
                          className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42] focus:outline-none"
                          placeholder="e.g. Wedding Essentials"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#682D42] mb-1">
                          Image alt text
                          <input value={editingCategory.imageAlt || ''} maxLength={300} onChange={(event) => setEditingCategory((previous) => previous ? { ...previous, imageAlt: event.target.value } : previous)} placeholder={editingCategory.name || 'Describe the category image'} className="mt-1 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 py-2 text-xs font-normal" />
                        </label>
                        <div className="mt-3 grid grid-cols-2 gap-3">
                        {(['Horizontal', 'Vertical'] as const).map((axisLabel, axisIndex) => (
                          <label key={axisLabel} className="block text-xs font-semibold text-[#682D42]">
                            {axisLabel} focal point
                            <input type="range" min="0" max="100" value={Number.parseFloat((editingCategory.imageObjectPosition || '50% 50%').split(/\s+/)[axisIndex])} onChange={(event) => {
                              const position = (editingCategory.imageObjectPosition || '50% 50%').split(/\s+/);
                              position[axisIndex] = `${event.target.value}%`;
                              setEditingCategory((previous) => previous ? { ...previous, imageObjectPosition: position.join(' ') } : previous);
                            }} className="mt-1 block w-full accent-[#682D42]" />
                          </label>
                        ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#682D42] mb-1">
                          Display order *
                        </label>
                        <input
                          type="number"
                          value={editingCategory.displayOrder || 1}
                          onChange={(e) =>
                            setEditingCategory({
                              ...editingCategory,
                              displayOrder: Number(e.target.value),
                            })
                          }
                          required
                          className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42] focus:outline-none"
                        />
                      </div>

                      <div className="pt-2">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <span className="text-xs font-semibold text-[#682D42]">
                            Visible on website
                          </span>
                          <input
                            type="checkbox"
                            checked={editingCategory.isVisible !== false}
                            onChange={(e) =>
                              setEditingCategory({
                                ...editingCategory,
                                isVisible: e.target.checked,
                              })
                            }
                            className="w-4 h-4 accent-[#682D42] rounded"
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#B58A42]/20">
                    <button
                      type="button"
                      onClick={() => setEditingCategory(null)}
                      className="px-4 py-2 rounded-lg border border-[#B58A42]/50 bg-white text-xs font-semibold text-[#352D2F]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={categorySaving}
                      className="px-5 py-2 rounded-lg bg-[#682D42] text-[#FFF8EE] text-xs font-semibold hover:bg-[#4F1E30] shadow-xs"
                    >
                      {categorySaving ? 'Saving...' : 'Save Category'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: WEBSITE SETTINGS */}
        {activeTab === 'orders' && (
          <AdminOrders
            products={products}
            defaultDeliveryCharge={settings.shippingCharge ?? 0}
          />
        )}

        {activeTab === 'media' && (
          <MediaManager settings={settings} onSaveSlot={onSaveMediaSlot} />
        )}

        {activeTab === 'settings' && (
          <div className="w-full min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
            {/* Header */}
            <div>
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#682D42]">
                Website Settings
              </h1>
              <p className="text-xs sm:text-sm text-[#352D2F]/70 mt-0.5">
                Update your homepage and store contact details.
              </p>
            </div>

            {settingsFeedback && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                <Check className="w-4 h-4" />
                <span>{settingsFeedback}</span>
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (
                  localSettings.instagramUrl &&
                  (!localSettings.instagramUrl.trim().startsWith('https://') ||
                    !localSettings.instagramUrl.includes('instagram.com'))
                ) {
                  alert('Please enter a valid HTTPS Instagram profile URL (e.g. https://www.instagram.com/krishnatracer)');
                  return;
                }
                setSettingsSaving(true);
                const changedSettings = Object.fromEntries(
                  Object.entries(localSettings).filter(([key, value]) =>
                    JSON.stringify(value) !== JSON.stringify(settings[key as keyof WebsiteSettings])
                  )
                ) as Partial<WebsiteSettings>;
                const ok = await onSaveSettings(changedSettings);
                setSettingsSaving(false);
                if (ok) {
                  setSettingsFeedback('Website settings saved successfully!');
                  setTimeout(() => setSettingsFeedback(null), 3000);
                }
              }}
              className="space-y-6"
            >
              {/* Hidden file upload inputs */}
              <input
                type="file"
                ref={heroImageInputRef}
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    handleFileUpload(file, (url) => {
                      setLocalSettings((prev) => ({ ...prev, heroImage: url }));
                    }, e.currentTarget);
                  }
                }}
              />
              <input
                type="file"
                ref={storyImageInputRef}
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    handleFileUpload(file, (url) => {
                      setLocalSettings((prev) => ({ ...prev, storyImage: url }));
                    }, e.currentTarget);
                  }
                }}
              />
              <input
                type="file"
                ref={shopPhotoInputRef}
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    handleFileUpload(file, (url) => {
                      setLocalSettings((prev) => ({ ...prev, visitShopPhoto: url }));
                    }, e.currentTarget);
                  }
                }}
              />
              <input
                type="file"
                ref={videoPosterInputRef}
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file && activeVideoEditIndex !== null) {
                    handleFileUpload(file, (url) => {
                      handleUpdateVideoItem(activeVideoEditIndex, { posterImage: url });
                    }, e.currentTarget);
                  }
                }}
              />
              <input
                type="file"
                ref={videoFileInputRef}
                accept="video/mp4,video/webm"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file && activeVideoEditIndex !== null) {
                    const videoIndex = activeVideoEditIndex;
                    setUploadingVideoIndex(videoIndex);
                    void handleFileUpload(file, (url) => {
                      handleUpdateVideoItem(videoIndex, { videoUrl: url });
                    }, e.currentTarget).finally(() => setUploadingVideoIndex(null));
                  }
                }}
              />

              <div className="space-y-6">
                {/* 1. HOMEPAGE HERO PANEL */}
                <div className="rounded-2xl bg-[#F6DCE3]/30 border border-[#B58A42]/40 shadow-xs overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleSection('hero')}
                    className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#F6DCE3]/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#682D42] text-[#FFF8EE] flex items-center justify-center font-bold text-xs">
                        1
                      </div>
                      <div>
                        <h2 className="font-serif text-base sm:text-lg font-bold text-[#682D42]">
                          Homepage Hero
                        </h2>
                        <p className="text-[11px] text-[#352D2F]/70">
                          Main continuous hero banner, headline, and supporting statement
                        </p>
                      </div>
                    </div>
                    {expandedSections.hero ? (
                      <ChevronUp className="w-5 h-5 text-[#682D42]" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-[#682D42]" />
                    )}
                  </button>

                  {expandedSections.hero && (
                    <div className="p-5 sm:p-6 border-t border-[#B58A42]/20 space-y-4 bg-white/40">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        <div className="space-y-2">
                          <label className="block text-xs font-semibold text-[#682D42]">
                            Hero photograph
                          </label>
                          <div className="w-full aspect-[4/3] rounded-xl overflow-hidden bg-white border border-[#B58A42]/40 relative shadow-inner">
                            <SafeImage
                              src={localSettings.heroImage}
                              alt="Hero Preview"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => heroImageInputRef.current?.click()}
                            disabled={uploadingImage}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#B58A42]/50 bg-white text-xs font-semibold text-[#682D42] hover:bg-[#FFF8EE] transition-colors"
                          >
                            <Upload className="w-3.5 h-3.5 text-[#B58A42]" />
                            <span>{uploadingImage ? `Uploading ${uploadProgress ?? 0}%` : 'Change hero image'}</span>
                          </button>
                        </div>

                        <div className="md:col-span-2 space-y-4">
                          <div>
                            <label className="block text-xs font-semibold text-[#682D42] mb-1">
                              Headline *
                            </label>
                            <input
                              type="text"
                              value={localSettings.heroHeadline}
                              onChange={(e) =>
                                setLocalSettings({ ...localSettings, heroHeadline: e.target.value })
                              }
                              required
                              className="w-full px-3.5 py-2.5 rounded-lg border border-[#B58A42]/40 bg-white text-xs sm:text-sm focus:ring-1 focus:ring-[#682D42] focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-[#682D42] mb-1">
                              Supporting text *
                            </label>
                            <textarea
                              rows={3}
                              value={localSettings.heroSupportingText}
                              onChange={(e) =>
                                setLocalSettings({
                                  ...localSettings,
                                  heroSupportingText: e.target.value,
                                })
                              }
                              required
                              className="w-full px-3.5 py-2.5 rounded-lg border border-[#B58A42]/40 bg-white text-xs sm:text-sm focus:ring-1 focus:ring-[#682D42] focus:outline-none"
                            />
                          </div>
                          <p className="text-[11px] text-[#352D2F]/65 italic">
                            ⓘ The hero is rendered as a single continuous full-width composition with a delicate cream fade into the photo.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. PRODUCT VIDEOS PANEL */}
                <div className="rounded-2xl bg-[#F6DCE3]/30 border border-[#B58A42]/40 shadow-xs overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleSection('videos')}
                    className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#F6DCE3]/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#682D42] text-[#FFF8EE] flex items-center justify-center font-bold text-xs">
                        2
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="font-serif text-base sm:text-lg font-bold text-[#682D42]">
                            A Closer Look — Product Videos
                          </h2>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              localSettings.showVideosSection !== false
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-stone-200 text-stone-600'
                            }`}
                          >
                            {localSettings.showVideosSection !== false ? 'Active' : 'Hidden'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#352D2F]/70">
                          Portrait video showcases with native modal player (up to 4 items). Upload MP4 or WebM files up to 25 MiB; progress and upload errors are shown here.
                        </p>
                      </div>
                    </div>
                    {expandedSections.videos ? (
                      <ChevronUp className="w-5 h-5 text-[#682D42]" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-[#682D42]" />
                    )}
                  </button>

                  {expandedSections.videos && (
                    <div className="p-5 sm:p-6 border-t border-[#B58A42]/20 space-y-5 bg-white/40">
                      <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-[#B58A42]/20">
                        <label className="flex items-center gap-2 text-xs font-semibold text-[#682D42] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={localSettings.showVideosSection !== false}
                            onChange={(e) =>
                              setLocalSettings((prev) => ({
                                ...prev,
                                showVideosSection: e.target.checked,
                              }))
                            }
                            className="w-4 h-4 text-[#682D42] rounded accent-[#682D42]"
                          />
                          <span>Show Product Videos section on homepage</span>
                        </label>

                        {(localSettings.productVideos || []).length < 4 && (
                          <button
                            type="button"
                            onClick={handleAddVideoItem}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#682D42] text-[#FFF8EE] text-xs font-semibold hover:bg-[#4F1E30]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Video Item ({ (localSettings.productVideos || []).length }/4)</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#682D42] mb-1">
                            Section Heading
                          </label>
                          <input
                            type="text"
                            value={localSettings.videosHeading || 'A closer look'}
                            onChange={(e) =>
                              setLocalSettings((prev) => ({
                                ...prev,
                                videosHeading: e.target.value,
                              }))
                            }
                            className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#682D42] mb-1">
                            Section Subtitle
                          </label>
                          <input
                            type="text"
                            value={localSettings.videosSubtitle || 'The details make all the difference.'}
                            onChange={(e) =>
                              setLocalSettings((prev) => ({
                                ...prev,
                                videosSubtitle: e.target.value,
                              }))
                            }
                            className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42]"
                          />
                        </div>
                      </div>

                      {/* Video Cards List */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 w-full min-w-0">
                        {(localSettings.productVideos || []).map((vid, idx) => (
                          <div
                            key={vid.id || idx}
                            className="p-4 rounded-xl border border-[#B58A42]/35 bg-[#FFF8EE] space-y-3.5 shadow-xs w-full max-w-full box-border min-w-0"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#B58A42]/20 pb-2.5 min-w-0">
                              <span className="text-xs font-bold text-[#682D42] flex items-center gap-1.5 shrink-0">
                                <Film className="w-3.5 h-3.5 text-[#B58A42]" />
                                Video #{idx + 1}
                              </span>

                              <div className="flex items-center gap-2.5 shrink-0">
                                <button type="button" onClick={() => moveVideoItem(idx, -1)} disabled={idx === 0} title="Move video earlier" aria-label={`Move video ${idx + 1} earlier`} className="rounded p-1 text-[#682D42] hover:bg-[#F6DCE3] disabled:opacity-35"><ChevronUp className="h-4 w-4" /></button>
                                <button type="button" onClick={() => moveVideoItem(idx, 1)} disabled={idx === (localSettings.productVideos || []).length - 1} title="Move video later" aria-label={`Move video ${idx + 1} later`} className="rounded p-1 text-[#682D42] hover:bg-[#F6DCE3] disabled:opacity-35"><ChevronDown className="h-4 w-4" /></button>
                                <label className="flex items-center gap-1.5 text-[11px] text-[#352D2F]/80 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={vid.isVisible}
                                    onChange={(e) =>
                                      handleUpdateVideoItem(idx, { isVisible: e.target.checked })
                                    }
                                    className="accent-[#682D42] w-3.5 h-3.5"
                                  />
                                  <span>{vid.isVisible ? 'Visible' : 'Hidden'}</span>
                                </label>

                                {(localSettings.productVideos || []).length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteVideoItem(idx)}
                                    className="p-1 rounded text-red-600 hover:bg-red-50 transition-colors"
                                    title="Delete video"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                              </div>

                            {/* Stack poster above form fields on narrow mobile, side-by-side on sm+ */}
                            <div className="flex flex-col sm:flex-row gap-3.5 sm:gap-4 items-start w-full max-w-full min-w-0 box-border">
                              {/* Poster Area */}
                              <div className="flex items-center sm:items-start gap-3 w-full sm:w-auto shrink-0 min-w-0">
                                <div className="w-20 aspect-[3/4] rounded-lg overflow-hidden bg-stone-100 border border-[#B58A42]/40 shrink-0 relative group">
                                  <SafeImage
                                    src={vid.posterImage}
                                    alt={vid.posterAlt || vid.title}
                                    className="w-full h-full object-cover"
                                    style={{ objectPosition: vid.posterObjectPosition || '50% 50%' }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveVideoEditIndex(idx);
                                      videoPosterInputRef.current?.click();
                                    }}
                                    className="absolute inset-0 bg-black/40 text-white flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-[9px] font-medium"
                                  >
                                    <Upload className="w-3.5 h-3.5 mb-0.5" />
                                    Poster
                                  </button>
                                </div>

                                {/* Poster control buttons on mobile */}
                                <div className="flex flex-col gap-1.5 sm:hidden min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveVideoEditIndex(idx);
                                      videoPosterInputRef.current?.click();
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#B58A42]/50 bg-white text-xs font-medium text-[#682D42] hover:bg-[#FFF8EE]"
                                  >
                                    <Upload className="w-3 h-3 text-[#B58A42]" />
                                    <span>Change poster</span>
                                  </button>
                                  <button type="button" onClick={() => {
                                    setActiveVideoEditIndex(idx);
                                    openMediaPicker('video-poster');
                                  }} className="rounded border border-[#B58A42]/50 bg-white px-2.5 py-1 text-xs text-[#682D42]">Media library</button>
                                  <span className="text-[11px] text-[#352D2F]/65 font-medium">
                                    Order: #{vid.displayOrder}
                                  </span>
                                </div>
                              </div>

                              {/* Form Fields: full width, no overflow */}
                              <div className="flex-1 w-full max-w-full min-w-0 space-y-2.5 text-xs box-border">
                                <div className="w-full min-w-0">
                                  <label className="block text-[11px] font-semibold text-[#682D42] mb-1">
                                    Title *
                                  </label>
                                  <input
                                    type="text"
                                    value={vid.title}
                                    onChange={(e) =>
                                      handleUpdateVideoItem(idx, { title: e.target.value })
                                    }
                                    required
                                    className="w-full max-w-full box-border px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs text-[#352D2F] focus:ring-1 focus:ring-[#682D42] focus:outline-none"
                                    placeholder="e.g. Lace detailing"
                                  />
                                </div>
                                <label className="block text-[11px] font-semibold text-[#682D42]">
                                  Poster alt text
                                  <input value={vid.posterAlt || ''} maxLength={300} onChange={(event) => handleUpdateVideoItem(idx, { posterAlt: event.target.value })} className="mt-1 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 py-2 text-xs font-normal" placeholder={vid.title} />
                                </label>
                                {(['Horizontal', 'Vertical'] as const).map((axisLabel, axisIndex) => (
                                  <label key={axisLabel} className="block text-[11px] font-semibold text-[#682D42]">
                                    Poster {axisLabel.toLowerCase()} focal point
                                    <input type="range" min="0" max="100" value={Number.parseFloat((vid.posterObjectPosition || '50% 50%').split(/\s+/)[axisIndex])} onChange={(event) => {
                                      const position = (vid.posterObjectPosition || '50% 50%').split(/\s+/);
                                      position[axisIndex] = `${event.target.value}%`;
                                      handleUpdateVideoItem(idx, { posterObjectPosition: position.join(' ') });
                                    }} className="mt-1 block w-full accent-[#682D42]" />
                                  </label>
                                ))}

                                <div className="w-full min-w-0 space-y-1.5">
                                  <label className="block text-[11px] font-semibold text-[#682D42] mb-0.5">
                                    Video file / URL
                                  </label>
                                  <input
                                    type="text"
                                    value={vid.videoUrl}
                                    onChange={(e) =>
                                      handleUpdateVideoItem(idx, { videoUrl: e.target.value })
                                    }
                                    className="w-full max-w-full box-border px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs text-[#352D2F] focus:ring-1 focus:ring-[#682D42] focus:outline-none"
                                    placeholder="e.g. /assets/videos/lace_detailing.mp4"
                                  />
                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 w-full min-w-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveVideoEditIndex(idx);
                                        openMediaPicker('video-file');
                                      }}
                                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#B58A42]/50 bg-white px-3 py-1.5 text-xs font-semibold text-[#682D42]"
                                    >
                                      Choose video
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveVideoEditIndex(idx);
                                        videoFileInputRef.current?.click();
                                      }}
                                      disabled={uploadingImage}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B58A42]/50 bg-white text-xs font-semibold text-[#682D42] hover:bg-[#F6DCE3]/40 transition-colors shadow-2xs shrink-0 disabled:opacity-50"
                                    >
                                      <Upload className="w-3.5 h-3.5 text-[#B58A42]" />
                                      <span>{uploadingVideoIndex === idx ? `Uploading ${uploadProgress ?? 0}%` : 'Upload MP4 / WebM'}</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveVideoEditIndex(idx);
                                        openMediaPicker('video-poster');
                                      }}
                                      className="hidden sm:inline-block text-[11px] text-[#B58A42] hover:underline"
                                    >
                                      Change poster image
                                    </button>

                                    <span className="hidden sm:inline-block text-[11px] text-[#352D2F]/65 font-medium ml-auto">
                                      Order: #{vid.displayOrder}
                                    </span>
                                  </div>
                                  {uploadingVideoIndex === idx && uploadProgress !== null && (
                                    <div role="status" className="space-y-1">
                                      <div className="flex justify-between text-[11px] text-[#682D42]"><span>Uploading video…</span><span>{uploadProgress}%</span></div>
                                      <progress max={100} value={uploadProgress} className="h-2 w-full accent-[#682D42]" />
                                    </div>
                                  )}
                                  {vid.videoUrl && (
                                    <video
                                      src={vid.videoUrl}
                                      poster={vid.posterImage || undefined}
                                      controls
                                      preload="metadata"
                                      playsInline
                                      aria-label={`Preview ${vid.title || `video ${idx + 1}`}`}
                                      className="mt-2 aspect-video w-full max-w-md rounded-lg border border-[#B58A42]/35 bg-[#352D2F] object-contain"
                                    />
                                  )}
                                </div>
                                <div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-[#B58A42]/20 pt-2">
                                  <label className="flex items-center gap-1.5 text-[11px] text-[#352D2F]"><input type="checkbox" checked={vid.autoPlay !== false} onChange={(event) => handleUpdateVideoItem(idx, { autoPlay: event.target.checked, ...(event.target.checked ? { muted: true } : {}) })} className="accent-[#682D42]" />Autoplay when opened</label>
                                  <label className="flex items-center gap-1.5 text-[11px] text-[#352D2F]"><input type="checkbox" checked={vid.muted !== false} onChange={(event) => handleUpdateVideoItem(idx, { muted: event.target.checked })} disabled={vid.autoPlay !== false} className="accent-[#682D42] disabled:opacity-50" />Muted{vid.autoPlay !== false ? ' (required for autoplay)' : ''}</label>
                                  <label className="flex items-center gap-1.5 text-[11px] text-[#352D2F]"><input type="checkbox" checked={vid.loop === true} onChange={(event) => handleUpdateVideoItem(idx, { loop: event.target.checked })} className="accent-[#682D42]" />Loop video</label>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. SHORT BRAND STORY PANEL */}
                <div className="rounded-2xl bg-[#F6DCE3]/30 border border-[#B58A42]/40 shadow-xs overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleSection('story')}
                    className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#F6DCE3]/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#682D42] text-[#FFF8EE] flex items-center justify-center font-bold text-xs">
                        3
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="font-serif text-base sm:text-lg font-bold text-[#682D42]">
                            Since 1955, in Tilak Nagar — Short Story
                          </h2>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              localSettings.showStorySection !== false
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-stone-200 text-stone-600'
                            }`}
                          >
                            {localSettings.showStorySection !== false ? 'Active' : 'Hidden'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#352D2F]/70">
                          Editorial heritage feature with shop detail photograph and link to Our Story
                        </p>
                      </div>
                    </div>
                    {expandedSections.story ? (
                      <ChevronUp className="w-5 h-5 text-[#682D42]" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-[#682D42]" />
                    )}
                  </button>

                  {expandedSections.story && (
                    <div className="p-5 sm:p-6 border-t border-[#B58A42]/20 space-y-4 bg-white/40">
                      <label className="flex items-center gap-2 text-xs font-semibold text-[#682D42] cursor-pointer pb-2 border-b border-[#B58A42]/20">
                        <input
                          type="checkbox"
                          checked={localSettings.showStorySection !== false}
                          onChange={(e) =>
                            setLocalSettings((prev) => ({
                              ...prev,
                              showStorySection: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 text-[#682D42] rounded accent-[#682D42]"
                        />
                        <span>Show Short Story section on homepage</span>
                      </label>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        <div className="space-y-2">
                          <label className="block text-xs font-semibold text-[#682D42]">
                            Story image
                          </label>
                          <div className="w-full aspect-[16/10] rounded-xl overflow-hidden bg-white border border-[#B58A42]/40 relative shadow-inner">
                            <SafeImage
                              src={localSettings.storyImage || '/assets/images/story_shop_detail.jpg'}
                              alt="Story Preview"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => storyImageInputRef.current?.click()}
                            disabled={uploadingImage}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#B58A42]/50 bg-white text-xs font-semibold text-[#682D42] hover:bg-[#FFF8EE]"
                          >
                            <Upload className="w-3.5 h-3.5 text-[#B58A42]" />
                            <span>{uploadingImage ? `Uploading ${uploadProgress ?? 0}%` : 'Change story image'}</span>
                          </button>
                        </div>

                        <div className="md:col-span-2 space-y-3">
                          <div>
                            <label className="block text-xs font-semibold text-[#682D42] mb-1">
                              Headline *
                            </label>
                            <input
                              type="text"
                              value={localSettings.storyHeading || 'Since 1955, in Tilak Nagar.'}
                              onChange={(e) =>
                                setLocalSettings((prev) => ({
                                  ...prev,
                                  storyHeading: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42]"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-[#682D42] mb-1">
                              Description *
                            </label>
                            <textarea
                              rows={4}
                              value={
                                localSettings.storyDescription ||
                                'Wedding traditions, festive moments and the little details that make them special.\n\nFrom ceremonial thalis and divine shringaar to intricate laces and borders, we bring together generations of festive craft in Tilak Nagar.'
                              }
                              onChange={(e) =>
                                setLocalSettings((prev) => ({
                                  ...prev,
                                  storyDescription: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42]"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* 4. PHOTO ENQUIRY PANEL */}
                <div className="rounded-2xl bg-[#F6DCE3]/30 border border-[#B58A42]/40 shadow-xs overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleSection('photoEnquiry')}
                    className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#F6DCE3]/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#682D42] text-[#FFF8EE] flex items-center justify-center font-bold text-xs">
                        4
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="font-serif text-base sm:text-lg font-bold text-[#682D42]">
                            Looking for Something Specific? — Photo Enquiry
                          </h2>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              localSettings.showPhotoEnquirySection !== false
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-stone-200 text-stone-600'
                            }`}
                          >
                            {localSettings.showPhotoEnquirySection !== false ? 'Active' : 'Hidden'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#352D2F]/70">
                          Baby pink callout band allowing customers to send a sample photo on WhatsApp
                        </p>
                      </div>
                    </div>
                    {expandedSections.photoEnquiry ? (
                      <ChevronUp className="w-5 h-5 text-[#682D42]" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-[#682D42]" />
                    )}
                  </button>

                  {expandedSections.photoEnquiry && (
                    <div className="p-5 sm:p-6 border-t border-[#B58A42]/20 space-y-4 bg-white/40">
                      <label className="flex items-center gap-2 text-xs font-semibold text-[#682D42] cursor-pointer pb-2 border-b border-[#B58A42]/20">
                        <input
                          type="checkbox"
                          checked={localSettings.showPhotoEnquirySection !== false}
                          onChange={(e) =>
                            setLocalSettings((prev) => ({
                              ...prev,
                              showPhotoEnquirySection: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 text-[#682D42] rounded accent-[#682D42]"
                        />
                        <span>Show WhatsApp Photo Enquiry banner on homepage</span>
                      </label>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#682D42] mb-1">
                            Heading *
                          </label>
                          <input
                            type="text"
                            value={localSettings.photoEnquiryHeading || 'Looking for something specific?'}
                            onChange={(e) =>
                              setLocalSettings((prev) => ({
                                ...prev,
                                photoEnquiryHeading: e.target.value,
                              }))
                            }
                            className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#682D42] mb-1">
                            Button Label *
                          </label>
                          <input
                            type="text"
                            value={localSettings.photoEnquiryButtonText || 'Send a Photo on WhatsApp'}
                            onChange={(e) =>
                              setLocalSettings((prev) => ({
                                ...prev,
                                photoEnquiryButtonText: e.target.value,
                              }))
                            }
                            className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42]"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-xs font-semibold text-[#682D42] mb-1">
                            Supporting text *
                          </label>
                          <input
                            type="text"
                            value={
                              localSettings.photoEnquiryText ||
                              'Send us a photo of the design or product on WhatsApp. Ask us about availability.'
                            }
                            onChange={(e) =>
                              setLocalSettings((prev) => ({
                                ...prev,
                                photoEnquiryText: e.target.value,
                              }))
                            }
                            className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42]"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* 5. VISIT KRISHNA TRACER PANEL */}
                <div className="rounded-2xl bg-[#F6DCE3]/30 border border-[#B58A42]/40 shadow-xs overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleSection('visit')}
                    className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#F6DCE3]/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#682D42] text-[#FFF8EE] flex items-center justify-center font-bold text-xs">
                        5
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="font-serif text-base sm:text-lg font-bold text-[#682D42]">
                            Visit Krishna Tracer Section
                          </h2>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              localSettings.showVisitSection !== false
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-stone-200 text-stone-600'
                            }`}
                          >
                            {localSettings.showVisitSection !== false ? 'Active' : 'Hidden'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#352D2F]/70">
                          Physical store showcase with directions, store hours, and optional shop photo
                        </p>
                      </div>
                    </div>
                    {expandedSections.visit ? (
                      <ChevronUp className="w-5 h-5 text-[#682D42]" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-[#682D42]" />
                    )}
                  </button>

                  {expandedSections.visit && (
                    <div className="p-5 sm:p-6 border-t border-[#B58A42]/20 space-y-4 bg-white/40">
                      <label className="flex items-center gap-2 text-xs font-semibold text-[#682D42] cursor-pointer pb-2 border-b border-[#B58A42]/20">
                        <input
                          type="checkbox"
                          checked={localSettings.showVisitSection !== false}
                          onChange={(e) =>
                            setLocalSettings((prev) => ({
                              ...prev,
                              showVisitSection: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 text-[#682D42] rounded accent-[#682D42]"
                        />
                        <span>Show Visit section on homepage</span>
                      </label>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {/* Shop Photo Area */}
                        <div>
                          <label className="block text-xs font-semibold text-[#682D42] mb-1.5">
                            Shop photograph (Optional)
                          </label>

                          {localSettings.visitShopPhoto ? (
                            <div className="space-y-2">
                              <div className="w-full aspect-[16/10] rounded-xl overflow-hidden bg-white border border-[#B58A42]/40 relative">
                                <SafeImage
                                  src={localSettings.visitShopPhoto}
                                  alt="Shop Front"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => shopPhotoInputRef.current?.click()}
                                  className="px-3 py-1.5 rounded-lg border border-[#B58A42]/50 bg-white text-xs font-semibold text-[#682D42] hover:bg-[#FFF8EE]"
                                >
                                  Change photo
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLocalSettings((prev) => ({ ...prev, visitShopPhoto: '' }))
                                  }
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50"
                                >
                                  Remove photo
                                </button>
                              </div>
                            </div>
                          ) : (
                            /* Visual dashed placeholder as shown in admin reference */
                            <div className="border-2 border-dashed border-[#B58A42]/50 rounded-xl p-6 bg-[#FFF8EE] flex flex-col items-center justify-center text-center space-y-2">
                              <div className="w-10 h-10 rounded-full bg-[#F6DCE3] text-[#682D42] flex items-center justify-center">
                                <Camera className="w-5 h-5" />
                              </div>
                              <span className="text-xs font-semibold text-[#682D42]">
                                Your shop photo
                              </span>
                              <p className="text-[11px] text-[#352D2F]/65 max-w-xs">
                                Upload an actual photo of Krishna Tracer in Tilak Nagar, or leave blank to show a clean typography layout on the website.
                              </p>
                              <button
                                type="button"
                                onClick={() => shopPhotoInputRef.current?.click()}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#682D42] text-[#FFF8EE] text-xs font-semibold hover:bg-[#4F1E30]"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>Upload Shop Photo</span>
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Text Fields */}
                        <div className="space-y-3">
                          <div>
                            <label className="block text-xs font-semibold text-[#682D42] mb-1">
                              Section Heading
                            </label>
                            <input
                              type="text"
                              value={localSettings.visitHeading || 'Visit Krishna Tracer'}
                              onChange={(e) =>
                                setLocalSettings((prev) => ({
                                  ...prev,
                                  visitHeading: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42]"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-[#682D42] mb-1">
                              Google Maps Directions URL
                            </label>
                            <input
                              type="text"
                              value={
                                localSettings.visitDirectionsUrl ||
                                'https://maps.google.com/?q=Krishna+Tracer+Tilak+Nagar+New+Delhi'
                              }
                              onChange={(e) =>
                                setLocalSettings((prev) => ({
                                  ...prev,
                                  visitDirectionsUrl: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42]"
                            />
                          </div>

                          <div className="p-3 rounded-lg bg-[#FFF8EE] border border-[#B58A42]/30 text-[11px] text-[#352D2F]/75 space-y-1">
                            <span className="font-semibold text-[#682D42] block">Live Website Behaviour:</span>
                            <p>
                              If no shop photo is uploaded, the public homepage renders a neat, centered text presentation with Tilak Nagar address, hours, directions link, and direct WhatsApp chat.
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* 6. STORE CONTACT & SOCIAL PANEL */}
                <div className="rounded-2xl bg-[#F6DCE3]/30 border border-[#B58A42]/40 shadow-xs overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleSection('contact')}
                    className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#F6DCE3]/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#682D42] text-[#FFF8EE] flex items-center justify-center font-bold text-xs">
                        6
                      </div>
                      <div>
                        <h2 className="font-serif text-base sm:text-lg font-bold text-[#682D42]">
                          Store Contact, Hours & Social
                        </h2>
                        <p className="text-[11px] text-[#352D2F]/70">
                          WhatsApp order numbers, phone numbers, physical address, timings, and Instagram
                        </p>
                      </div>
                    </div>
                    {expandedSections.contact ? (
                      <ChevronUp className="w-5 h-5 text-[#682D42]" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-[#682D42]" />
                    )}
                  </button>

                  {expandedSections.contact && (
                    <div className="p-5 sm:p-6 border-t border-[#B58A42]/20 space-y-4 bg-white/40">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#682D42] mb-1">
                            WhatsApp order number *
                          </label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-emerald-600">
                              <MessageCircle className="w-4 h-4" />
                            </div>
                            <input
                              type="text"
                              value={localSettings.whatsappNumber}
                              onChange={(e) =>
                                setLocalSettings({ ...localSettings, whatsappNumber: e.target.value })
                              }
                              required
                              className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42] focus:outline-none"
                              placeholder="+91 98912 99770"
                            />
                          </div>
                          <span className="text-[10px] text-[#352D2F]/65 block mt-1 italic">
                            ⓘ All product enquiries and photo requests route to this WhatsApp number.
                          </span>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#682D42] mb-1">
                            Instagram URL *
                          </label>
                          <input
                            type="url"
                            value={localSettings.instagramUrl || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setLocalSettings({
                                ...localSettings,
                                instagramUrl: val,
                              });
                            }}
                            required
                            className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42] focus:outline-none"
                            placeholder="https://www.instagram.com/krishnatracer"
                          />
                          {/* Live validation feedback */}
                          {localSettings.instagramUrl && localSettings.instagramUrl.trim().length > 0 ? (
                            localSettings.instagramUrl.trim().startsWith('https://') &&
                            localSettings.instagramUrl.includes('instagram.com') ? (
                              <span className="text-[10px] text-emerald-700 flex items-center gap-1 mt-1 font-medium">
                                <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                                Valid HTTPS Instagram profile URL (destination for footer button &ldquo;Krishna Tracers&rdquo;)
                              </span>
                            ) : (
                              <span className="text-[10px] text-amber-700 flex items-center gap-1 mt-1">
                                <AlertCircle className="w-3 h-3 text-amber-600 shrink-0" />
                                Must be a valid HTTPS URL on instagram.com (e.g. https://www.instagram.com/krishnatracer)
                              </span>
                            )
                          ) : (
                            <span className="text-[10px] text-[#352D2F]/65 block mt-1 italic">
                              ⓘ The footer displays the label &ldquo;Krishna Tracers&rdquo; linking to this destination.
                            </span>
                          )}
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#682D42] mb-1">
                            Primary call number *
                          </label>
                          <input
                            type="text"
                            value={localSettings.primaryCallNumber}
                            onChange={(e) =>
                              setLocalSettings({
                                ...localSettings,
                                primaryCallNumber: e.target.value,
                              })
                            }
                            required
                            className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#682D42] mb-1">
                            Secondary call number
                          </label>
                          <input
                            type="text"
                            value={localSettings.secondaryCallNumber}
                            onChange={(e) =>
                              setLocalSettings({
                                ...localSettings,
                                secondaryCallNumber: e.target.value,
                              })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42] focus:outline-none"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-xs font-semibold text-[#682D42] mb-1">
                            Address *
                          </label>
                          <textarea
                            rows={3}
                            value={localSettings.address}
                            onChange={(e) =>
                              setLocalSettings({ ...localSettings, address: e.target.value })
                            }
                            required
                            className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42] focus:outline-none"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label htmlFor="privacy-policy-content" className="block text-xs font-semibold text-[#682D42] mb-1">
                            Privacy Policy content
                          </label>
                          <textarea
                            id="privacy-policy-content"
                            rows={12}
                            value={localSettings.privacyPolicy || ''}
                            onChange={(e) => setLocalSettings({ ...localSettings, privacyPolicy: e.target.value })}
                            className="w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 py-2 text-xs leading-relaxed focus:ring-1 focus:ring-[#682D42] focus:outline-none"
                            aria-describedby="privacy-policy-content-help"
                          />
                          <p id="privacy-policy-content-help" className="mt-1 text-[10px] text-[#352D2F]/65">
                            Edit the public policy text here. Use “## ” at the start of a line for a section heading and a blank line between sections.
                          </p>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#682D42] mb-1">
                            Timings *
                          </label>
                          <input
                            type="text"
                            value={localSettings.timings}
                            onChange={(e) =>
                              setLocalSettings({ ...localSettings, timings: e.target.value })
                            }
                            required
                            className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#682D42] mb-1">
                            Closed on *
                          </label>
                          <select
                            value={localSettings.closedDay}
                            onChange={(e) =>
                              setLocalSettings({ ...localSettings, closedDay: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-[#B58A42]/40 bg-white text-xs focus:ring-1 focus:ring-[#682D42] focus:outline-none"
                          >
                            <option value="Wednesday">Wednesday</option>
                            <option value="Sunday">Sunday</option>
                            <option value="Monday">Monday</option>
                            <option value="Tuesday">Tuesday</option>
                            <option value="Thursday">Thursday</option>
                            <option value="Friday">Friday</option>
                            <option value="Saturday">Saturday</option>
                            <option value="None">None (Open 7 Days)</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                <div className="rounded-2xl bg-[#F6DCE3]/30 border border-[#B58A42]/40 shadow-xs overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleSection('shipping')}
                    className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#F6DCE3]/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#682D42] text-[#FFF8EE] flex items-center justify-center font-bold text-xs">7</div>
                      <div>
                        <h2 className="font-serif text-base sm:text-lg font-bold text-[#682D42]">Delivery &amp; Payments</h2>
                        <p className="text-[11px] text-[#352D2F]/70">Nationwide delivery charges, free-delivery threshold, and Cashfree configuration status</p>
                      </div>
                    </div>
                    {expandedSections.shipping ? <ChevronUp className="w-5 h-5 text-[#682D42]" /> : <ChevronDown className="w-5 h-5 text-[#682D42]" />}
                  </button>
                  {expandedSections.shipping && (
                    <div className="p-5 sm:p-6 border-t border-[#B58A42]/20 space-y-4 bg-white/40">
                      <div className={`rounded-lg border p-3 text-xs ${paymentConfigStatus?.paymentReady ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-amber-300 bg-amber-50 text-amber-900'}`}>
                        <p className="font-semibold">
                          {paymentConfigStatus
                            ? `${paymentConfigStatus.provider} · ${paymentConfigStatus.mode === 'production' ? 'Live mode' : 'Test mode'} · ${paymentConfigStatus.paymentReady ? 'Configured' : 'Not ready'}`
                            : 'Payment configuration status unavailable'}
                        </p>
                        <p className="mt-1">Gateway credentials and live-mode approval must be set as server environment variables. Secret keys are not stored in website settings or sent to browsers.</p>
                        {paymentConfigStatus?.mode === 'production' && <p className="mt-1 font-semibold">Production mode is separately gated by CASHFREE_LIVE_ENABLED and CASHFREE_LIVE_CHECKLIST_COMPLETED.</p>}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <label className="text-xs font-semibold text-[#682D42]">Delivery charge (₹)
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={localSettings.shippingCharge ?? ''}
                            onChange={(e) => setLocalSettings({ ...localSettings, shippingCharge: e.target.value === '' ? undefined : Number(e.target.value) })}
                            placeholder="Required before checkout can be enabled"
                            className="mt-1 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 py-2 text-xs"
                          />
                        </label>
                        <label className="text-xs font-semibold text-[#682D42]">Free delivery from (₹, optional)
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={localSettings.freeShippingThreshold ?? ''}
                            onChange={(e) => setLocalSettings({ ...localSettings, freeShippingThreshold: e.target.value === '' ? null : Number(e.target.value) })}
                            className="mt-1 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 py-2 text-xs"
                          />
                        </label>
                        <label className="text-xs font-semibold text-[#682D42] md:col-span-2">Shipping policy
                          <textarea rows={2} value={localSettings.shippingPolicy || ''} onChange={(e) => setLocalSettings({ ...localSettings, shippingPolicy: e.target.value })} className="mt-1 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 py-2 text-xs" placeholder="Public delivery timing and shipping information" />
                        </label>
                        <label className="text-xs font-semibold text-[#682D42] md:col-span-2">Returns policy
                          <textarea rows={2} value={localSettings.returnsPolicy || ''} onChange={(e) => setLocalSettings({ ...localSettings, returnsPolicy: e.target.value })} className="mt-1 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 py-2 text-xs" placeholder="Public returns and exchange terms" />
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Save Bar */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#B58A42]/20">
                <button
                  type="button"
                  onClick={() => setLocalSettings(settings)}
                  className="px-5 py-2.5 rounded-lg border border-[#B58A42]/50 bg-white text-xs font-semibold text-[#352D2F]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={settingsSaving}
                  className="px-7 py-2.5 rounded-lg bg-[#682D42] text-[#FFF8EE] text-xs font-semibold hover:bg-[#4F1E30] transition-colors shadow-sm disabled:opacity-50"
                >
                  {settingsSaving ? 'Saving Changes...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        )}
        {mediaPickerTarget && (
          <MediaAssetPicker
            imagesOnly={mediaPickerTarget !== 'video-file'}
            videosOnly={mediaPickerTarget === 'video-file'}
            onClose={() => setMediaPickerTarget(null)}
            onSelect={handleMediaAssetSelected}
          />
        )}
      </main>
    </div>
  );
}
