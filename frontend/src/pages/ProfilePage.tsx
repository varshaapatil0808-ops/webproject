import React, { useEffect, useState } from 'react';
import { MapPin, Store } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { usePlainWords } from '../context/PlainWordsContext';
import { Business } from '../types/api';
import { PageShell } from '../components/PageShell';
import { RecommendationsPanel } from '../components/RecommendationsPanel';

const TONES = ['Warm & friendly', 'Crisp & modern', 'Playful', 'Calm & trustworthy'];

interface ProfileStats {
  products_count: number;
  campaigns_count: number;
  customers_count: number;
}

export function ProfilePage() {
  const { user, business, setBusiness } = useAuth();
  const { setPlainWords } = usePlainWords();
  const canEdit = user?.role === 'SELLER' || user?.role === 'ADMIN';

  const [name, setName] = useState(business?.name || '');
  const [businessType, setBusinessType] = useState(business?.business_type || '');
  const [location, setLocation] = useState(business?.location || '');
  const [audience, setAudience] = useState(business?.target_audience || '');
  const [tone, setTone] = useState(business?.brand_tone || 'Warm & friendly');
  const [budget, setBudget] = useState(business?.monthly_budget_inr ?? 0);
  const [tagline, setTagline] = useState(business?.tagline || 'Your marketing, made simple.');
  const [instagram, setInstagram] = useState(business?.social_handles?.instagram || '');
  const [plainDefault, setPlainDefault] = useState(business?.plain_words_enabled ?? true);
  const [stats, setStats] = useState<ProfileStats>({
    products_count: 0,
    campaigns_count: 0,
    customers_count: 0,
  });
  const [editing, setEditing] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!business) return;
    setName(business.name);
    setBusinessType(business.business_type);
    setLocation(business.location);
    setAudience(business.target_audience);
    setTone(business.brand_tone);
    setBudget(business.monthly_budget_inr);
    setTagline(business.tagline);
    setInstagram(business.social_handles?.instagram || '');
    setPlainDefault(business.plain_words_enabled);
    apiFetch<ProfileStats>('/api/v1/account/usage')
      .then(setStats)
      .catch(() => undefined);
  }, [business]);

  if (!business) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg('');
    setError('');
    try {
      const res = await apiFetch<{ business: Business }>('/api/v1/business', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          business_type: businessType,
          location,
          target_audience: audience,
          brand_tone: tone,
          monthly_budget_inr: Number(budget),
          tagline,
          social_handles: { ...(business.social_handles || {}), instagram },
          plain_words_enabled: plainDefault,
        }),
      });
      setBusiness(res.business);
      setPlainWords(res.business.plain_words_enabled);
      setSavedMsg('Business profile updated.');
      setEditing(false);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <PageShell
      compartmentA={
        <div className="space-y-6">
          {/* Instagram-style Shop Profile Header */}
          <section className="mm-card space-y-5">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                <div className="mm-gradient shrink-0 rounded-full p-[3px]">
                  <div className="rounded-full bg-white p-[3px] dark:bg-night-card">
                    <img
                      src="/images/chai-bun.svg"
                      alt={`${business.name} avatar`}
                      className="h-20 w-20 rounded-full bg-warm-surface object-cover dark:bg-night-bg"
                    />
                  </div>
                </div>
                <div className="sm:hidden">
                  <h1 className="text-xl font-semibold">{business.name}</h1>
                  <p className="text-xs text-ink-muted dark:text-[#9CA3AF]">{business.business_type}</p>
                </div>
              </div>

              <div className="flex-1 space-y-3">
                <div className="hidden flex-wrap items-center justify-between gap-2 sm:flex">
                  <h1 className="text-xl font-semibold">{business.name}</h1>
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() => setEditing((v) => !v)}
                      className="mm-btn-secondary px-4 py-1.5 text-[13px]"
                    >
                      {editing ? 'Close editor' : 'Edit profile'}
                    </button>
                  ) : (
                    <span className="rounded-full bg-warm-surface px-3 py-1 text-xs font-medium text-ink-muted dark:bg-night-bg dark:text-[#9CA3AF]">
                      Read-only view
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-[12px] bg-warm-surface px-3 py-2.5 text-center dark:bg-night-bg">
                  <div>
                    <p className="text-base font-semibold">{stats.products_count}</p>
                    <p className="text-xs text-ink-muted dark:text-[#9CA3AF]">Products</p>
                  </div>
                  <div>
                    <p className="text-base font-semibold">{stats.campaigns_count}</p>
                    <p className="text-xs text-ink-muted dark:text-[#9CA3AF]">Campaigns</p>
                  </div>
                  <div>
                    <p className="text-base font-semibold">{stats.customers_count}</p>
                    <p className="text-xs text-ink-muted dark:text-[#9CA3AF]">Customers</p>
                  </div>
                </div>

                <div className="space-y-1 text-[14px]">
                  <p className="hidden font-medium text-ink-muted sm:block dark:text-[#9CA3AF]">
                    {business.business_type} · Tone: {business.brand_tone}
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-ink-muted dark:text-[#9CA3AF]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-tealaccent" aria-hidden="true" />
                    <span>{business.location}</span>
                    {business.social_handles?.instagram && <span>· {business.social_handles.instagram}</span>}
                  </p>
                  <p className="text-[14px] text-ink dark:text-[#F9FAFB]">{business.target_audience}</p>
                </div>

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setEditing((v) => !v)}
                    className="mm-btn-secondary w-full sm:hidden"
                  >
                    {editing ? 'Close editor' : 'Edit profile'}
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-warm-border pt-4 dark:border-night-border">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium text-ink-muted dark:text-[#9CA3AF]">
                  <Store className="h-3.5 w-3.5 text-tealaccent" aria-hidden="true" />
                  Profile completeness
                </span>
                <span className="font-semibold text-tealaccent dark:text-tealaccent-bright">
                  {business.completeness_score}% complete
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-warm-hover dark:bg-night-bg">
                <div
                  className="mm-gradient h-full rounded-full transition-all duration-200"
                  style={{ width: `${business.completeness_score}%` }}
                />
              </div>
              {business.missing_fields.length > 0 && (
                <p className="mt-2 text-xs text-ink-muted dark:text-[#9CA3AF]">
                  Missing for 100%: {business.missing_fields.join(', ')}
                </p>
              )}
            </div>
          </section>

          {savedMsg && (
            <div role="status" className="rounded-[12px] border border-tealaccent/30 bg-tealaccent/10 p-3 text-sm text-tealaccent-dark dark:text-tealaccent-bright">
              {savedMsg}
            </div>
          )}
          {error && (
            <div role="alert" className="rounded-[12px] border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
              {error}
            </div>
          )}

          {canEdit && (
            <form onSubmit={handleSave} className={`mm-card space-y-4 ${editing ? '' : 'hidden'}`}>
              <h2 className="text-base font-semibold">Edit Shop Details</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="prof-name" className="block text-sm font-medium">Business name</label>
                  <input id="prof-name" className="mm-input mt-1" value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
                <div>
                  <label htmlFor="prof-type" className="block text-sm font-medium">Business type</label>
                  <input id="prof-type" className="mm-input mt-1" value={businessType} onChange={(e) => setBusinessType(e.target.value)} required />
                </div>
                <div>
                  <label htmlFor="prof-loc" className="block text-sm font-medium">Location</label>
                  <input id="prof-loc" className="mm-input mt-1" value={location} onChange={(e) => setLocation(e.target.value)} required />
                </div>
                <div>
                  <label htmlFor="prof-budget" className="block text-sm font-medium">Monthly budget (₹)</label>
                  <input id="prof-budget" type="number" min={0} className="mm-input mt-1" value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
                </div>
              </div>

              <div>
                <span className="block text-sm font-medium">Brand tone</span>
                <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Brand tone">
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

              <div>
                <label htmlFor="prof-aud" className="block text-sm font-medium">Target audience</label>
                <input id="prof-aud" className="mm-input mt-1" value={audience} onChange={(e) => setAudience(e.target.value)} required />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="prof-ig" className="block text-sm font-medium">Instagram / social handle</label>
                  <input id="prof-ig" className="mm-input mt-1" value={instagram} onChange={(e) => setInstagram(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="prof-tag" className="block text-sm font-medium">Tagline (editable placeholder)</label>
                  <input id="prof-tag" className="mm-input mt-1" value={tagline} onChange={(e) => setTagline(e.target.value)} />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={plainDefault}
                  onChange={(e) => setPlainDefault(e.target.checked)}
                  className="h-4 w-4 accent-tealaccent"
                />
                <span>Turn on Plain-Words Mode by default</span>
              </label>

              <div className="flex flex-wrap gap-2">
                <button type="submit" className="mm-btn-primary">
                  Save profile changes
                </button>
                <button type="button" onClick={() => setEditing(false)} className="mm-btn-secondary">
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      }
      compartmentB={
        <RecommendationsPanel
          surface="profile"
          carouselTitle="Shop & Area Highlights"
          tips={[
            `Monthly budget set to ₹${business.monthly_budget_inr} with brand tone "${business.brand_tone}".`,
            'Keeping your audience and social handles updated improves local content and offer suggestions.',
          ]}
        />
      }
    />
  );
}
