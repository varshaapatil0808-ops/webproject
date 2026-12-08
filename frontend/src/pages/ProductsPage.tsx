import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Package, Trash2, Upload } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { DataQualityBadge } from '../components/DataQualityBadge';
import { PlainWord } from '../components/PlainWord';
import { PageShell } from '../components/PageShell';
import { RecommendationsPanel } from '../components/RecommendationsPanel';
import { CarouselItem } from '../components/AutoCarousel';
import { Product } from '../types/api';

export function ProductsPage() {
  const { user, activeShopId } = useAuth();
  const canEdit = user?.role === 'SELLER' || user?.role === 'ADMIN';

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const [description, setDescription] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<{ products: Product[] }>('/api/v1/products');
      setProducts(res.products);
    } catch (err) {
      setLoadError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts, activeShopId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    try {
      if (editingId !== null) {
        await apiFetch(`/api/v1/products/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name,
            price: Number(price),
            cost: cost ? Number(cost) : null,
            description,
          }),
        });
        setStatusMsg('Product updated.');
        setEditingId(null);
      } else {
        await apiFetch('/api/v1/products', {
          method: 'POST',
          body: JSON.stringify({
            name,
            price: Number(price),
            cost: cost ? Number(cost) : null,
            description,
          }),
        });
        setStatusMsg('Product added.');
      }
      setName('');
      setPrice('');
      setCost('');
      setDescription('');
      await loadProducts();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const startEdit = (p: Product) => {
    setEditingId(p.id);
    setName(p.name);
    setPrice(String(p.price));
    setCost(p.cost !== null ? String(p.cost) : '');
    setDescription(p.description || '');
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setStatusMsg('');
    const form = new FormData();
    form.append('file', file);
    try {
      const res = await apiFetch<{ result: { imported_products: number } }>('/api/v1/products/import', {
        method: 'POST',
        body: form,
      });
      setStatusMsg(`Imported ${res.result.imported_products} product(s) from CSV.`);
      await loadProducts();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handlePhotoUpload = async (productId: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    const form = new FormData();
    form.append('file', file);
    try {
      await apiFetch(`/api/v1/products/${productId}/photo`, { method: 'POST', body: form });
      setStatusMsg('Product photo updated.');
      await loadProducts();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDelete = async (id: number) => {
    setError('');
    try {
      await apiFetch(`/api/v1/products/${id}`, { method: 'DELETE' });
      await loadProducts();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const productCarouselItems: CarouselItem[] = useMemo(
    () =>
      products.map((p) => ({
        id: `prod-${p.id}`,
        title: p.name,
        subtitle: `₹${p.price.toFixed(0)}${p.margin !== null ? ` · Margin ₹${p.margin.toFixed(0)}` : ''}`,
        description: p.description || 'Featured item in your shop catalog.',
        badge: p.data_quality_label,
        imageUrl: p.photo_url,
      })),
    [products],
  );

  return (
    <PageShell
      header={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">Products &amp; Services</h1>
            <p className="mt-0.5 text-[14px] text-ink-muted dark:text-[#9CA3AF]">
              Add selling price and optional item cost so Offer Lab can guard your profit.
            </p>
          </div>
          {canEdit && (
            <label className="mm-btn-secondary cursor-pointer px-4 py-1.5 text-[13px]">
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Import CSV</span>
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={handleCsvUpload} />
            </label>
          )}
        </div>
      }
      aState={{ loading, error: loadError, onRetry: loadProducts }}
      compartmentA={
        <div className="space-y-6">
          {statusMsg && (
            <div role="status" className="rounded-[12px] border border-tealaccent/30 bg-tealaccent/10 p-3 text-sm text-tealaccent-dark dark:text-tealaccent-bright">
              {statusMsg}
            </div>
          )}
          {error && (
            <div role="alert" className="rounded-[12px] border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
              {error}
            </div>
          )}

          {canEdit && (
            <form onSubmit={handleAdd} className="mm-card grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prod-name" className="block text-[13px] font-semibold">Item name</label>
                <input id="prod-name" className="mm-input mt-1.5" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="prod-price" className="block text-[13px] font-semibold">Selling price (₹)</label>
                <input id="prod-price" type="number" step="0.01" min="0.01" className="mm-input mt-1.5" value={price} onChange={(e) => setPrice(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="prod-cost" className="block text-[13px] font-semibold">
                  <PlainWord termKey="margin" label="Your cost (₹, optional)" />
                </label>
                <input id="prod-cost" type="number" step="0.01" min="0" className="mm-input mt-1.5" value={cost} onChange={(e) => setCost(e.target.value)} />
              </div>
              <div>
                <label htmlFor="prod-desc" className="block text-[13px] font-semibold">Short description</label>
                <input id="prod-desc" className="mm-input mt-1.5" value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button type="submit" className="mm-btn-primary">
                  {editingId !== null ? 'Save product changes' : 'Add product or service'}
                </button>
                {editingId !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setName('');
                      setPrice('');
                      setCost('');
                      setDescription('');
                    }}
                    className="mm-btn-secondary"
                  >
                    Cancel edit
                  </button>
                )}
              </div>
            </form>
          )}

          <div className="space-y-4">
            {products.map((p) => (
              <article key={p.id} className="mm-card space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold">{p.name}</h2>
                      <DataQualityBadge label={p.data_quality_label} />
                    </div>
                    <p className="text-[14px] font-semibold text-tealaccent dark:text-tealaccent-bright">
                      Price: ₹{p.price.toFixed(2)}
                      {p.cost !== null ? ` · Cost: ₹${p.cost.toFixed(2)} · Margin: ₹${(p.margin ?? 0).toFixed(2)}` : ' · Cost not entered'}
                    </p>
                    {p.description && <p className="text-[14px] text-ink-muted dark:text-[#9CA3AF]">{p.description}</p>}
                  </div>
                  {p.photo_url ? (
                    <img
                      src={p.photo_url}
                      alt={p.name}
                      loading="lazy"
                      className="h-16 w-16 shrink-0 rounded-[10px] border border-warm-border object-cover dark:border-night-border"
                    />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[10px] border border-warm-border bg-warm-surface text-ink-muted dark:border-night-border dark:bg-night-bg dark:text-[#9CA3AF]">
                      <Package className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
                    </div>
                  )}
                </div>

                {canEdit && (
                  <div className="flex items-center justify-between border-t border-warm-border pt-3 text-[13px] dark:border-night-border">
                    <div className="flex items-center gap-4">
                      <label className="cursor-pointer font-semibold text-tealaccent hover:underline dark:text-tealaccent-bright">
                        {p.photo_url ? 'Change photo' : 'Upload photo'}
                        <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => handlePhotoUpload(p.id, e)} />
                      </label>
                      <button
                        type="button"
                        onClick={() => startEdit(p)}
                        className="font-semibold text-ink-muted hover:text-ink hover:underline dark:text-[#9CA3AF] dark:hover:text-[#F9FAFB]"
                      >
                        Edit
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id)}
                      className="inline-flex items-center gap-1 font-medium text-red-600 hover:underline dark:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                )}
              </article>
            ))}
            {products.length === 0 && (
              <p className="text-sm text-ink-muted dark:text-[#9CA3AF]">
                No items added yet. Add your first product or import a CSV above.
              </p>
            )}
          </div>
        </div>
      }
      compartmentB={
        <RecommendationsPanel
          surface="products"
          carouselTitle="Top Products & Margin Highlights"
          extraCarouselItems={productCarouselItems}
          tips={[
            'Items with entered cost automatically unlock Offer Lab safe-discount protection.',
            'Items with photos typically drive stronger clicks in Analytics.',
          ]}
        />
      }
    />
  );
}
