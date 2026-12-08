import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Share2,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ContentItem, Product } from '../types/api';
import { PageShell } from '../components/PageShell';
import { RecommendationsPanel } from '../components/RecommendationsPanel';
import { CarouselItem } from '../components/AutoCarousel';

const CONTENT_TYPES: Array<{ value: 'caption' | 'hashtags' | 'promo' | 'festival'; label: string }> = [
  { value: 'caption', label: 'Social Caption' },
  { value: 'hashtags', label: 'Hashtags' },
  { value: 'promo', label: 'Promo' },
  { value: 'festival', label: 'Festival' },
];

const TONES = ['Warm & friendly', 'Crisp & modern', 'Playful', 'Calm & trustworthy'];
const LENGTHS: Array<{ value: 'short' | 'medium' | 'long'; label: string }> = [
  { value: 'short', label: 'Short' },
  { value: 'medium', label: 'Medium' },
  { value: 'long', label: 'Long' },
];

export function ContentStudioPage() {
  const { business, activeShopId } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [items, setItems] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [productId, setProductId] = useState<string>('');
  const [contentType, setContentType] = useState<'caption' | 'hashtags' | 'promo' | 'festival'>('caption');
  const [tone, setTone] = useState('Warm & friendly');
  const [length, setLength] = useState<'short' | 'medium' | 'long'>('medium');
  const [occasion, setOccasion] = useState('');
  const [extraContext, setExtraContext] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editBody, setEditBody] = useState('');
  const [likedIds, setLikedIds] = useState<Record<number, boolean>>({});
  const [popId, setPopId] = useState<number | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [pRes, cRes] = await Promise.all([
        apiFetch<{ products: Product[] }>('/api/v1/products'),
        apiFetch<{ items: ContentItem[] }>('/api/v1/content'),
      ]);
      setProducts(pRes.products);
      setItems(cRes.items);
    } catch (err) {
      setLoadError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll, activeShopId]);

  const productsById = useMemo(
    () => Object.fromEntries(products.map((p) => [p.id, p])),
    [products],
  );
  const shopName = business?.name || 'Your Shop';
  const shopInitials =
    shopName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'MM';

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiFetch<{ item: ContentItem; fallback_used: boolean }>('/api/v1/content/generate', {
        method: 'POST',
        body: JSON.stringify({
          product_id: productId ? Number(productId) : null,
          content_type: contentType,
          tone,
          length,
          occasion,
          extra_context: extraContext,
        }),
      });
      setNotice(
        res.fallback_used
          ? 'External AI was unavailable, so a safe local draft was created for your review.'
          : 'Draft ready! Review, edit if needed, and click Approve before copying.',
      );
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (id: number) => {
    setError('');
    try {
      await apiFetch(`/api/v1/content/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ body: editBody }),
      });
      setEditingId(null);
      setNotice('Draft updated.');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleApprove = async (id: number) => {
    setError('');
    try {
      await apiFetch(`/api/v1/content/${id}/approve`, { method: 'POST' });
      setNotice('Approved by you. You can copy or export this text anytime.');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleArchive = async (id: number) => {
    setError('');
    try {
      await apiFetch(`/api/v1/content/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'archived' }),
      });
      setNotice('Archived content item.');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCopy = async (item: ContentItem) => {
    setError('');
    const text = `${item.body}\n\n${item.hashtags.join(' ')}`.trim();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const el = document.createElement('textarea');
        el.value = text;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setNotice('Copied post text to clipboard.');
    } catch {
      setError('Could not copy automatically — please select and copy the text manually.');
    }
  };

  const handleExport = async (id: number) => {
    setError('');
    try {
      const res = await apiFetch<{ filename: string; text: string }>(`/api/v1/content/${id}/export`);
      const blob = new Blob([res.text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const toggleLike = (id: number) => {
    setLikedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    setPopId(id);
    setTimeout(() => setPopId((curr) => (curr === id ? null : curr)), 240);
  };

  const studioCarouselItems: CarouselItem[] = useMemo(
    () =>
      items.slice(0, 5).map((it) => ({
        id: `draft-${it.id}`,
        title: it.title,
        subtitle: `${it.content_type} · ${it.tone}`,
        description: it.body,
        badge: it.status === 'approved' ? 'Approved' : 'Needs review',
        imageUrl: (it.product_id ? productsById[it.product_id]?.photo_url : null) || '/images/chai-bun.svg',
      })),
    [items, productsById],
  );

  return (
    <PageShell
      header={
        <div>
          <h1 className="text-xl font-semibold">Content Studio</h1>
          <p className="mt-0.5 text-[14px] text-ink-muted dark:text-[#9CA3AF]">
            Draft posts in your shop&apos;s tone. Nothing is ever posted automatically — you review and approve every card.
          </p>
        </div>
      }
      aState={{ loading, error: loadError, onRetry: loadAll }}
      compartmentA={
        <div className="space-y-6">
          {notice && (
            <div role="status" className="rounded-[12px] border border-tealaccent/30 bg-tealaccent/10 p-3 text-sm text-tealaccent-dark dark:text-tealaccent-bright">
              {notice}
            </div>
          )}
          {error && (
            <div role="alert" className="rounded-[12px] border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
              {error}
            </div>
          )}

          <form onSubmit={handleGenerate} className="mm-card space-y-4">
            <div>
              <label htmlFor="cs-product" className="block text-[13px] font-semibold">
                Product or service
              </label>
              <select id="cs-product" className="mm-input mt-1.5" value={productId} onChange={(e) => setProductId(e.target.value)}>
                <option value="">General shop update</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (₹{p.price})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-[13px] font-semibold">Content type</span>
              <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label="Content type">
                {CONTENT_TYPES.map((ct) => (
                  <button
                    key={ct.value}
                    type="button"
                    onClick={() => setContentType(ct.value)}
                    aria-pressed={contentType === ct.value}
                    className={`mm-chip ${contentType === ct.value ? 'mm-chip-active' : ''}`}
                  >
                    {ct.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[13px] font-semibold">Tone</span>
              <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label="Tone">
                {TONES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTone(t)}
                    aria-pressed={tone === t}
                    className={`mm-chip ${tone === t ? 'mm-chip-active' : ''}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <span className="block text-[13px] font-semibold">Length</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Length">
                  {LENGTHS.map((l) => (
                    <button
                      key={l.value}
                      type="button"
                      onClick={() => setLength(l.value)}
                      aria-pressed={length === l.value}
                      className={`mm-chip px-3 py-1 text-xs ${length === l.value ? 'mm-chip-active' : ''}`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="cs-occasion" className="block text-[13px] font-semibold">
                  Occasion (optional)
                </label>
                <input
                  id="cs-occasion"
                  className="mm-input mt-1.5"
                  placeholder="e.g., Monsoon, Diwali"
                  value={occasion}
                  onChange={(e) => setOccasion(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="cs-extra" className="block text-[13px] font-semibold">
                  Extra detail (optional)
                </label>
                <input
                  id="cs-extra"
                  className="mm-input mt-1.5"
                  placeholder="e.g., Fresh batch at 4 PM"
                  value={extraContext}
                  onChange={(e) => setExtraContext(e.target.value)}
                />
              </div>
            </div>

            <button type="submit" disabled={busy} className="mm-btn-primary w-full sm:w-auto">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {busy ? 'Drafting...' : 'Draft content for review'}
            </button>
          </form>

          <div className="space-y-6">
            {items.map((item) => {
              const linkedProduct = item.product_id ? productsById[item.product_id] : undefined;
              const isLiked = Boolean(likedIds[item.id]);

              return (
                <div key={item.id} className="space-y-2.5">
                  <article className="mm-card overflow-hidden p-0">
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="mm-gradient shrink-0 rounded-full p-[2px]">
                          <div className="rounded-full bg-white p-[1.5px] dark:bg-night-card">
                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-warm-surface text-xs font-semibold text-ink dark:bg-night-bg dark:text-[#F9FAFB]">
                              {shopInitials}
                            </div>
                          </div>
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold">{shopName}</p>
                          <p className="truncate text-xs text-ink-muted dark:text-[#9CA3AF]">
                            {item.content_type} · {item.tone} · {item.ai_provider}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          item.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200'
                            : 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'
                        }`}
                      >
                        {item.status === 'approved' ? 'Approved by owner' : 'Draft — needs review'}
                      </span>
                    </div>

                    <div className="relative flex aspect-[4/3] w-full flex-col items-center justify-center border-y border-warm-border bg-warm-surface px-6 text-center dark:border-night-border dark:bg-night-bg">
                      {linkedProduct?.photo_url ? (
                        <img
                          src={linkedProduct.photo_url}
                          alt={linkedProduct.name}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="space-y-2">
                          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-warm-border bg-white text-ink-muted dark:border-night-border dark:bg-night-card dark:text-[#9CA3AF]">
                            <ImageIcon className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
                          </div>
                          <p className="text-sm font-semibold">{item.title}</p>
                          <p className="text-xs text-ink-muted dark:text-[#9CA3AF]">
                            Image preview placeholder — add a product photo in Products or attach your own photo when posting.
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between px-4 pt-3">
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => toggleLike(item.id)}
                          aria-label={isLiked ? 'Unlike preview' : 'Like preview'}
                          aria-pressed={isLiked}
                          className={`transition duration-150 active:scale-90 ${
                            popId === item.id ? 'animate-heart-pop' : ''
                          } ${isLiked ? 'text-tealaccent dark:text-tealaccent-bright' : 'text-ink dark:text-[#F9FAFB]'}`}
                        >
                          <Heart
                            className="h-6 w-6"
                            strokeWidth={1.75}
                            fill={isLiked ? 'currentColor' : 'none'}
                            aria-hidden="true"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(item.id);
                            setEditBody(item.body);
                          }}
                          aria-label="Edit caption"
                          className="text-ink transition duration-150 hover:text-tealaccent active:scale-90 dark:text-[#F9FAFB]"
                        >
                          <MessageCircle className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(item)}
                          aria-label="Copy post caption"
                          className="text-ink transition duration-150 hover:text-tealaccent active:scale-90 dark:text-[#F9FAFB]"
                        >
                          <Share2 className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleExport(item.id)}
                        aria-label="Export post text"
                        className="text-ink transition duration-150 hover:text-tealaccent active:scale-90 dark:text-[#F9FAFB]"
                      >
                        <Bookmark className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>

                    <div className="space-y-2 px-4 py-3">
                      {editingId === item.id ? (
                        <div className="space-y-2">
                          <textarea
                            aria-label="Edit post body"
                            className="mm-input min-h-[96px]"
                            value={editBody}
                            onChange={(e) => setEditBody(e.target.value)}
                          />
                          <div className="flex gap-2">
                            <button type="button" onClick={() => handleSaveEdit(item.id)} className="mm-btn-primary px-4 py-1.5 text-xs">
                              Save edit
                            </button>
                            <button type="button" onClick={() => setEditingId(null)} className="mm-btn-secondary px-4 py-1.5 text-xs">
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="whitespace-pre-line text-[14px]">
                          <span className="mr-1.5 font-semibold">{shopName}</span>
                          {item.body}
                        </p>
                      )}

                      {item.hashtags.length > 0 && (
                        <p className="text-[13px] font-medium text-tealaccent dark:text-tealaccent-bright">
                          {item.hashtags.join(' ')}
                        </p>
                      )}

                      <p className="text-xs text-ink-muted dark:text-[#9CA3AF]">{item.review_notice}</p>
                    </div>
                  </article>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.status !== 'approved' && (
                      <button type="button" onClick={() => handleApprove(item.id)} className="mm-btn-primary px-4 py-1.5 text-[13px]">
                        <CheckCircle className="h-4 w-4" aria-hidden="true" />
                        Approve
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(item.id);
                        setEditBody(item.body);
                      }}
                      className="mm-btn-secondary px-4 py-1.5 text-[13px]"
                    >
                      Edit text
                    </button>
                    <button type="button" onClick={() => handleCopy(item)} className="mm-btn-secondary px-3.5 py-1.5 text-[13px]">
                      Copy
                    </button>
                    <button type="button" onClick={() => handleExport(item.id)} className="mm-btn-secondary px-3.5 py-1.5 text-[13px]">
                      Export .txt
                    </button>
                    <button type="button" onClick={() => handleArchive(item.id)} className="mm-btn-secondary px-3.5 py-1.5 text-[13px] text-ink-muted">
                      Archive
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      }
      compartmentB={
        <RecommendationsPanel
          surface="content"
          carouselTitle="Recent Drafts & Seasonal Sparks"
          extraCarouselItems={studioCarouselItems}
          tips={[
            'Every card stays human-in-the-loop until you explicitly approve it.',
            'Try pairing a festive insight with a product promo for higher weekend enquiries.',
          ]}
        />
      }
    />
  );
}
