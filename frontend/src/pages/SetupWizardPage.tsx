import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Store } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Business } from '../types/api';

const TONES = ['Warm & friendly', 'Crisp & modern', 'Playful', 'Calm & trustworthy'];

export function SetupWizardPage() {
  const { setBusiness } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState('Café & Bakery');
  const [location, setLocation] = useState('');
  const [targetAudience, setTargetAudience] = useState('');
  const [monthlyBudget, setMonthlyBudget] = useState(1000);
  const [brandTone, setBrandTone] = useState('Warm & friendly');
  const [instagram, setInstagram] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await apiFetch<{ business: Business }>('/api/v1/business', {
        method: 'POST',
        body: JSON.stringify({
          name,
          business_type: businessType,
          location,
          target_audience: targetAudience,
          monthly_budget_inr: Number(monthlyBudget),
          brand_tone: brandTone,
          social_handles: instagram ? { instagram } : {},
          plain_words_enabled: true,
        }),
      });
      setBusiness(res.business);
      navigate('/products');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Profile Preview Card */}
      <aside className="mm-card space-y-3" aria-label="Live profile preview">
        <div className="flex items-center gap-3">
          <div className="mm-gradient shrink-0 rounded-full p-[2.5px]">
            <div className="rounded-full bg-white p-[2px] dark:bg-night-card">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-warm-surface text-tealaccent dark:bg-night-bg">
                <Store className="h-5 w-5" aria-hidden="true" />
              </div>
            </div>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-tealaccent">Live Profile Preview</p>
            <h2 className="truncate text-lg font-semibold">{name || 'Your Shop Name'}</h2>
            <p className="truncate text-xs text-ink-muted dark:text-[#9CA3AF]">
              {businessType || 'Business type'} · {location || 'Your neighbourhood'} · {brandTone}
            </p>
          </div>
        </div>
        <p className="text-[13px] text-ink-muted dark:text-[#9CA3AF]">
          {targetAudience || 'Describe who buys from you'} · Budget: ₹{Number(monthlyBudget || 0).toLocaleString('en-IN')}/mo
          {instagram ? ` · ${instagram}` : ''}
        </p>
      </aside>

      <div className="mm-card">
        <h1 className="text-xl font-semibold">Five-Minute Shop Setup</h1>
        <p className="mt-1 text-[14px] text-ink-muted dark:text-[#9CA3AF]">
          Answer five quick questions in plain words. MarketMate uses this profile for every draft, campaign, and offer.
        </p>

        {error && (
          <div role="alert" className="mt-4 rounded-[12px] border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="setup-name" className="block text-[13px] font-semibold">
              1. What is your shop or business called?
            </label>
            <input
              id="setup-name"
              className="mm-input mt-1.5"
              placeholder="e.g., Green Leaf Bakery"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="setup-type" className="block text-[13px] font-semibold">
                2. What do you sell?
              </label>
              <input
                id="setup-type"
                className="mm-input mt-1.5"
                placeholder="Café, Salon, Tailoring, Home Tiffin..."
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="setup-location" className="block text-[13px] font-semibold">
                3. Where are you located?
              </label>
              <input
                id="setup-location"
                className="mm-input mt-1.5"
                placeholder="e.g., Kothrud, Pune"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="setup-audience" className="block text-[13px] font-semibold">
              4. Who usually buys from you?
            </label>
            <input
              id="setup-audience"
              className="mm-input mt-1.5"
              placeholder="e.g., Neighbourhood families, office commuters, college students"
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="setup-budget" className="block text-[13px] font-semibold">
                5. Monthly marketing budget (₹)
              </label>
              <input
                id="setup-budget"
                type="number"
                min={0}
                className="mm-input mt-1.5"
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(Number(e.target.value))}
              />
            </div>
            <div>
              <label htmlFor="setup-ig" className="block text-[13px] font-semibold">
                Instagram or WhatsApp handle (optional)
              </label>
              <input
                id="setup-ig"
                className="mm-input mt-1.5"
                placeholder="@yourshop"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
              />
            </div>
          </div>

          <div>
            <span className="block text-[13px] font-semibold">How should posts sound?</span>
            <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label="Brand tone">
              {TONES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setBrandTone(t)}
                  aria-pressed={brandTone === t}
                  className={`mm-chip ${brandTone === t ? 'mm-chip-active' : ''}`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <button type="submit" disabled={saving} className="mm-btn-primary w-full">
            {saving ? 'Saving shop profile...' : 'Save profile & add products'}
          </button>
        </form>
      </div>
    </div>
  );
}
