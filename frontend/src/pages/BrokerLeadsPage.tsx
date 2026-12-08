import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Briefcase, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { BrokerLead } from '../types/api';
import { PageShell } from '../components/PageShell';
import { RecommendationsPanel } from '../components/RecommendationsPanel';
import { CarouselItem } from '../components/AutoCarousel';

export function BrokerLeadsPage() {
  const { brokerShops, activeShopId, switchActiveShop } = useAuth();
  const [leads, setLeads] = useState<BrokerLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [leadName, setLeadName] = useState('');
  const [contact, setContact] = useState('');
  const [interestNote, setInterestNote] = useState('');
  const [targetBusinessId, setTargetBusinessId] = useState<number | ''>('');
  const [saving, setSaving] = useState(false);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ leads: BrokerLead[] }>('/api/v1/broker/leads');
      setLeads(res.leads || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load leads.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeads();
  }, [loadLeads, activeShopId]);

  useEffect(() => {
    if (activeShopId && targetBusinessId === '') {
      setTargetBusinessId(activeShopId);
    } else if (brokerShops[0] && targetBusinessId === '') {
      setTargetBusinessId(brokerShops[0].id);
    }
  }, [activeShopId, brokerShops, targetBusinessId]);

  const createLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      await apiFetch('/api/v1/broker/leads', {
        method: 'POST',
        body: JSON.stringify({
          business_id: targetBusinessId || undefined,
          lead_name: leadName,
          contact,
          interest_note: interestNote,
          status: 'new',
        }),
      });
      setLeadName('');
      setContact('');
      setInterestNote('');
      setMessage('Lead saved with masked contact.');
      await loadLeads();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create lead.');
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (leadId: number, status: BrokerLead['status']) => {
    try {
      await apiFetch(`/api/v1/broker/leads/${leadId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadLeads();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update lead status.');
    }
  };

  const deleteLead = async (leadId: number) => {
    try {
      await apiFetch(`/api/v1/broker/leads/${leadId}`, { method: 'DELETE' });
      await loadLeads();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete lead.');
    }
  };

  const shopCarouselItems: CarouselItem[] = useMemo(
    () =>
      brokerShops.map((shop) => ({
        id: `shop-${shop.id}`,
        title: shop.name,
        subtitle: `${shop.business_type} · ${shop.location}`,
        description:
          shop.id === activeShopId
            ? 'Currently active shop for drafts and analytics.'
            : 'Click below to switch your active broker workspace to this shop.',
        badge: shop.id === activeShopId ? 'Active Shop' : 'Linked Shop',
        imageUrl: shop.location.toLowerCase().includes('pune')
          ? '/images/kesar-peda.svg'
          : '/images/broker-network.svg',
        onAction: () => {
          void switchActiveShop(shop.id);
        },
        actionLabel: shop.id === activeShopId ? 'Active now' : 'Switch to shop',
      })),
    [brokerShops, activeShopId, switchActiveShop],
  );

  return (
    <PageShell
      header={
        <div className="mm-card flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Briefcase className="h-5 w-5 text-tealaccent" aria-hidden="true" />
              <h1 className="text-2xl font-semibold">Broker Lead Pipeline</h1>
            </div>
            <p className="text-sm text-ink-muted dark:text-[#9CA3AF]">
              Manage customer leads across all seller shops linked to your broker account.
            </p>
          </div>
          <img
            src="/images/broker-network.svg"
            alt="Broker multi-shop network"
            className="h-16 w-24 rounded-xl border border-warm-border object-cover dark:border-night-border"
          />
        </div>
      }
      aState={{ loading, error, onRetry: loadLeads }}
      compartmentA={
        <div className="space-y-5">
          {message && (
            <div className="rounded-lg border border-emerald-400/60 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-200">
              {message}
            </div>
          )}

          <form onSubmit={createLead} className="mm-card space-y-4">
            <h2 className="text-base font-semibold">Add Buyer / Partner Lead</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="lead-shop" className="mb-1 block text-xs font-medium">
                  Seller Shop
                </label>
                <select
                  id="lead-shop"
                  className="mm-input"
                  value={targetBusinessId}
                  onChange={(e) => setTargetBusinessId(Number(e.target.value))}
                  required
                >
                  {brokerShops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.location})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="lead-name" className="mb-1 block text-xs font-medium">
                  Lead Name
                </label>
                <input
                  id="lead-name"
                  className="mm-input"
                  value={leadName}
                  onChange={(e) => setLeadName(e.target.value)}
                  placeholder="Rohan Textiles / Priya"
                  required
                />
              </div>
              <div>
                <label htmlFor="lead-contact" className="mb-1 block text-xs font-medium">
                  Phone or Email (masked after save)
                </label>
                <input
                  id="lead-contact"
                  className="mm-input"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="9820012345"
                  required
                />
              </div>
              <div>
                <label htmlFor="lead-note" className="mb-1 block text-xs font-medium">
                  Interest Note
                </label>
                <input
                  id="lead-note"
                  className="mm-input"
                  value={interestNote}
                  onChange={(e) => setInterestNote(e.target.value)}
                  placeholder="Bulk festive order / wholesale enquiry"
                />
              </div>
            </div>
            <button type="submit" disabled={saving || brokerShops.length === 0} className="mm-btn-primary">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Saving...' : 'Save Lead'}
            </button>
          </form>

          <div className="space-y-3">
            {leads.length === 0 ? (
              <div className="mm-card text-center text-sm text-ink-muted dark:text-[#9CA3AF]">
                No leads recorded yet for your linked shops.
              </div>
            ) : (
              leads.map((lead) => (
                <div key={lead.id} className="mm-card flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{lead.lead_name}</span>
                      <span className="rounded-full bg-tealaccent/10 px-2 py-0.5 text-[11px] font-semibold text-tealaccent dark:text-tealaccent-bright">
                        {lead.business_name || `Shop #${lead.business_id}`}
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted dark:text-[#9CA3AF]">
                      {lead.contact_masked} · {lead.interest_note || 'No note added'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Status for ${lead.lead_name}`}
                      value={lead.status}
                      onChange={(e) => updateStatus(lead.id, e.target.value as BrokerLead['status'])}
                      className="rounded-lg border border-warm-border bg-warm-surface px-2.5 py-1.5 text-xs font-medium dark:border-night-border dark:bg-night-surface"
                    >
                      <option value="new">New</option>
                      <option value="contacted">Contacted</option>
                      <option value="qualified">Qualified</option>
                      <option value="converted">Converted</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => deleteLead(lead.id)}
                      aria-label={`Delete lead ${lead.lead_name}`}
                      className="rounded-lg border border-warm-border p-1.5 text-ink-muted hover:text-rose-600 dark:border-night-border dark:text-[#9CA3AF]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      }
      compartmentB={
        <RecommendationsPanel
          surface="leads"
          carouselTitle="Linked Seller Shops & Leads"
          extraCarouselItems={shopCarouselItems}
          tips={[
            'Switch your active seller shop from the header or carousel to draft and approve Content Studio posts on their behalf.',
            'Phone numbers and emails are masked before storage so customer PII stays protected.',
          ]}
        />
      }
    />
  );
}
