import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../lib/api';
import { PageShell } from '../components/PageShell';
import { RecommendationsPanel } from '../components/RecommendationsPanel';
import { CarouselItem } from '../components/AutoCarousel';

interface AdminPlan {
  id: number;
  slug: string;
  name: string;
  price_inr: number;
  monthly_ai_limit: number;
  daily_ai_limit: number;
  is_placeholder: boolean;
}

interface AdminTemplate {
  id: number;
  slug: string;
  name: string;
  category: string;
  prompt_version: string;
  system_instructions: string;
}

interface AdminOverview {
  plans: AdminPlan[];
  templates: AdminTemplate[];
  abuse_reviews: Array<{
    id: number;
    business_id: number;
    reason: string;
    status: string;
  }>;
  brand: { tagline: string };
}

export function AdminPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [tagline, setTagline] = useState('');
  const [planEdits, setPlanEdits] = useState<Record<number, { price: number; monthly: number; daily: number }>>({});
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadAdmin = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await apiFetch<AdminOverview>('/api/v1/admin/overview');
      setData(res);
      setTagline(res.brand.tagline);
      const nextEdits: Record<number, { price: number; monthly: number; daily: number }> = {};
      for (const p of res.plans) {
        nextEdits[p.id] = { price: p.price_inr, monthly: p.monthly_ai_limit, daily: p.daily_ai_limit };
      }
      setPlanEdits(nextEdits);
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  const savePlan = async (planId: number) => {
    const edit = planEdits[planId];
    if (!edit) return;
    setErr('');
    setMsg('');
    try {
      await apiFetch(`/api/v1/admin/plans/${planId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          price_inr: Number(edit.price),
          monthly_ai_limit: Number(edit.monthly),
          daily_ai_limit: Number(edit.daily),
        }),
      });
      setMsg('Plan updated in database.');
      await loadAdmin();
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const saveTagline = async () => {
    setErr('');
    setMsg('');
    try {
      await apiFetch('/api/v1/admin/settings/brand', {
        method: 'PATCH',
        body: JSON.stringify({ tagline, tagline_is_placeholder: true }),
      });
      setMsg('Global tagline updated.');
      await loadAdmin();
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const updateReview = async (id: number, status: 'cleared' | 'restricted') => {
    setErr('');
    try {
      await apiFetch(`/api/v1/admin/abuse-reviews/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadAdmin();
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const adminCarouselItems: CarouselItem[] = useMemo(
    () =>
      (data?.plans || []).map((p) => ({
        id: `plan-${p.id}`,
        title: `${p.name} (₹${p.price_inr}/mo)`,
        subtitle: `Slug: ${p.slug}`,
        description: `Monthly AI limit ${p.monthly_ai_limit} · Daily limit ${p.daily_ai_limit}`,
        badge: p.is_placeholder ? 'Placeholder' : 'Live',
        imageUrl: '/images/admin-hub.svg',
      })),
    [data],
  );

  return (
    <PageShell
      header={
        <div className="mm-card flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Platform Admin</h1>
            <p className="text-sm text-ink-muted dark:text-[#9CA3AF]">
              Manage subscription tiers, AI quotas, templates, and moderation queue.
            </p>
          </div>
          <img
            src="/images/admin-hub.svg"
            alt="Platform Admin Control Panel"
            className="h-16 w-24 rounded-xl border border-warm-border object-cover dark:border-night-border"
          />
        </div>
      }
      aState={{ loading, error: err && !data ? err : null, onRetry: loadAdmin }}
      compartmentA={
        <div className="space-y-6">
          {msg && <div role="status" className="rounded-xl bg-tealaccent/10 p-3 text-sm text-tealaccent-dark dark:text-tealaccent-bright">{msg}</div>}
          {err && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-900 dark:bg-red-950/40 dark:text-red-200">{err}</div>}

          {data && (
            <>
              <section className="mm-card space-y-3">
                <h2 className="text-lg font-bold">Global Tagline Setting</h2>
                <div className="flex flex-wrap gap-2">
                  <input aria-label="Global tagline" className="mm-input max-w-md" value={tagline} onChange={(e) => setTagline(e.target.value)} />
                  <button type="button" onClick={saveTagline} className="mm-btn-primary">Save tagline</button>
                </div>
              </section>

              <section className="mm-card space-y-3">
                <h2 className="text-lg font-bold">Editable Plans (No Code Needed)</h2>
                <div className="grid gap-3 md:grid-cols-3">
                  {data.plans.map((p) => {
                    const edit = planEdits[p.id] || { price: p.price_inr, monthly: p.monthly_ai_limit, daily: p.daily_ai_limit };
                    return (
                      <div key={p.id} className="space-y-2 rounded-xl border border-warm-border p-3 text-sm dark:border-night-border">
                        <p className="font-bold">{p.name} ({p.slug})</p>
                        <label className="block text-xs">
                          Price (₹/mo)
                          <input
                            type="number"
                            min={0}
                            className="mm-input mt-1"
                            value={edit.price}
                            onChange={(e) => setPlanEdits({ ...planEdits, [p.id]: { ...edit, price: Number(e.target.value) } })}
                          />
                        </label>
                        <label className="block text-xs">
                          Monthly AI limit
                          <input
                            type="number"
                            min={1}
                            className="mm-input mt-1"
                            value={edit.monthly}
                            onChange={(e) => setPlanEdits({ ...planEdits, [p.id]: { ...edit, monthly: Number(e.target.value) } })}
                          />
                        </label>
                        <label className="block text-xs">
                          Daily AI limit
                          <input
                            type="number"
                            min={1}
                            className="mm-input mt-1"
                            value={edit.daily}
                            onChange={(e) => setPlanEdits({ ...planEdits, [p.id]: { ...edit, daily: Number(e.target.value) } })}
                          />
                        </label>
                        <button type="button" onClick={() => savePlan(p.id)} className="mm-btn-primary w-full px-3 py-1.5 text-xs">
                          Save plan
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="mm-card space-y-3">
                <h2 className="text-lg font-bold">Content Templates</h2>
                {data.templates.map((t) => (
                  <div key={t.id} className="rounded-xl border border-warm-border p-3 text-sm dark:border-night-border">
                    <p className="font-bold">{t.name} ({t.prompt_version})</p>
                    <p className="text-xs text-ink-muted dark:text-slate-400">{t.system_instructions}</p>
                  </div>
                ))}
              </section>

              <section className="mm-card space-y-2">
                <h2 className="text-lg font-bold">Abuse Review Queue</h2>
                {data.abuse_reviews.length === 0 ? (
                  <p className="text-sm text-ink-muted">No open abuse reviews.</p>
                ) : (
                  data.abuse_reviews.map((r) => (
                    <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warm-border p-3 text-sm dark:border-night-border">
                      <span>Business #{r.business_id}: {r.reason} [{r.status}]</span>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => updateReview(r.id, 'cleared')} className="mm-btn-secondary px-2.5 py-1 text-xs">Clear</button>
                        <button type="button" onClick={() => updateReview(r.id, 'restricted')} className="mm-btn-secondary px-2.5 py-1 text-xs text-red-600">Restrict</button>
                      </div>
                    </div>
                  ))
                )}
              </section>
            </>
          )}
        </div>
      }
      compartmentB={
        <RecommendationsPanel
          surface="admin"
          carouselTitle="Platform Plans & Insights Overview"
          extraCarouselItems={adminCarouselItems}
          tips={[
            'Plan pricing and AI quota limits can be updated live in PostgreSQL without redeployment.',
            'Review flagged businesses in the queue to clear or restrict access cleanly.',
          ]}
        />
      }
    />
  );
}
