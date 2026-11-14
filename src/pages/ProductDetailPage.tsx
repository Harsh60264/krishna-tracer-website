import React, { useMemo, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, MessageCircle } from 'lucide-react';
import type { Category, Product } from '../types';
import { createWhatsAppEnquiryLink } from '../utils/whatsapp';

interface ProductDetailPageProps {
  product: Product;
  category?: Category;
  whatsappNumber: string;
  onBack: () => void;
}

export function ProductDetailPage({
  product,
  category,
  whatsappNumber,
  onBack,
}: ProductDetailPageProps) {
  const variants = product.variants || [];
  const [selectedVariantId, setSelectedVariantId] = useState(() => {
    const requested = new URLSearchParams(window.location.search).get('variant');
    return variants.some((variant) => variant.id === requested) ? requested! : variants[0]?.id || '';
  });
  const selectedVariant = variants.find((variant) => variant.id === selectedVariantId);
  const [activeImage, setActiveImage] = useState(0);
  const images = useMemo(
    () => [selectedVariant?.image || product.image, ...(product.additionalImages || [])].filter(Boolean),
    [product.image, product.additionalImages, selectedVariant?.image]
  );
  const selectedImage = images[Math.min(activeImage, images.length - 1)] || product.image;
  const enquiryUrl = createWhatsAppEnquiryLink(whatsappNumber, product.name, product.id);

  return (
    <div className="min-h-[65vh] bg-[#FFF8EE] text-[#352D2F]">
      <div className="public-container py-5 sm:py-8">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 min-h-10 text-sm text-[#682D42] hover:text-[#B58A42] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B58A42]"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Store
        </button>

        <nav className="mt-3 mb-5 text-xs text-[#352D2F]/70" aria-label="Breadcrumb">
          <button onClick={onBack} className="hover:underline">Home / Store</button>
          <span className="mx-2 text-[#B58A42]">/</span>
          <span className="font-semibold text-[#682D42]">{product.name}</span>
        </nav>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-8 items-start">
          <section aria-label={`${product.name} images`}>
            <div className="relative aspect-square overflow-hidden rounded-xl border border-[#B58A42]/35 bg-[#F6DCE3]/30">
              <img src={selectedImage} alt={product.name} className="w-full h-full object-cover" />
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous product image"
                    onClick={() => setActiveImage((activeImage + images.length - 1) % images.length)}
                    className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-[#FFF8EE]/90 p-2 text-[#682D42] shadow"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next product image"
                    onClick={() => setActiveImage((activeImage + 1) % images.length)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-[#FFF8EE]/90 p-2 text-[#682D42] shadow"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
            {images.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto">
                {images.map((image, index) => (
                  <button
                    key={`${image}-${index}`}
                    type="button"
                    onClick={() => setActiveImage(index)}
                    aria-label={`View product image ${index + 1}`}
                    aria-pressed={activeImage === index}
                    className={`w-16 h-16 sm:w-20 sm:h-20 shrink-0 rounded-lg overflow-hidden border-2 ${activeImage === index ? 'border-[#682D42]' : 'border-[#B58A42]/40'}`}
                  >
                    <img src={image} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[#B58A42]/35 bg-[#FFF8EE] p-4 sm:p-6">
            {category && <p className="text-xs uppercase tracking-widest font-semibold text-[#B58A42]">{category.name}</p>}
            <h1 className="mt-1 font-serif text-2xl sm:text-3xl font-bold text-[#682D42]">{product.name}</h1>
            <p className="mt-3 text-sm leading-relaxed text-[#352D2F]/80">{product.description}</p>

            {variants.length > 0 && (
              <fieldset className="mt-5">
                <legend className="mb-2 text-sm font-semibold text-[#682D42]">Available options</legend>
                <div className="flex flex-wrap gap-2">
                  {variants.map((variant) => (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => {
                        setSelectedVariantId(variant.id);
                        setActiveImage(0);
                      }}
                      aria-pressed={variant.id === selectedVariantId}
                      className={`min-h-10 rounded-full border px-4 py-2 text-sm transition-colors ${variant.id === selectedVariantId ? 'border-[#682D42] bg-[#F6DCE3] text-[#682D42]' : 'border-[#B58A42]/50 bg-white text-[#352D2F]'}`}
                    >
                      {variant.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}

            <a
              href={enquiryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#682D42] px-4 py-3 font-semibold text-[#FFF8EE] hover:bg-[#4F1E30] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B58A42]"
            >
              <MessageCircle className="h-5 w-5" />
              Enquire on WhatsApp
            </a>
          </section>
        </div>
      </div>
    </div>
  );
}
