import React from 'react';
import { MessageCircle } from 'lucide-react';
import type { Product, Category } from '../types';
import { createWhatsAppEnquiryLink } from '../utils/whatsapp';

interface ProductCardProps {
  product: Product;
  category?: Category;
  whatsappNumber: string;
  onShopNow: (product: Product) => void;
}

export function ProductCard({ product, category, whatsappNumber, onShopNow }: ProductCardProps) {
  const productUrl = `/store/product/${encodeURIComponent(product.id)}/${encodeURIComponent(product.slug)}`;
  const enquiryUrl = createWhatsAppEnquiryLink(whatsappNumber, product.name, product.id);

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#B58A42]/30 bg-[#FFF8EE] shadow-xs transition-all duration-300 hover:shadow-md">
      <a
        href={productUrl}
        onClick={(event) => {
          event.preventDefault();
          onShopNow(product);
        }}
        className="relative block aspect-[16/10] w-full overflow-hidden bg-[#F6DCE3]/40 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#B58A42] sm:aspect-[4/3]"
        aria-label={`View details for ${product.name}`}
      >
        <img
          src={product.image}
          alt={product.name}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          loading="lazy"
          onError={(event) => {
            (event.target as HTMLImageElement).src = '/assets/images/prod_thali.jpg';
          }}
        />
      </a>

      <div className="flex flex-1 flex-col p-2.5 text-center sm:p-4 lg:p-5">
        <div className="min-w-0">
          {category && <p className="mb-0.5 hidden truncate text-[9px] uppercase tracking-wide text-[#B58A42] sm:block">{category.name}</p>}
          <a
            href={productUrl}
            onClick={(event) => {
              event.preventDefault();
              onShopNow(product);
            }}
            className="line-clamp-2 min-h-10 w-full font-serif text-sm font-bold leading-snug text-[#682D42] hover:text-[#B58A42] focus-visible:outline-2 focus-visible:outline-[#B58A42] sm:min-h-7 sm:text-lg lg:text-xl"
          >
            {product.name}
          </a>
        </div>

        <a
          href={enquiryUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-auto inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#682D42] px-3 py-2 text-xs font-semibold text-[#FFF8EE] transition-colors hover:bg-[#4F1E30] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B58A42] sm:text-sm"
        >
          <MessageCircle className="h-4 w-4" />
          Enquire on WhatsApp
        </a>
      </div>
    </article>
  );
}
