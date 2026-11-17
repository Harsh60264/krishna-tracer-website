import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { MediaAsset } from '../types';

interface MediaAssetPickerProps {
  onSelect: (asset: MediaAsset) => void;
  onClose: () => void;
  imagesOnly?: boolean;
  videosOnly?: boolean;
}

export function MediaAssetPicker({ onSelect, onClose, imagesOnly = false, videosOnly = false }: MediaAssetPickerProps) {
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAssets = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/admin/media/assets', { cache: 'no-store' });
      const data = await response.json() as { assets?: MediaAsset[]; error?: string };
      if (!response.ok || !Array.isArray(data.assets)) {
        throw new Error(data.error || 'The media library could not be loaded.');
      }
      setAssets(data.assets);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The media library could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAssets();
  }, []);

  const filteredAssets = useMemo(() => assets.filter((asset) =>
    (!imagesOnly || asset.contentType.startsWith('image/')) &&
    (!videosOnly || asset.contentType.startsWith('video/')) &&
    `${asset.filename} ${asset.contentType}`.toLowerCase().includes(query.trim().toLowerCase())
  ), [assets, imagesOnly, query, videosOnly]);

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Choose from media library">
      <div className="flex max-h-[calc(100dvh-2rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#B58A42]/50 bg-[#FFF8EE] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#B58A42]/25 px-4 py-3 sm:px-6">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#682D42]">Choose from media library</h2>
            <p className="text-xs text-[#352D2F]/70">Existing uploaded files remain available across sections.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-2 text-[#682D42] hover:bg-[#F6DCE3]" aria-label="Close media library">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="border-b border-[#B58A42]/20 p-4">
          <label className="relative block">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#682D42]/65" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search filename or format" className="w-full rounded-lg border border-[#B58A42]/40 bg-white py-2 pl-9 pr-3 text-sm text-[#352D2F] outline-none focus:ring-2 focus:ring-[#682D42]" />
          </label>
        </div>
        <div className="min-h-36 flex-1 overflow-y-auto p-4 sm:p-6">
          {loading ? (
            <p role="status" className="py-12 text-center text-sm text-[#682D42]">Loading media library…</p>
          ) : error ? (
            <div role="alert" className="py-10 text-center text-sm text-[#682D42]">
              <p>{error}</p>
              <button type="button" onClick={() => void loadAssets()} className="mt-3 rounded-full border border-[#B58A42]/60 px-4 py-2 font-semibold">Try again</button>
            </div>
          ) : filteredAssets.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#352D2F]/70">No matching media. Upload a file from its section first.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {filteredAssets.map((asset) => (
                <button key={asset.url} type="button" onClick={() => onSelect(asset)} className="overflow-hidden rounded-xl border border-[#B58A42]/35 bg-white text-left transition hover:border-[#682D42] hover:shadow-md focus-visible:outline-2 focus-visible:outline-[#682D42]">
                  {asset.contentType.startsWith('image/') ? (
                    <img src={asset.url} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" />
                  ) : (
                    <video src={asset.url} className="aspect-[4/3] w-full bg-[#352D2F] object-contain" preload="metadata" muted playsInline />
                  )}
                  <span className="line-clamp-2 break-all px-2 py-2 text-xs font-medium text-[#682D42]" title={asset.filename}>{asset.filename}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
