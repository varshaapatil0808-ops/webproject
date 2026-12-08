import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, CheckSquare, FileDown } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { DataQualityBadge } from '../components/DataQualityBadge';
import { PageShell } from '../components/PageShell';
import { RecommendationsPanel } from '../components/RecommendationsPanel';
import { CarouselItem } from '../components/AutoCarousel';
import { Campaign, Product } from '../types/api';

interface SuggestedPlan {
  title: string;
  goal: string;
  budget_inr: number;
  duration_weeks: number;
  reasoning_plain: string;
  slots: Array<{
    week_number: number;
    day_label: string;
    slot_type: string;
    task_title: string;
    suggested_caption: string;
  }>;
}

const WEEK_OPTIONS = [1, 2, 4];

export function CampaignPlannerPage() {
  const { user, activeShopId } = useAuth();
  const canEdit = user?.role === 'SELLER' || user?.role === 'ADMIN';

  const [products, setProducts] = useState<Product[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [productId, setProductId] = useState('');
  const [goal, setGoal] = useState('Bring more weekend walk-ins');
  const [budget, setBudget] = useState(500);
  const [weeks, setWeeks] = useState(2);
  const [season, setSeason] = useState('everyday');
  const [suggestion, setSuggestion] = useState<SuggestedPlan | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [p, c] = await Promise.all([
        apiFetch<{ products: Product[] }>('/api/v1/products'),
        apiFetch<{ campaigns: Campaign[] }>('/api/v1/campaigns'),
      ]);
      setProducts(p.products);
      setCampaigns(c.campaigns);
    } catch (error) {
      setLoadError((error as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, activeShopId]);

  const handleSuggest = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<{ suggestion: SuggestedPlan }>('/api/v1/campaigns/suggest', {
        method: 'POST',
        body: JSON.stringify({
          product_id: productId ? Number(productId) : null,
          goal,
          budget_inr: Number(budget),
          duration_weeks: Number(weeks),
          season,
        }),
      });
      setSuggestion(res.suggestion);
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const handleSaveSuggested = async () => {
    if (!suggestion) return;
    setErr('');
    try {
      await apiFetch('/api/v1/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          ...suggestion,
          product_id: productId ? Number(productId) : null,
        }),
      });
      setSuggestion(null);
      setMsg('Campaign saved to your weekly calendar.');
      await loadData();
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const toggleSlot = async (campaignId: number, slotId: number, current: string) => {
    if (!canEdit) return;
    setErr('');
    try {
      const next = current === 'completed' ? 'pending' : 'completed';
      await apiFetch(`/api/v1/campaigns/${campaignId}/slots/${slotId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      await loadData();
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const campaignCarouselItems: CarouselItem[] = useMemo(
    () =>
      campaigns.map((c) => ({
        id: `camp-${c.id}`,
        title: c.title,
        subtitle: `Budget ₹${c.budget_inr} · ${c.duration_weeks} week(s)`,
        description: c.reasoning_plain || c.goal,
        badge: c.status,
        imageUrl: products.find((p) => p.id === c.product_id)?.photo_url || '/images/chai-bun.svg',
      })),
    [campaigns, products],
  );

  return (
    <PageShell
      header={
        <div>
          <h1 className="text-xl font-semibold">Week-by-Week Campaign Planner</h1>
          <p className="mt-0.5 text-[14px] text-ink-muted dark:text-[#9CA3AF]">
            Get a suggested plan matched to your product, budget, and season — explained in plain words.
          </p>
        </div>
      }
      aState={{ loading, error: loadError, onRetry: loadData }}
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

          {canEdit && (
            <form onSubmit={handleSuggest} className="mm-card space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="camp-prod" className="block text-[13px] font-semibold">Product</label>
                  <select id="camp-prod" className="mm-input mt-1.5" value={productId} onChange={(e) => setProductId(e.target.value)}>
                    <option value="">All favourites</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="camp-budget" className="block text-[13px] font-semibold">Budget (₹)</label>
                  <input id="camp-budget" type="number" min={0} className="mm-input mt-1.5" value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
                </div>
              </div>

              <div>
                <label htmlFor="camp-goal" className="block text-[13px] font-semibold">Goal</label>
                <input id="camp-goal" className="mm-input mt-1.5" value={goal} onChange={(e) => setGoal(e.target.value)} required />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <span className="block text-[13px] font-semibold">Duration</span>
                  <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label="Duration weeks">
                    {WEEK_OPTIONS.map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setWeeks(w)}
                        aria-pressed={weeks === w}
                        className={`mm-chip ${weeks === w ? 'mm-chip-active' : ''}`}
                      >
                        {w} week{w > 1 ? 's' : ''}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label htmlFor="camp-season" className="block text-[13px] font-semibold">Season</label>
                  <input id="camp-season" aria-label="Season" className="mm-input mt-1.5" value={season} onChange={(e) => setSeason(e.target.value)} />
                </div>
              </div>

              <button type="submit" className="mm-btn-primary">
                <Calendar className="h-4 w-4" aria-hidden="true" />
                Suggest weekly campaign
              </button>
            </form>
          )}

          {suggestion && canEdit && (
            <section className="mm-card border-tealaccent/40 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold">{suggestion.title}</h2>
                <button type="button" onClick={handleSaveSuggested} className="mm-btn-primary px-4 py-1.5 text-xs">
                  Save campaign to calendar
                </button>
              </div>
              <p className="rounded-[10px] bg-warm-surface p-3 text-[13px] text-ink-muted dark:bg-night-bg dark:text-[#9CA3AF]">
                <strong className="text-ink dark:text-[#F9FAFB]">Why this plan:</strong> {suggestion.reasoning_plain}
              </p>
              <div className="space-y-2.5">
                {suggestion.slots.map((s, idx) => (
                  <div key={idx} className="rounded-[10px] border border-warm-border p-3 text-sm dark:border-night-border">
                    <p className="text-xs font-semibold text-tealaccent dark:text-tealaccent-bright">{s.day_label}</p>
                    <p className="mt-1 font-semibold">{s.task_title}</p>
                    <p className="mt-0.5 text-xs text-ink-muted dark:text-[#9CA3AF]">{s.suggested_caption}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="space-y-5">
            {campaigns.map((c) => (
              <section key={c.id} className="mm-card space-y-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold">{c.title}</h2>
                      <DataQualityBadge label={c.data_quality_label} />
                    </div>
                    <p className="mt-0.5 text-xs text-ink-muted dark:text-[#9CA3AF]">
                      Goal: {c.goal} · Budget: ₹{c.budget_inr} · {c.duration_weeks} week(s)
                    </p>
                  </div>
                  <a href={`/api/v1/campaigns/${c.id}/export-pdf`} className="mm-btn-secondary px-3.5 py-1.5 text-xs">
                    <FileDown className="h-4 w-4" aria-hidden="true" />
                    Export PDF
                  </a>
                </div>

                {c.reasoning_plain && (
                  <p className="text-[13px] text-ink-muted dark:text-[#9CA3AF]">{c.reasoning_plain}</p>
                )}

                <div className="space-y-2.5">
                  {c.slots.map((slot) => (
                    <div key={slot.id} className="rounded-[10px] border border-warm-border bg-warm-surface p-3 text-sm dark:border-night-border dark:bg-night-bg">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-tealaccent dark:text-tealaccent-bright">{slot.day_label}</span>
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => toggleSlot(c.id, slot.id, slot.status)}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition ${
                            slot.status === 'completed'
                              ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200'
                              : 'border border-warm-border bg-white text-ink-muted dark:border-night-border dark:bg-night-card dark:text-[#9CA3AF]'
                          }`}
                        >
                          <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                          {slot.status}
                        </button>
                      </div>
                      <p className="mt-1 font-semibold">{slot.task_title}</p>
                      <p className="mt-0.5 text-xs text-ink-muted dark:text-[#9CA3AF]">{slot.suggested_caption}</p>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      }
      compartmentB={
        <RecommendationsPanel
          surface="campaigns"
          carouselTitle="Active Campaigns & Seasonal Ideas"
          extraCarouselItems={campaignCarouselItems}
          tips={[
            'Zero-budget and low-budget weeks focus on repeat customers and photo updates.',
            'Export any campaign as PDF to keep near your billing counter.',
          ]}
        />
      }
    />
  );
}
