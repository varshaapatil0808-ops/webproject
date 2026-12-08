import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Trash2, Upload, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { DataQualityBadge } from '../components/DataQualityBadge';
import { PlainWord } from '../components/PlainWord';
import { PageShell } from '../components/PageShell';
import { RecommendationsPanel } from '../components/RecommendationsPanel';
import { CarouselItem } from '../components/AutoCarousel';
import { Customer, CustomerSegment } from '../types/api';

const CHANNELS = [
  { value: 'walk_in', label: 'Walk-in' },
  { value: 'phone', label: 'Phone / WhatsApp' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'email', label: 'Email' },
];

export function CustomersPage() {
  const { user, activeShopId } = useAuth();
  const canEdit = user?.role === 'SELLER' || user?.role === 'ADMIN';

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [segments, setSegments] = useState<CustomerSegment[]>([]);
  const [segStatus, setSegStatus] = useState<'computed' | 'insufficient_data'>('insufficient_data');
  const [minRequired, setMinRequired] = useState(6);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [channel, setChannel] = useState('walk_in');
  const [contact, setContact] = useState('');
  const [consent, setConsent] = useState(false);
  const [visits, setVisits] = useState(2);
  const [spend, setSpend] = useState(400);
  const [daysAgo, setDaysAgo] = useState(5);
  const [preferredDay, setPreferredDay] = useState<'weekday' | 'weekend'>('weekend');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [cRes, sRes] = await Promise.all([
        apiFetch<{ customers: Customer[] }>('/api/v1/customers'),
        apiFetch<{ status: 'computed' | 'insufficient_data'; min_required: number; segments: CustomerSegment[] }>(
          '/api/v1/segments',
        ),
      ]);
      setCustomers(cRes.customers);
      setSegments(sRes.segments);
      setSegStatus(sRes.status);
      setMinRequired(sRes.min_required);
    } catch (error) {
      setLoadError((error as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll, activeShopId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiFetch('/api/v1/customers', {
        method: 'POST',
        body: JSON.stringify({
          display_name: displayName,
          channel,
          contact,
          marketing_consent: consent,
          total_visits: Number(visits),
          total_spend: Number(spend),
          last_visit_days_ago: Number(daysAgo),
          preferred_day: preferredDay,
        }),
      });
      setDisplayName('');
      setContact('');
      setMsg('Customer saved and groups updated.');
      await loadAll();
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
      const res = await apiFetch<{ result: { imported_customers: number } }>('/api/v1/customers/import', {
        method: 'POST',
        body: form,
      });
      setMsg(`Imported ${res.result.imported_customers} customer(s).`);
      await loadAll();
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const handleToggleConsent = async (c: Customer) => {
    if (!canEdit) return;
    setErr('');
    try {
      await apiFetch(`/api/v1/customers/${c.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ marketing_consent: !c.marketing_consent }),
      });
      await loadAll();
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const handleDelete = async (id: number) => {
    if (!canEdit) return;
    setErr('');
    try {
      await apiFetch(`/api/v1/customers/${id}`, { method: 'DELETE' });
      await loadAll();
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const customerCarouselItems: CarouselItem[] = useMemo(() => {
    if (segments.length > 0 && segStatus === 'computed') {
      return segments.map((s) => ({
        id: `seg-${s.id}`,
        title: s.everyday_name,
        subtitle: `${s.member_count} customers`,
        description: s.ai_explanation,
        badge: s.top_product_name ? `Top: ${s.top_product_name}` : 'Segment',
        imageUrl: '/images/chai-bun.svg',
      }));
    }
    return customers.slice(0, 6).map((c) => ({
      id: `cust-${c.id}`,
      title: c.display_name,
      subtitle: `${c.total_visits} visits · ₹${c.total_spend.toFixed(0)}`,
      description: `Prefers ${c.preferred_day} visits via ${c.channel}.`,
      badge: c.marketing_consent ? 'Consented' : 'Walk-in',
      imageUrl: '/images/broker-network.svg',
    }));
  }, [segments, segStatus, customers]);

  return (
    <PageShell
      header={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">Customers &amp; Everyday Groups</h1>
            <p className="mt-0.5 text-[14px] text-ink-muted dark:text-[#9CA3AF]">
              <PlainWord termKey="segment" label="Groups are built first from clear visit and spend rules — never guessed." />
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

          <section aria-labelledby="groups-heading" className="space-y-3">
            <h2 id="groups-heading" className="text-base font-semibold">
              Customer Groups ({customers.length} recorded · minimum {minRequired} needed)
            </h2>
            {segStatus === 'insufficient_data' ? (
              <div className="mm-card border-amber-300 bg-amber-50/70 dark:border-amber-900/50 dark:bg-amber-950/30">
                <p className="font-semibold text-amber-950 dark:text-amber-200">
                  {segments[0]?.everyday_name || 'Not enough data yet'}
                </p>
                <p className="mt-1 text-sm text-amber-900 dark:text-amber-300">
                  {segments[0]?.ai_explanation || `Add at least ${minRequired} customers so MarketMate can group them accurately.`}
                </p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {segments.map((s) => (
                  <div key={s.id} className="mm-card space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[15px] font-semibold">{s.everyday_name}</h3>
                      <span className="inline-flex items-center gap-1 rounded-full bg-tealaccent/15 px-2.5 py-0.5 text-xs font-semibold text-tealaccent dark:text-tealaccent-bright">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        {s.member_count}
                      </span>
                    </div>
                    <p className="text-[13px] text-ink-muted dark:text-[#9CA3AF]">{s.ai_explanation}</p>
                    {s.top_product_name && (
                      <p className="text-xs font-semibold text-tealaccent dark:text-tealaccent-bright">
                        Most liked item: {s.top_product_name}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {canEdit && (
            <form onSubmit={handleAdd} className="mm-card space-y-4">
              <h2 className="text-base font-semibold">Add Customer</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cust-name" className="block text-[13px] font-semibold">Name / nickname</label>
                  <input id="cust-name" className="mm-input mt-1.5" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
                </div>
                <div>
                  <label htmlFor="cust-contact" className="block text-[13px] font-semibold">Contact (stored masked)</label>
                  <input id="cust-contact" className="mm-input mt-1.5" placeholder="Optional" value={contact} onChange={(e) => setContact(e.target.value)} />
                </div>
              </div>

              <div>
                <span className="block text-[13px] font-semibold">Channel</span>
                <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label="Channel">
                  {CHANNELS.map((ch) => (
                    <button
                      key={ch.value}
                      type="button"
                      onClick={() => setChannel(ch.value)}
                      aria-pressed={channel === ch.value}
                      className={`mm-chip ${channel === ch.value ? 'mm-chip-active' : ''}`}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <span className="block text-[13px] font-semibold">Usual visit day</span>
                  <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label="Usual visit day">
                    {(['weekend', 'weekday'] as const).map((day) => (
                      <button
                        key={day}
                        type="button"
                        onClick={() => setPreferredDay(day)}
                        aria-pressed={preferredDay === day}
                        className={`mm-chip capitalize ${preferredDay === day ? 'mm-chip-active' : ''}`}
                      >
                        {day}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="cust-visits" className="block text-xs font-semibold">Visits</label>
                    <input id="cust-visits" type="number" min={0} className="mm-input mt-1" value={visits} onChange={(e) => setVisits(Number(e.target.value))} />
                  </div>
                  <div>
                    <label htmlFor="cust-spend" className="block text-xs font-semibold">Spend (₹)</label>
                    <input id="cust-spend" type="number" min={0} className="mm-input mt-1" value={spend} onChange={(e) => setSpend(Number(e.target.value))} />
                  </div>
                  <div>
                    <label htmlFor="cust-days" className="block text-xs font-semibold">Days ago</label>
                    <input id="cust-days" type="number" min={0} className="mm-input mt-1" value={daysAgo} onChange={(e) => setDaysAgo(Number(e.target.value))} />
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="h-4 w-4 accent-tealaccent" />
                <span>Marketing consent given</span>
              </label>

              <button type="submit" className="mm-btn-primary">Add customer</button>
            </form>
          )}

          <div className="mm-card overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-warm-border bg-warm-surface text-xs uppercase text-ink-muted dark:border-night-border dark:bg-night-bg dark:text-[#9CA3AF]">
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Visits / Spend</th>
                  <th className="px-4 py-3">Consent</th>
                  <th className="px-4 py-3">Source</th>
                  {canEdit && <th className="px-4 py-3">Action</th>}
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id} className="border-b border-warm-border/70 last:border-b-0 dark:border-night-border/70">
                    <td className="px-4 py-3 font-medium">
                      {c.display_name}
                      {c.contact_masked && <span className="ml-2 text-xs text-ink-muted dark:text-[#9CA3AF]">{c.contact_masked}</span>}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {c.total_visits} visits · ₹{c.total_spend.toFixed(0)} ({c.preferred_day})
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => handleToggleConsent(c)}
                        className="rounded-full border border-warm-border px-2.5 py-0.5 text-xs font-semibold transition hover:bg-warm-hover dark:border-night-border dark:hover:bg-night-hover"
                      >
                        {c.marketing_consent ? 'Yes (revoke)' : 'No (grant)'}
                      </button>
                    </td>
                    <td className="px-4 py-3"><DataQualityBadge label={c.data_quality_label} /></td>
                    {canEdit && (
                      <td className="px-4 py-3">
                        <button type="button" onClick={() => handleDelete(c.id)} aria-label={`Delete ${c.display_name}`} className="text-red-600 hover:underline dark:text-red-400">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      }
      compartmentB={
        <RecommendationsPanel
          surface="customers"
          carouselTitle="Customer Wins & Everyday Segments"
          extraCarouselItems={customerCarouselItems}
          tips={[
            'Contact numbers are masked automatically and marketing consent can be revoked anytime.',
            'Groups update automatically once at least 6 customers are recorded.',
          ]}
        />
      }
    />
  );
}
