import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BadgeCheck, MapPin, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { AreaInsight } from '../types/api';
import { PageShell } from '../components/PageShell';
import { RecommendationsPanel } from '../components/RecommendationsPanel';
import { CarouselItem } from '../components/AutoCarousel';

const CATEGORY_LABELS: Record<AreaInsight['category'], string> = {
  demand_trend: 'Demand Trend',
  festival_season: 'Festival & Season',
  competitor_note: 'Competitor Note',
  pricing_note: 'Pricing Note',
};

export function InsightsPage() {
  const { user } = useAuth();
  const [insights, setInsights] = useState<AreaInsight[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [areaFilter, setAreaFilter] = useState('');

  const [areaName, setAreaName] = useState(user?.assigned_area || 'Pune');
  const [category, setCategory] = useState<AreaInsight['category']>('demand_trend');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [pricingNote, setPricingNote] = useState('');
  const [saving, setSaving] = useState(false);

  const canPublish = user?.role === 'AREA_EXPERT' || user?.role === 'ADMIN';

  const loadInsights = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = areaFilter.trim() ? `?area=${encodeURIComponent(areaFilter.trim())}` : '';
      const res = await apiFetch<{ insights: AreaInsight[] }>(`/api/v1/insights${qs}`);
      setInsights(res.insights || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load area insights.');
    } finally {
      setLoading(false);
    }
  }, [areaFilter]);

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch('/api/v1/insights', {
        method: 'POST',
        body: JSON.stringify({
          area_name: areaName,
          category,
          title,
          summary,
          pricing_note: pricingNote,
        }),
      });
      setTitle('');
      setSummary('');
      setPricingNote('');
      await loadInsights();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish insight.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/v1/insights/${id}`, { method: 'DELETE' });
      await loadInsights();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete insight.');
    }
  };

  const insightCarouselItems: CarouselItem[] = useMemo(
    () =>
      insights.map((ins) => ({
        id: `ins-${ins.id}`,
        title: ins.title,
        subtitle: `${ins.area_name} · ${CATEGORY_LABELS[ins.category]}`,
        description: ins.summary,
        badge: ins.author_verified ? 'Verified Expert' : 'Local Note',
        imageUrl: '/images/area-insight.svg',
      })),
    [insights],
  );

  return (
    <PageShell
      header={
        <div className="mm-card flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <MapPin className="h-5 w-5 text-tealaccent" aria-hidden="true" />
              <h1 className="text-2xl font-semibold">Local Area Market Insights</h1>
              {user?.role === 'AREA_EXPERT' && user.is_verified_expert && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Verified Expert ({user.assigned_area || 'Regional'})
                </span>
              )}
            </div>
            <p className="text-sm text-ink-muted dark:text-[#9CA3AF]">
              Field intelligence on festival demand, neighbourhood pricing bands, and local competitor shifts.
            </p>
          </div>
          <img
            src="/images/area-insight.svg"
            alt="Area market storefront intelligence"
            className="h-16 w-24 rounded-xl border border-warm-border object-cover dark:border-night-border"
          />
        </div>
      }
      aState={{ loading, error, onRetry: loadInsights }}
      compartmentA={
        <div className="space-y-5">
          {canPublish && (
            <form onSubmit={handlePublish} className="mm-card space-y-4">
              <h2 className="text-base font-semibold">Publish Local Insight</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="insight-area" className="mb-1 block text-xs font-medium">
                    Area / City
                  </label>
                  <input
                    id="insight-area"
                    className="mm-input"
                    value={areaName}
                    onChange={(e) => setAreaName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="insight-cat" className="mb-1 block text-xs font-medium">
                    Insight Category
                  </label>
                  <select
                    id="insight-cat"
                    className="mm-input"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as AreaInsight['category'])}
                  >
                    <option value="demand_trend">Demand Trend</option>
                    <option value="festival_season">Festival & Season</option>
                    <option value="competitor_note">Competitor Note</option>
                    <option value="pricing_note">Pricing Note</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="insight-title" className="mb-1 block text-xs font-medium">
                  Headline
                </label>
                <input
                  id="insight-title"
                  className="mm-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Evening snack bundles surging near FC Road"
                  required
                />
              </div>
              <div>
                <label htmlFor="insight-summary" className="mb-1 block text-xs font-medium">
                  Observation & Actionable Tip
                </label>
                <textarea
                  id="insight-summary"
                  className="mm-input min-h-[84px]"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="What changed this week, who is buying, and what offers convert?"
                  required
                />
              </div>
              <div>
                <label htmlFor="insight-price" className="mb-1 block text-xs font-medium">
                  Pricing Benchmark (optional)
                </label>
                <input
                  id="insight-price"
                  className="mm-input"
                  value={pricingNote}
                  onChange={(e) => setPricingNote(e.target.value)}
                  placeholder="Most buyers accept Rs 120–160 evening combo packs"
                />
              </div>
              <button type="submit" disabled={saving} className="mm-btn-primary">
                <Plus className="h-4 w-4" aria-hidden="true" />
                {saving ? 'Publishing...' : 'Publish Insight'}
              </button>
            </form>
          )}

          <div className="mm-card flex items-center gap-3">
            <label htmlFor="filter-area" className="shrink-0 text-xs font-semibold text-ink-muted dark:text-[#9CA3AF]">
              Filter by area
            </label>
            <input
              id="filter-area"
              className="mm-input"
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              placeholder="e.g. Pune, Indiranagar..."
            />
          </div>

          <div className="space-y-3">
            {insights.length === 0 ? (
              <div className="mm-card text-center text-sm text-ink-muted dark:text-[#9CA3AF]">
                No local insights published for this filter yet.
              </div>
            ) : (
              insights.map((ins) => (
                <article key={ins.id} className="mm-card space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-tealaccent/10 px-2.5 py-0.5 text-[11px] font-semibold text-tealaccent dark:text-tealaccent-bright">
                        {ins.area_name}
                      </span>
                      <span className="text-[11px] font-medium text-ink-muted dark:text-[#9CA3AF]">
                        {CATEGORY_LABELS[ins.category]}
                      </span>
                      {ins.author_verified && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                          Verified Expert
                        </span>
                      )}
                    </div>
                    {(user?.role === 'ADMIN' || user?.id === ins.author_user_id) && (
                      <button
                        type="button"
                        onClick={() => handleDelete(ins.id)}
                        aria-label={`Delete insight ${ins.title}`}
                        className="rounded-lg p-1 text-ink-muted hover:text-rose-600 dark:text-[#9CA3AF]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <h3 className="text-base font-semibold">{ins.title}</h3>
                  <p className="text-sm text-ink-muted dark:text-[#9CA3AF]">{ins.summary}</p>
                  {ins.pricing_note && (
                    <p className="rounded-lg bg-warm-surface px-3 py-2 text-xs font-medium dark:bg-night-surface">
                      Pricing benchmark: {ins.pricing_note}
                    </p>
                  )}
                </article>
              ))
            )}
          </div>
        </div>
      }
      compartmentB={
        <RecommendationsPanel
          surface="insights"
          carouselTitle="Local Demand & Festival Pulses"
          extraCarouselItems={insightCarouselItems}
          tips={[
            'Area experts browse seller profiles in read-only mode and share grounded market notes.',
            'Sellers see these insights inside Offer Lab and Content Studio recommendations automatically.',
          ]}
        />
      }
    />
  );
}
