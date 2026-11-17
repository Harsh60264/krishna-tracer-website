import { SafeImage } from '../components/SafeImage';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Search } from 'lucide-react';
import { FloralCorner } from '../components/Ornaments';
import { ProductCard } from '../components/ProductCard';
import { useSiteMedia } from '../components/SiteMediaProvider';
import type { Category, Product, WebsiteSettings } from '../types';

interface CollectionsPageProps {
  categories: Category[];
  products: Product[];
  settings: WebsiteSettings;
  selectedCategoryName?: string | null;
  onSelectCategoryName?: (name: string | null) => void;
  onShopNow: (product: Product) => void;
  onAddToCart: (product: Product, variantId: string | undefined, quantity: number) => boolean;
  onNavigateHome: () => void;
}

function resolveCategoryId(selection: string | null | undefined, categories: Category[]): string | null {
  if (!selection?.trim()) return null;

  const selectedId = categories.find((category) => category.id === selection);
  if (selectedId) return selectedId.id;

  const normalizedSelection = selection.trim().toLowerCase();
  if (normalizedSelection === 'all') return null;

  return (
    categories.find((category) =>
      category.name.trim().toLowerCase() === normalizedSelection ||
      category.slug.toLowerCase() === normalizedSelection
    )?.id ??
    categories.find((category) => category.name.toLowerCase().includes(normalizedSelection))?.id ??
    null
  );
}

