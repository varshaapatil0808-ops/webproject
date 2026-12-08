import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Upload } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { DataQualityBadge } from '../components/DataQualityBadge';
import { PlainWord } from '../components/PlainWord';
import { PageShell } from '../components/PageShell';
import { RecommendationsPanel } from '../components/RecommendationsPanel';
import { CarouselItem } from '../components/AutoCarousel';
import { useTheme } from '../lib/theme';
import { AnalyticsOverview } from '../types/api';

export function AnalyticsPage() {
  const { user, activeShopId } = useAuth();
  const canEdit = user?.role === 'SELLER' || user?.role === 'ADMIN';
  const { dark } = useTheme();

  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [label, setLabel] = useState('This week');
  const [periodStart, setPeriodStart] = useState('2026-12-01');
  const [periodEnd, setPeriodEnd] = useState('2026-12-07');
  const [reach, setReach] = useState(300);
  const [clicks, setClicks] = useState(20);
  const [enquiries, setEnquiries] = useState(6);
  const [salesCount, setSalesCount] = useState(3);
  const [revenue, setRevenue] = useState(900);
  const [hasPhoto, setHasPhoto] = useState(true);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<AnalyticsOverview>('/api/v1/analytics/overview');
      setData(res);
    } catch (error) {
      setLoadError((error as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview, activeShopId]);

  const handleAddMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<{ overview: AnalyticsOverview }>('/api/v1/analytics/metrics', {
        method: 'POST',
        body: JSON.stringify({
          label,
          period_start: periodStart,
          period_end: periodEnd,
          reach: Number(reach),
          clicks: Number(clicks),
          enquiries: Number(enquiries),
          sales_count: Number(salesCount),
          revenue: Number(revenue),
          has_photo: hasPhoto,
          data_quality_label: 'entered',
        }),
      });
      setData(res.overview);
      setMsg('Results saved and Improvement Suggestions updated.');
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const handleCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErr('');
    setMsg('');
    const form = new FormData();
    form.append('file', file);
    try {
      const res = await apiFetch<{ result: { imported_metrics: number } }>('/api/v1/analytics/metrics/import', {
        method: 'POST',
        body: form,
      });
      setMsg(`Imported ${res.result.imported_metrics} row(s).`);
      await loadOverview();
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const metricCarouselItems: CarouselItem[] = useMemo(
    () =>
      (data?.series || []).map((row) => ({
        id: `metric-${row.id}`,
        title: row.label,
        subtitle: `${row.period_start} → ${row.period_end}`,
        description: `Reach ${row.reach} · Clicks ${row.clicks} · Enquiries ${row.enquiries} · Sales ${row.sales_count} (₹${row.revenue})`,
        badge: row.data_quality_label,
        imageUrl: '/images/admin-hub.svg',
      })),
    [data],
  );

  return (
    <PageShell
      header={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">Analytics (Honest Numbers)</h1>
            <p className="mt-0.5 text-[14px] text-ink-muted dark:text-[#9CA3AF]">
              {data?.note || 'Every figure is clearly tagged as entered, imported, measured, estimated, or sample data.'}
            </p>
          </div>
          {canEdit && (
            <label className="mm-btn-secondary cursor-pointer px-4 py-1.5 text-[13px]">
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Import CSV</span>
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={handleCsv} />
            </label>
          )}
        </div>
      }
      aState={{ loading, error: loadError, onRetry: loadOverview }}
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

          {data && (
            <div className="grid grid-cols-2 gap-3">
              <div className="mm-card">
                <PlainWord termKey="reach" />
                <p className="mt-2 text-2xl font-semibold">{data.totals.reach.toLocaleString('en-IN')}</p>
                {data.wow_change?.reach_pct != null && (
                  <p className="text-xs text-ink-muted dark:text-[#9CA3AF]">WoW: {data.wow_change.reach_pct}%</p>
                )}
              </div>
              <div className="mm-card">
                <PlainWord termKey="engagement" label="Clicks / Engagement" />
                <p className="mt-2 text-2xl font-semibold">{data.totals.clicks.toLocaleString('en-IN')}</p>
                {data.wow_change?.clicks_pct != null && (
                  <p className="text-xs text-ink-muted dark:text-[#9CA3AF]">WoW: {data.wow_change.clicks_pct}%</p>
                )}
              </div>
              <div className="mm-card">
                <PlainWord termKey="enquiries" />
                <p className="mt-2 text-2xl font-semibold">{data.totals.enquiries.toLocaleString('en-IN')}</p>
                {data.wow_change?.enquiries_pct != null && (
                  <p className="text-xs text-ink-muted dark:text-[#9CA3AF]">WoW: {data.wow_change.enquiries_pct}%</p>
                )}
              </div>
              <div className="mm-card">
                <PlainWord termKey="conversion" label="Sales & Revenue" />
                <p className="mt-2 text-2xl font-semibold">
                  {data.totals.sales_count} · ₹{data.totals.revenue.toLocaleString('en-IN')}
                </p>
              </div>
            </div>
          )}

          {data?.has_data && (
            <div className="mm-card">
              <h2 className="mb-3 text-base font-semibold">Enquiries &amp; Sales by Period</h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.series}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="label" interval={0} tick={{ fontSize: 11, fill: dark ? '#9CA3AF' : '#6B7280' }} />
                    <YAxis tick={{ fontSize: 12, fill: dark ? '#9CA3AF' : '#6B7280' }} />
                    <Tooltip />
                    <Bar dataKey="enquiries" name="Enquiries" fill="#0D9488" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="sales_count" name="Sales" fill={dark ? '#F59E0B' : '#111827'} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {canEdit && (
            <form onSubmit={handleAddMetric} className="mm-card grid gap-4 sm:grid-cols-2">
              <h2 className="text-base font-semibold sm:col-span-2">Log Weekly Campaign Results</h2>
              <div className="sm:col-span-2">
                <label htmlFor="m-label" className="block text-[13px] font-semibold">Week / post label</label>
                <input id="m-label" className="mm-input mt-1.5" value={label} onChange={(e) => setLabel(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="m-start" className="block text-[13px] font-semibold">Start date</label>
                <input id="m-start" type="date" className="mm-input mt-1.5" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="m-end" className="block text-[13px] font-semibold">End date</label>
                <input id="m-end" type="date" className="mm-input mt-1.5" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="m-reach" className="block text-[13px] font-semibold">Reach</label>
                <input id="m-reach" type="number" min={0} className="mm-input mt-1.5" value={reach} onChange={(e) => setReach(Number(e.target.value))} />
              </div>
              <div>
                <label htmlFor="m-clicks" className="block text-[13px] font-semibold">Clicks</label>
                <input id="m-clicks" type="number" min={0} className="mm-input mt-1.5" value={clicks} onChange={(e) => setClicks(Number(e.target.value))} />
              </div>
              <div>
                <label htmlFor="m-enq" className="block text-[13px] font-semibold">Enquiries</label>
                <input id="m-enq" type="number" min={0} className="mm-input mt-1.5" value={enquiries} onChange={(e) => setEnquiries(Number(e.target.value))} />
              </div>
              <div>
                <label htmlFor="m-sales" className="block text-[13px] font-semibold">Sales count</label>
                <input id="m-sales" type="number" min={0} className="mm-input mt-1.5" value={salesCount} onChange={(e) => setSalesCount(Number(e.target.value))} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="m-rev" className="block text-[13px] font-semibold">Revenue (₹)</label>
                <input id="m-rev" type="number" min={0} className="mm-input mt-1.5" value={revenue} onChange={(e) => setRevenue(Number(e.target.value))} />
              </div>
              <div className="flex items-center sm:col-span-2">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={hasPhoto} onChange={(e) => setHasPhoto(e.target.checked)} className="h-4 w-4 accent-tealaccent" />
                  <span>Included a photo</span>
                </label>
              </div>
              <div className="sm:col-span-2">
                <button type="submit" className="mm-btn-primary">Save weekly result</button>
              </div>
            </form>
          )}

          {data && data.series.length > 0 && (
            <div className="mm-card overflow-x-auto p-0">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-warm-border bg-warm-surface text-xs uppercase text-ink-muted dark:border-night-border dark:bg-night-bg dark:text-[#9CA3AF]">
                    <th className="px-4 py-3">Period</th>
                    <th className="px-4 py-3">Reach</th>
                    <th className="px-4 py-3">Clicks</th>
                    <th className="px-4 py-3">Enquiries</th>
                    <th className="px-4 py-3">Sales</th>
                    <th className="px-4 py-3">Data Label</th>
                  </tr>
                </thead>
                <tbody>
                  {data.series.map((row) => (
                    <tr key={row.id} className="border-b border-warm-border/70 last:border-b-0 dark:border-night-border/70">
                      <td className="px-4 py-3 font-medium">{row.label}</td>
                      <td className="px-4 py-3">{row.reach}</td>
                      <td className="px-4 py-3">{row.clicks}</td>
                      <td className="px-4 py-3">{row.enquiries}</td>
                      <td className="px-4 py-3">{row.sales_count} (₹{row.revenue})</td>
                      <td className="px-4 py-3"><DataQualityBadge label={row.data_quality_label} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      }
      compartmentB={
        <RecommendationsPanel
          surface="analytics"
          carouselTitle="Weekly Performance Snapshots"
          extraCarouselItems={metricCarouselItems}
          tips={[
            'Every number is tagged with its exact source so sample figures are never confused with live sales.',
            'Comparing photo vs text-only weeks feeds directly into Improvements.',
          ]}
        />
      }
    />
  );
}
