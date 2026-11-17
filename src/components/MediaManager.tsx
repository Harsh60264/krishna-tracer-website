import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Image as ImageIcon, RotateCcw, Trash2, Upload } from 'lucide-react';
import { SafeImage } from './SafeImage';
import { MediaAssetPicker } from './MediaAssetPicker';
import type { ManagedMediaReference, MediaAsset, SiteMediaSlot, WebsiteSettings } from '../types';
import { resolveSiteMedia, SITE_MEDIA_SLOTS } from '../utils/siteMedia';
import { uploadMediaFile } from '../utils/mediaUpload';

interface MediaManagerProps {
  settings: WebsiteSettings;
  onSaveSlot: (slot: SiteMediaSlot, media: ManagedMediaReference) => Promise<{ success: boolean; error?: string }>;
}

function MediaSlotEditor({
  slot,
  settings,
  onSaveSlot,
  onLibraryUpdate,
}: {
  slot: (typeof SITE_MEDIA_SLOTS)[number];
  settings: WebsiteSettings;
  onSaveSlot: MediaManagerProps['onSaveSlot'];
  onLibraryUpdate: () => void;
}) {
  const definition = slot;
  const containPreview = definition.page === 'Decorative artwork' ||
    slot.id === 'brandLogo' ||
    slot.id === 'favicon';
  const savedMedia = useMemo(() => resolveSiteMedia(settings, slot.id), [
    slot.id,
    settings.siteMedia?.[slot.id]?.url,
    settings.siteMedia?.[slot.id]?.alt,
    settings.siteMedia?.[slot.id]?.objectPosition,
    settings.mediaMetadata?.[slot.id]?.alt,
    settings.mediaMetadata?.[slot.id]?.objectPosition,
    slot.id === 'homeHero' ? settings.heroImage : undefined,
    slot.id === 'homeStory' ? settings.storyImage : undefined,
    slot.id === 'homeVisitShop' ? settings.visitShopPhoto : undefined,
  ]);
  const [draft, setDraft] = useState<ManagedMediaReference>(savedMedia);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(savedMedia);
  }, [savedMedia]);

  const updateFocalPoint = (axis: 0 | 1, value: number) => {
    const point = draft.objectPosition.split(/\s+/);
    const current = [point[0] || '50%', point[1] || '50%'];
    current[axis] = `${value}%`;
    setDraft((previous) => ({ ...previous, objectPosition: current.join(' ') }));
  };

  const handleUpload = async (file?: File) => {
    if (!file) return;
    setError('');
    setUploadProgress(0);
    try {
      const uploaded = await uploadMediaFile(file, setUploadProgress);
      setDraft((previous) => ({ ...previous, url: uploaded.url }));
      onLibraryUpdate();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The upload failed. Please retry.');
    } finally {
      setUploadProgress(null);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const save = async () => {
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const result = await onSaveSlot(slot.id, draft);
      if (!result.success) throw new Error(result.error || 'Your changes could not be saved. Please retry.');
      onLibraryUpdate();
      setSaved(true);
      window.setTimeout(() => setSaved(false), 3500);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Your changes could not be saved. Please retry.');
    } finally {
      setSaving(false);
    }
  };

  const restoreDefault = () => setDraft({ ...definition.defaultMedia });
  const clear = () => setDraft((previous) => ({ ...previous, url: '' }));

  return (
    <article className="rounded-2xl border border-[#B58A42]/35 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="w-full shrink-0 sm:w-48">
          <div className="aspect-[4/3] overflow-hidden rounded-xl border border-[#B58A42]/30 bg-[#F6DCE3]/25">
            {draft.url ? (
              <SafeImage
                src={draft.url}
                alt={draft.alt}
                className={`h-full w-full ${containPreview ? 'object-contain' : 'object-cover'}`}
                style={{ backgroundColor: containPreview ? 'transparent' : undefined, objectPosition: draft.objectPosition }}
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-[#682D42]/65">
                <ImageIcon className="h-7 w-7" />
                <span className="text-xs">No optional image</span>
              </div>
            )}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-[#352D2F]/65">{definition.recommendedDimensions}</p>
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#B58A42]">{definition.page} · {definition.section}</p>
            <h3 className="font-serif text-lg font-bold text-[#682D42]">{definition.label}</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={(event) => void handleUpload(event.target.files?.[0])} />
            <button type="button" onClick={() => fileInput.current?.click()} disabled={uploadProgress !== null} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#B58A42]/50 bg-[#FFF8EE] px-3 text-xs font-semibold text-[#682D42] hover:bg-[#F6DCE3]/50 disabled:opacity-50">
              <Upload className="h-3.5 w-3.5" /> Upload or replace
            </button>
            <button type="button" onClick={() => setPickerOpen(true)} className="min-h-9 rounded-lg border border-[#B58A42]/50 px-3 text-xs font-semibold text-[#682D42] hover:bg-[#F6DCE3]/40">
              Choose from media library
            </button>
            <button type="button" onClick={restoreDefault} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-[#682D42] hover:bg-[#F6DCE3]/40">
              <RotateCcw className="h-3.5 w-3.5" /> Restore default
            </button>
            {definition.optional && draft.url && (
              <button type="button" onClick={clear} className="min-h-9 rounded-lg px-2 text-xs font-medium text-[#682D42] hover:bg-[#F6DCE3]/40">Clear optional image</button>
            )}
          </div>
          {uploadProgress !== null && (
            <div role="status" className="space-y-1">
              <div className="flex justify-between text-xs text-[#682D42]"><span>Uploading…</span><span>{uploadProgress}%</span></div>
              <progress max={100} value={uploadProgress} className="h-2 w-full accent-[#682D42]" />
            </div>
          )}
          <label className="block text-xs font-semibold text-[#682D42]">
            Image alt text
            <input value={draft.alt} maxLength={300} onChange={(event) => setDraft((previous) => ({ ...previous, alt: event.target.value }))} className="mt-1 w-full rounded-lg border border-[#B58A42]/35 bg-[#FFF8EE] px-3 py-2 text-sm font-normal text-[#352D2F] outline-none focus:ring-2 focus:ring-[#682D42]" />
          </label>
          <fieldset>
            <legend className="mb-1 text-xs font-semibold text-[#682D42]">Focal point / crop</legend>
            <div className="grid grid-cols-2 gap-3">
              {(['Horizontal', 'Vertical'] as const).map((axisLabel, axisIndex) => (
                <label key={axisLabel} className="text-[11px] text-[#352D2F]/75">
                  {axisLabel}
                  <input type="range" min="0" max="100" step="1" value={Number.parseFloat(draft.objectPosition.split(/\s+/)[axisIndex] || '50')} onChange={(event) => updateFocalPoint(axisIndex as 0 | 1, Number(event.target.value))} className="mt-1 block w-full accent-[#682D42]" />
                </label>
              ))}
            </div>
          </fieldset>
          {error && <p role="alert" className="flex items-start gap-1.5 text-xs text-red-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
          {saved && <p role="status" className="flex items-center gap-1.5 text-xs font-medium text-emerald-800"><Check className="h-4 w-4" />Saved; public pages use this media immediately.</p>}
          <div className="flex justify-end border-t border-[#B58A42]/15 pt-3">
            <button type="button" onClick={() => void save()} disabled={saving || uploadProgress !== null} className="min-h-10 rounded-full bg-[#682D42] px-5 text-xs font-semibold text-[#FFF8EE] hover:bg-[#4F1E30] disabled:opacity-50">
              {saving ? 'Saving…' : 'Save this section'}
            </button>
          </div>
        </div>
      </div>
      {pickerOpen && (
        <MediaAssetPicker
          imagesOnly
          onClose={() => setPickerOpen(false)}
          onSelect={(asset) => {
            setDraft((previous) => ({ ...previous, url: asset.url }));
            setPickerOpen(false);
          }}
        />
      )}
    </article>
  );
}

export function MediaManager({ settings, onSaveSlot }: MediaManagerProps) {
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [libraryError, setLibraryError] = useState('');
  const [libraryLoading, setLibraryLoading] = useState(true);

  const loadAssets = async () => {
    setLibraryLoading(true);
    setLibraryError('');
    try {
      const response = await fetch('/api/admin/media/assets', { cache: 'no-store' });
      const data = await response.json() as { assets?: MediaAsset[]; error?: string };
      if (!response.ok || !Array.isArray(data.assets)) throw new Error(data.error || 'Media library could not be loaded.');
      setAssets(data.assets);
    } catch (reason) {
      setLibraryError(reason instanceof Error ? reason.message : 'Media library could not be loaded.');
    } finally {
      setLibraryLoading(false);
    }
  };

  useEffect(() => {
    void loadAssets();
  }, []);

  const groupedSlots = useMemo(() => {
    const groups = new Map<string, typeof SITE_MEDIA_SLOTS>();
    for (const slot of SITE_MEDIA_SLOTS) {
      groups.set(slot.page, [...(groups.get(slot.page) || []), slot]);
    }
    return [...groups.entries()];
  }, []);

  const deleteAsset = async (asset: MediaAsset) => {
    if (asset.usageCount > 0) return;
    if (!window.confirm(`Delete ${asset.filename}? This cannot be undone.`)) return;
    try {
      const response = await fetch(`/api/admin/media/assets/${encodeURIComponent(asset.filename)}`, { method: 'DELETE' });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || 'The file could not be deleted.');
      await loadAssets();
    } catch (reason) {
      setLibraryError(reason instanceof Error ? reason.message : 'The file could not be deleted.');
    }
  };

  return (
    <div className="w-full min-w-0 space-y-7 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="font-serif text-2xl font-bold text-[#682D42] sm:text-3xl">Website Media</h1>
        <p className="mt-1 max-w-3xl text-sm text-[#352D2F]/70">Manage images for each page, section, and decorative element. Existing artwork remains in place until you save a replacement.</p>
        <p className="mt-2 text-xs text-[#352D2F]/65">JPEG, PNG, WebP, or GIF · up to 25 MiB per image. SVG uploads are disabled for safety. Videos are managed in Website Settings → Product Videos; use MP4 or WebM, up to 25 MiB.</p>
      </header>

      {groupedSlots.map(([page, slots]) => (
        <section key={page} className="space-y-4">
          <h2 className="border-b border-[#B58A42]/25 pb-2 font-serif text-xl font-bold text-[#682D42]">{page}</h2>
          <div className="grid gap-4">
            {slots.map((slot) => (
              <MediaSlotEditor key={slot.id} slot={slot} settings={settings} onSaveSlot={onSaveSlot} onLibraryUpdate={() => void loadAssets()} />
            ))}
          </div>
        </section>
      ))}

      <section className="space-y-3 rounded-2xl border border-[#B58A42]/35 bg-[#F6DCE3]/20 p-4 sm:p-5">
        <div>
          <h2 className="font-serif text-xl font-bold text-[#682D42]">Uploaded media library</h2>
          <p className="text-xs text-[#352D2F]/70">Shared uploaded files persist in the existing media store. Files referenced by products, settings, or orders cannot be deleted.</p>
        </div>
        {libraryError && <p role="alert" className="text-sm text-red-800">{libraryError}</p>}
        {libraryLoading ? (
          <p role="status" className="py-6 text-center text-sm text-[#682D42]">Loading saved media…</p>
        ) : assets.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#352D2F]/70">No uploaded media yet.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {assets.map((asset) => (
              <article key={asset.url} className="overflow-hidden rounded-xl border border-[#B58A42]/30 bg-white">
                {asset.contentType.startsWith('image/') ? (
                  <img src={asset.url} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" />
                ) : (
                  <video src={asset.url} className="aspect-[4/3] w-full bg-[#352D2F] object-contain" preload="metadata" muted playsInline />
                )}
                <div className="space-y-1 p-2">
                  <p className="truncate text-[11px] font-medium text-[#682D42]" title={asset.filename}>{asset.filename}</p>
                  <p className="text-[10px] text-[#352D2F]/60">{(asset.size / 1024 / 1024).toFixed(1)} MB · {asset.usageCount} saved uses</p>
                  <button type="button" onClick={() => void deleteAsset(asset)} disabled={asset.usageCount > 0} title={asset.usageCount > 0 ? 'Replace its saved references before deleting this shared file.' : 'Delete unused asset'} className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-[11px] font-semibold text-[#682D42] hover:bg-[#F6DCE3] disabled:cursor-not-allowed disabled:opacity-45">
                    <Trash2 className="h-3.5 w-3.5" />{asset.usageCount > 0 ? 'In use' : 'Delete'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