export function CollectionsPage({
  categories,
  products,
  settings,
  selectedCategoryName,
  onSelectCategoryName,
  onShopNow,
  onAddToCart,
  onNavigateHome,
}: CollectionsPageProps) {
  const bannerMedia = useSiteMedia('storeBanner');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(() =>
    resolveCategoryId(selectedCategoryName, categories)
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [productsPerPage, setProductsPerPage] = useState(() =>
    window.matchMedia('(min-width: 1024px)').matches ? 12 : 6
  );
  const productGridSectionRef = useRef<HTMLElement>(null);
  const previousPageRef = useRef(1);
  const categoriesWithVisibleProducts = useMemo(
    () => new Set(products.filter((product) => product.isVisible).map((product) => product.categoryId)),
    [products]
  );
  const visibleCategories = useMemo(
    () => categories
      .filter((category) => category.isVisible && categoriesWithVisibleProducts.has(category.id))
      .slice()
      .sort((a, b) => a.displayOrder - b.displayOrder),
    [categories, categoriesWithVisibleProducts]
  );

  useEffect(() => {
    const section = productGridSectionRef.current;
    const updatePageSize = () => {
      const grid = section?.querySelector<HTMLElement>('[data-product-grid]');
      const columns = grid
        ? getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length
        : window.matchMedia('(min-width: 1024px)').matches ? 4 : 2;
      const pageSize = columns * 3;
      setProductsPerPage((current) => current === pageSize ? current : pageSize);
    };
    const observer = new ResizeObserver(updatePageSize);
    if (section) observer.observe(section);
    window.addEventListener('resize', updatePageSize);
    updatePageSize();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updatePageSize);
    };
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeCategoryId, searchQuery]);

  useEffect(() => {
    setActiveCategoryId(resolveCategoryId(selectedCategoryName, categories));
  }, [selectedCategoryName, categories]);

  useEffect(() => {
    if (activeCategoryId !== null && !visibleCategories.some((category) => category.id === activeCategoryId)) {
      setActiveCategoryId(null);
      setCurrentPage(1);
      onSelectCategoryName?.(null);
    }
  }, [activeCategoryId, visibleCategories, onSelectCategoryName]);

  // Combined filtering: category and search query
  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const categoryName = categories.find((category) => category.id === product.categoryId)?.name.toLowerCase() || '';
      const matchesCategory = activeCategoryId === null || product.categoryId === activeCategoryId;

      let matchesSearch = true;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        matchesSearch =
          product.name.toLowerCase().includes(q) ||
          product.description.toLowerCase().includes(q) ||
          categoryName.includes(q);
      }

      return matchesCategory && matchesSearch;
    });
  }, [products, categories, activeCategoryId, searchQuery]);

  const totalPages = Math.ceil(filteredProducts.length / productsPerPage);
  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * productsPerPage;
    return filteredProducts.slice(start, start + productsPerPage);
  }, [filteredProducts, currentPage, productsPerPage]);

  useEffect(() => {
    setCurrentPage((page) => Math.min(page, Math.max(totalPages, 1)));
  }, [totalPages]);

  useEffect(() => {
    if (previousPageRef.current === currentPage) return;
    previousPageRef.current = currentPage;
    productGridSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [currentPage]);

  const handleCategoryClick = (categoryId: string | null) => {
    setActiveCategoryId(categoryId);
    if (onSelectCategoryName) {
      onSelectCategoryName(categoryId);
    }
  };

  return (
    <div className="w-full bg-[#FFF8EE] min-h-screen pb-16">
      {/* 1. CONTINUOUS EDITORIAL BANNER */}
      <section className="relative w-full bg-[#FFF8EE] border-b border-[#B58A42]/25 overflow-hidden">
        {/* Desktop / Tablet continuous layout */}
        <div className="hidden sm:flex relative w-full h-[280px] md:h-[300px] lg:h-[330px] items-center">
          {/* Right Product Photography filling top, bottom and right edges */}
          <div className="absolute inset-y-0 right-0 w-[55%] lg:w-[58%] h-full pointer-events-none overflow-hidden">
            <SafeImage
              src={bannerMedia.url}
              alt={bannerMedia.alt}
              className="w-full h-full object-cover object-left"
              style={{ objectPosition: bannerMedia.objectPosition }}
              loading="eager"
            />
            {/* Soft cream-to-transparent transition on the left edge */}
            <div className="absolute inset-y-0 left-0 w-28 sm:w-36 lg:w-48 bg-gradient-to-r from-[#FFF8EE] via-[#FFF8EE]/85 to-transparent pointer-events-none" />
          </div>

          {/* Left Cream Text Content */}
          <div className="public-container relative z-10">
            <div className="max-w-md lg:max-w-lg relative">
              {/* Botanical sprig top-left */}
              <div className="absolute -top-6 -left-8 pointer-events-none opacity-35">
                <FloralCorner className="w-14 h-14 text-[#B58A42]" />
              </div>

              {/* Breadcrumb */}
              <nav className="flex items-center gap-1.5 text-xs text-[#352D2F]/70 mb-3" aria-label="Breadcrumb">
                <button
                  onClick={onNavigateHome}
                  className="hover:text-[#682D42] transition-colors hover:underline focus:outline-none"
                >
                  Home
                </button>
                <span className="text-[#B58A42]">/</span>
                <span className="text-[#682D42] font-semibold">Store</span>
              </nav>

              {/* Heading */}
              <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-[#682D42] tracking-tight leading-[1.12]">
                Find something beautiful.
              </h1>

              {/* Gold floral divider */}
              <div className="my-2.5 flex items-center gap-2.5 text-[#B58A42]" aria-hidden="true">
                <span className="h-[1px] w-8 sm:w-12 bg-[#B58A42]/60" />
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5 text-[#B58A42] shrink-0">
                  <path
                    d="M12 3 C13.2 7 17 9 19 12 C17 15 13.2 17 12 21 C10.8 17 7 15 5 12 C7 9 10.8 7 12 3 Z"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    fill="currentColor"
                    fillOpacity="0.2"
                  />
                  <circle cx="12" cy="12" r="1.5" fill="currentColor" />
                </svg>
                <span className="h-[1px] w-8 sm:w-12 bg-[#B58A42]/60" />
              </div>

              {/* Supporting text */}
              <p className="text-sm sm:text-base text-[#352D2F]/85 font-normal leading-relaxed">
                Wedding essentials, divine shringaar &amp; thoughtful details.
              </p>
            </div>
          </div>
        </div>

        {/* Mobile Layout strictly following mobile reference board */}
        <div className="sm:hidden w-full pt-16 pb-0 flex flex-col">
          {/* Breadcrumb */}
          <div className="px-4 mb-1.5">
            <nav className="flex items-center gap-1.5 text-xs text-[#352D2F]/70" aria-label="Breadcrumb">
              <button
                onClick={onNavigateHome}
                className="hover:text-[#682D42] transition-colors"
              >
                Home
              </button>
              <span className="text-[#B58A42]">/</span>
              <span className="text-[#682D42] font-semibold">Store</span>
            </nav>
          </div>

          {/* Centered Heading & copy */}
          <div className="px-4 text-center">
            <h1 className="font-serif text-2xl font-bold text-[#682D42] tracking-tight">
              Find something beautiful.
            </h1>
            <div className="my-1.5 flex items-center justify-center gap-2 text-[#B58A42]" aria-hidden="true">
              <span className="h-[1px] w-8 bg-[#B58A42]/60" />
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="w-3 h-3 text-[#B58A42] shrink-0">
                <path
                  d="M12 3 C13.2 7 17 9 19 12 C17 15 13.2 17 12 21 C10.8 17 7 15 5 12 C7 9 10.8 7 12 3 Z"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  fill="currentColor"
                  fillOpacity="0.2"
                />
                <circle cx="12" cy="12" r="1.5" fill="currentColor" />
              </svg>
              <span className="h-[1px] w-8 bg-[#B58A42]/60" />
            </div>
            <p className="text-xs text-[#352D2F]/80 mb-3 px-2">
              Wedding essentials, divine shringaar &amp; thoughtful details.
            </p>
          </div>

          {/* Clean product photograph spanning width */}
          <div className="w-full aspect-[21/9] overflow-hidden border-t border-[#B58A42]/20">
            <SafeImage
              src={bannerMedia.url}
              alt={bannerMedia.alt}
              className="w-full h-full object-cover"
              style={{ objectPosition: bannerMedia.objectPosition }}
              loading="eager"
            />
          </div>
        </div>
      </section>

      {/* 2. SOFT BABY-PINK SEARCH AND CATEGORY FILTER BAND */}
      <section className="w-full bg-[#F6DCE3] py-3.5 sm:py-4 border-b border-[#B58A42]/25">
        <div className="public-container">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4">
            {/* Search Input */}
            <div className="relative w-full sm:w-64 md:w-72 lg:w-80 shrink-0">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#682D42]/70">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products..."
                className="w-full pl-10 pr-8 py-2 rounded-full border border-[#B58A42]/40 bg-white text-xs sm:text-sm text-[#352D2F] placeholder:text-[#352D2F]/50 focus:outline-none focus:ring-1.5 focus:ring-[#682D42] shadow-2xs"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-xs text-[#352D2F]/60 hover:text-[#682D42]"
                  aria-label="Clear search"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Category filter pills follow the saved public category order. */}
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
              <button
                onClick={() => handleCategoryClick(null)}
                className={`px-3.5 sm:px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-colors whitespace-nowrap focus:outline-none shrink-0 ${
                  activeCategoryId === null
                    ? 'bg-[#682D42] text-[#FFF8EE] font-semibold shadow-xs'
                    : 'bg-[#FFF8EE] text-[#352D2F] border border-[#B58A42]/40 hover:bg-white'
                }`}
              >
                All
              </button>
              {visibleCategories.map((category) => (
                <button
                  key={category.id}
                  onClick={() => handleCategoryClick(category.id)}
                  className={`px-3.5 sm:px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-colors whitespace-nowrap focus:outline-none shrink-0 ${
                    activeCategoryId === category.id
                      ? 'bg-[#682D42] text-[#FFF8EE] font-semibold shadow-xs'
                      : 'bg-[#FFF8EE] text-[#352D2F] border border-[#B58A42]/40 hover:bg-white'
                  }`}
                >
                  {category.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. PRODUCT GRID */}
      <section ref={productGridSectionRef} className="public-container scroll-mt-24 pt-6 sm:pt-8">
        {/* Item count status */}
        <div className="flex items-center justify-between text-xs text-[#352D2F]/70 mb-4 pb-2 border-b border-[#B58A42]/15">
          <span>
            Showing <strong className="text-[#682D42] font-semibold">{filteredProducts.length}</strong> items
            {activeCategoryId !== null && (
              <span> in <strong>{visibleCategories.find((category) => category.id === activeCategoryId)?.name}</strong></span>
            )}
            {searchQuery && <span> matching &ldquo;<strong>{searchQuery}</strong>&rdquo;</span>}
          </span>

          {(activeCategoryId !== null || searchQuery) && (
            <button
              onClick={() => {
                setActiveCategoryId(null);
                setSearchQuery('');
                if (onSelectCategoryName) onSelectCategoryName(null);
              }}
              className="text-[#B58A42] hover:text-[#682D42] hover:underline font-medium"
            >
              Reset filters
            </button>
          )}
        </div>

        {/* Two columns on compact screens and four on wide desktop screens. */}
        {filteredProducts.length > 0 ? (
          <div data-product-grid className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:gap-6">
            {paginatedProducts.map((prod) => {
              const cat = categories.find((c) => c.id === prod.categoryId);
              return (
                <ProductCard
                  key={prod.id}
                  product={prod}
                  category={cat}
                  whatsappNumber={settings.whatsappNumber}
                  onShopNow={onShopNow}
                  onAddToCart={onAddToCart}
                />
              );
            })}
          </div>
        ) : (
          /* Clean Empty State */
          <div className="py-16 text-center bg-[#F6DCE3]/20 rounded-2xl border border-dashed border-[#B58A42]/40 p-8 max-w-lg mx-auto my-8">
            <h3 className="font-serif text-xl font-bold text-[#682D42] mb-2">
              No matching products found
            </h3>
            <p className="text-xs sm:text-sm text-[#352D2F]/70 mb-5">
              We couldn't find items matching your criteria. Looking for something specific? Message us on WhatsApp and we will find it in our store.
            </p>
            <button
              onClick={() => {
                setActiveCategoryId(null);
                setSearchQuery('');
                if (onSelectCategoryName) onSelectCategoryName(null);
              }}
              className="px-5 py-2 rounded-full bg-[#682D42] text-[#FFF8EE] text-xs font-semibold hover:bg-[#4F1E30] transition-colors"
            >
              View All Store Products
            </button>
          </div>
        )}

        {totalPages > 1 && (
          <nav className="mt-8 flex flex-wrap items-center justify-center gap-2" aria-label="Product pages">
            <button
              type="button"
              onClick={() => setCurrentPage((page) => Math.max(page - 1, 1))}
              disabled={currentPage === 1}
              className="min-h-10 rounded-full border border-[#B58A42]/50 px-4 text-sm font-medium text-[#682D42] transition-colors hover:bg-[#F6DCE3]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B58A42] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Previous
            </button>
            {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
              <button
                key={page}
                type="button"
                onClick={() => setCurrentPage(page)}
                aria-label={`Page ${page}`}
                aria-current={currentPage === page ? 'page' : undefined}
                className={`min-h-10 min-w-10 rounded-full border px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B58A42] ${
                  currentPage === page
                    ? 'border-[#682D42] bg-[#682D42] text-[#FFF8EE]'
                    : 'border-[#B58A42]/50 text-[#682D42] hover:bg-[#F6DCE3]/60'
                }`}
              >
                {page}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCurrentPage((page) => Math.min(page + 1, totalPages))}
              disabled={currentPage === totalPages}
              className="min-h-10 rounded-full border border-[#B58A42]/50 px-4 text-sm font-medium text-[#682D42] transition-colors hover:bg-[#F6DCE3]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B58A42] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Next
            </button>
          </nav>
        )}
      </section>
    </div>
  );
}
