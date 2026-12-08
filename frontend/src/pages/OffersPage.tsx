import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ShieldCheck, Tag } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { PlainWord } from '../components/PlainWord';
import { PageShell } from '../components/PageShell';
import { RecommendationsPanel } from '../components/RecommendationsPanel';
import { CarouselItem } from '../components/AutoCarousel';
import { CustomerSegment, Offer, Product } from '../types/api';

interface MarginPreview {
  selling_price: number;
  unit_cost: number | null;
  effective_price: number;
  discount_amount: number;
  estimated_profit_per_item: number | null;
  is_loss_making: boolean;
  warning: string;
}

interface OfferRec {
  product_id: number;
  product_name: string;
  segment_id: number | null;
  segment_name: string;
  title: string;
  discount_type: 'percent' | 'flat' | 'bundle';
  discount_value: number;
  estimated_profit_per_item: number | null;
  reason: string;
}

const DISCOUNT_TYPES: Array<{ value: 'percent' | 'flat' | 'bundle'; label: string }> = [
  { value: 'percent', label: 'Percent (%)' },
  { value: 'flat', label: 'Flat (₹)' },
  { value: 'bundle', label: 'Combo / Bundle (%)' },
];

export function OffersPage() {
  const { user, activeShopId } = useAuth();
  const canEdit = user?.role === 'SELLER' || user?.role === 'ADMIN';

  const [products, setProducts] = useState<Product[]>([]);
  const [segments, setSegments] = useState<CustomerSegment[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [recs, setRecs] = useState<OfferRec[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [productId, setProductId] = useState('');
  const [segmentId, setSegmentId] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'flat' | 'bundle'>('percent');
  const [discountValue, setDiscountValue] = useState(10);
  const [expiryDate, setExpiryDate] = useState('');
  const [notes, setNotes] = useState('');
  const [preview, setPreview] = useState<MarginPreview | null>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [p, s, o, r] = await Promise.all([
        apiFetch<{ products: Product[] }>('/api/v1/products'),
        apiFetch<{ segments: CustomerSegment[] }>('/api/v1/segments'),
        apiFetch<{ offers: Offer[] }>('/api/v1/offers'),
        apiFetch<{ recommendations: OfferRec[] }>('/api/v1/offers/recommend', { method: 'POST' }).catch(() => ({
          recommendations: [] as OfferRec[],
        })),
      ]);
      setProducts(p.products);
      setSegments(s.segments.filter((seg) => seg.status === 'computed'));
      setOffers(o.offers);
      setRecs(r.recommendations);
    } catch (error) {
      setLoadError((error as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll, activeShopId]);

  useEffect(() => {
    apiFetch<MarginPreview>('/api/v1/offers/preview-margin', {
      method: 'POST',
      body: JSON.stringify({
        product_id: productId ? Number(productId) : null,
        discount_type: discountType,
        discount_value: Number(discountValue || 0),
      }),
    })
      .then(setPreview)
      .catch(() => undefined);
  }, [productId, discountType, discountValue]);

  const handleCreate = async (e: React.FormEvent, confirmLoss = false) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiFetch('/api/v1/offers', {
        method: 'POST',
        body: JSON.stringify({
          product_id: productId ? Number(productId) : null,
          segment_id: segmentId ? Number(segmentId) : null,
          title,
          discount_type: discountType,
          discount_value: Number(discountValue),
          expiry_date: expiryDate || null,
          redemption_notes: notes,
          confirm_loss_making: confirmLoss,
        }),
      });
      setTitle('');
      setNotes('');
      setMsg('Offer saved.');
      await loadAll();
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const handleToggleOfferStatus = async (offer: Offer) => {
    if (!canEdit) return;
    setErr('');
    try {
      const nextStatus = offer.status === 'active' ? 'expired' : 'active';
      await apiFetch(`/api/v1/offers/${offer.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadAll();
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const applyRecommendation = (rec: OfferRec) => {
    setProductId(String(rec.product_id));
    setSegmentId(rec.segment_id ? String(rec.segment_id) : '');
    setTitle(rec.title);
    setDiscountType(rec.discount_type);
    setDiscountValue(rec.discount_value);
    setNotes(`For ${rec.segment_name}. Show at counter.`);
  };

  const offerCarouselItems: CarouselItem[] = useMemo(
    () =>
      offers.map((o) => ({
        id: `offer-${o.id}`,
        title: o.title,
        subtitle: `${o.discount_type === 'percent' ? `${o.discount_value}% off` : `₹${o.discount_value} off`}`,
        description: o.redemption_notes || o.profit_guard_warning || 'Profit-checked shop offer.',
        badge: o.is_loss_making ? 'Loss warning' : 'Margin safe',
        imageUrl: products.find((p) => p.id === o.product_id)?.photo_url || '/images/kesar-peda.svg',
      })),
    [offers, products],
  );

  return (
    <PageShell
      header={
        <div>
          <h1 className="text-xl font-semibold">Offer Lab with Profit Guard</h1>
          <p className="mt-0.5 text-[14px] text-ink-muted dark:text-[#9CA3AF]">
            <PlainWord termKey="margin" label="See what each discount leaves per item and get warned before a loss-making offer." />
          </p>
        </div>
      }
      aState={{ loading, error: loadError, onRetry: loadAll }}
      compartmentA={
        <div className="space-y-6">
          {msg && (
            <div role="status" className="rounded-[12px] border border-tealaccent/30 bg-tealaccent/10 p-3 text-sm text-tealaccent-dark dark:text-tealaccent-bright">
              {msg}
            </div>
          )}
          {err && (
            <div role="alert" className="rounded-[12px] border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
              {err}
            </div>
          )}

          {canEdit && recs.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-base font-semibold">Safe Offer Recommendations</h2>
              <div className="space-y-2.5">
                {recs.map((rec, i) => (
                  <div key={i} className="mm-card flex items-center justify-between gap-3 py-3.5">
                    <div className="min-w-0">
                      <p className="font-semibold">{rec.title}</p>
                      <p className="text-xs text-ink-muted dark:text-[#9CA3AF]">
                        Group: {rec.segment_name} · {rec.reason}
                      </p>
                    </div>
                    <button type="button" onClick={() => applyRecommendation(rec)} className="mm-btn-secondary shrink-0 px-3.5 py-1.5 text-xs">
                      Use
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {canEdit && (
            <form onSubmit={(e) => handleCreate(e, false)} className="mm-card space-y-4">
              <h2 className="text-base font-semibold">Build &amp; Check an Offer</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="off-prod" className="block text-[13px] font-semibold">Product</label>
                  <select id="off-prod" className="mm-input mt-1.5" value={productId} onChange={(e) => setProductId(e.target.value)}>
                    <option value="">Choose a product</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (Price ₹{p.price}{p.cost !== null ? `, Cost ₹${p.cost}` : ''})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="off-seg" className="block text-[13px] font-semibold">Customer group (optional)</label>
                  <select id="off-seg" className="mm-input mt-1.5" value={segmentId} onChange={(e) => setSegmentId(e.target.value)}>
                    <option value="">Everyone</option>
                    {segments.map((s) => (
                      <option key={s.id} value={s.id}>{s.everyday_name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="off-title" className="block text-[13px] font-semibold">Offer headline</label>
                <input id="off-title" className="mm-input mt-1.5" placeholder="e.g., 10% off Evening Chai" value={title} onChange={(e) => setTitle(e.target.value)} required />
              </div>

              <div>
                <span className="block text-[13px] font-semibold">Discount type</span>
                <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label="Discount type">
                  {DISCOUNT_TYPES.map((dt) => (
                    <button
                      key={dt.value}
                      type="button"
                      onClick={() => setDiscountType(dt.value)}
                      aria-pressed={discountType === dt.value}
                      className={`mm-chip ${discountType === dt.value ? 'mm-chip-active' : ''}`}
                    >
                      {dt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="off-val" className="block text-[13px] font-semibold">Discount value</label>
                  <input id="off-val" type="number" min={0} step="0.5" className="mm-input mt-1.5" value={discountValue} onChange={(e) => setDiscountValue(Number(e.target.value))} required />
                </div>
                <div>
                  <label htmlFor="off-exp" className="block text-[13px] font-semibold">Expiry date (optional)</label>
                  <input id="off-exp" type="date" className="mm-input mt-1.5" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
                </div>
              </div>

              <div>
                <label htmlFor="off-notes" className="block text-[13px] font-semibold">Redemption notes</label>
                <input id="off-notes" className="mm-input mt-1.5" placeholder="e.g., Valid Tue-Thu 3-6 PM, one per visit" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>

              {preview && (
                <div
                  role="status"
                  className={`rounded-[12px] border p-3.5 text-sm ${
                    preview.is_loss_making
                      ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200'
                      : 'border-tealaccent/30 bg-tealaccent/10 text-ink dark:text-[#F9FAFB]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    {preview.is_loss_making ? (
                      <AlertTriangle className="h-4 w-4 text-red-600" aria-hidden="true" />
                    ) : (
                      <ShieldCheck className="h-4 w-4 text-tealaccent" aria-hidden="true" />
                    )}
                    <span>
                      Profit Guard:{' '}
                      {preview.estimated_profit_per_item !== null
                        ? `Leaves ₹${preview.estimated_profit_per_item.toFixed(2)} profit per item (offer price ₹${preview.effective_price.toFixed(2)})`
                        : `Offer price ₹${preview.effective_price.toFixed(2)}`}
                    </span>
                  </div>
                  {preview.warning && <p className="mt-1 text-xs">{preview.warning}</p>}
                </div>
              )}

              <div className="flex flex-wrap gap-2.5">
                <button type="submit" className="mm-btn-primary">
                  <Tag className="h-4 w-4" aria-hidden="true" />
                  Save offer
                </button>
                {preview?.is_loss_making && (
                  <button type="button" onClick={(e) => handleCreate(e, true)} className="mm-btn-secondary border-red-400 text-red-700 dark:text-red-300">
                    Save anyway as loss-leader
                  </button>
                )}
              </div>
            </form>
          )}

          <div className="space-y-3">
            {offers.map((o) => (
              <div key={o.id} className="mm-card space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">{o.title}</h3>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-warm-hover px-2.5 py-0.5 text-xs font-semibold text-ink-muted dark:bg-night-hover dark:text-[#9CA3AF]">
                      {o.status}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${o.is_loss_making ? 'bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-200' : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200'}`}>
                      {o.is_loss_making ? 'Loss warning' : 'Margin safe'}
                    </span>
                  </div>
                </div>
                <p className="text-[14px] text-ink-muted dark:text-[#9CA3AF]">
                  {o.discount_type === 'percent' ? `${o.discount_value}% off` : `₹${o.discount_value} off`}
                  {o.estimated_profit_per_item !== null && ` · Est. profit: ₹${o.estimated_profit_per_item.toFixed(2)}/item`}
                </p>
                {o.redemption_notes && <p className="text-xs text-ink-muted dark:text-[#9CA3AF]">{o.redemption_notes}</p>}
                {canEdit && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => handleToggleOfferStatus(o)}
                      className="mm-btn-secondary px-3.5 py-1.5 text-xs"
                    >
                      {o.status === 'active' ? 'Mark expired' : 'Re-activate'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      }
      compartmentB={
        <RecommendationsPanel
          surface="offers"
          carouselTitle="Live Shop Offers & Profit Guard"
          extraCarouselItems={offerCarouselItems}
          tips={[
            'Profit Guard checks discount vs item cost before letting a campaign erode margins.',
            'Pair active offers with weekend customer segments for highest repeat redemption.',
          ]}
        />
      }
    />
  );
}
