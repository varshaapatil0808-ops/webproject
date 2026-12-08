import React, { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, Compass } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePlainWords } from '../context/PlainWordsContext';
import { apiFetch } from '../lib/api';
import { AreaInsight, RagRecommendation } from '../types/api';
import { AutoCarousel, CarouselItem } from './AutoCarousel';

const ROLE_DEFAULT_SLIDES: Record<string, CarouselItem[]> = {
  SELLER: [
    {
      id: 'role-seller-1',
      title: 'Spotlight Your Best-Selling Combo With Photos',
      subtitle: 'Seller Playbook',
      description: 'Daylight product photos paired with clear prices consistently raise evening walk-in enquiries.',
      badge: 'Seller Tip',
      imageUrl: '/images/chai-bun.svg',
      href: '/content',
      actionLabel: 'Open Studio',
    },
    {
      id: 'role-seller-2',
      title: 'Check Profit Guard Before Weekend Offers',
      subtitle: 'Margin Safety',
      description: 'Preview exact per-item profit on discounts and bundles before printing counter flyers.',
      badge: 'Offer Lab',
      imageUrl: '/images/kesar-peda.svg',
      href: '/offers',
      actionLabel: 'Check Margin',
    },
  ],
  BROKER: [
    {
      id: 'role-broker-1',
      title: 'Manage Multiple Neighbourhood Storefronts',
      subtitle: 'Broker Network',
      description: 'Switch active shop context from the header to review catalogs and approve drafts cleanly.',
      badge: 'Multi-Shop',
      imageUrl: '/images/broker-network.svg',
      href: '/leads',
      actionLabel: 'View Leads',
    },
    {
      id: 'role-broker-2',
      title: 'Turn Festive Bulk Enquiries Into Repeat Orders',
      subtitle: 'Pipeline Tip',
      description: 'Pair Pune mithai boxes and office snack combos into corporate Friday pre-order pitches.',
      badge: 'Lead Win',
      imageUrl: '/images/kesar-peda.svg',
      href: '/content',
      actionLabel: 'Draft Pitch',
    },
  ],
  AREA_EXPERT: [
    {
      id: 'role-expert-1',
      title: 'Publish Verified Neighbourhood Demand Signals',
      subtitle: 'Area Intelligence',
      description: 'Guide local sellers on rush hours, festival boxes, and neighborhood price sweet spots.',
      badge: 'Verified Expert',
      imageUrl: '/images/area-insight.svg',
      href: '/insights',
      actionLabel: 'Add Insight',
    },
    {
      id: 'role-expert-2',
      title: 'Inspect Linked Local Catalogs (Read-Only)',
      subtitle: 'Market Watch',
      description: 'Switch between seeded Pune and Bengaluru storefronts to benchmark pricing.',
      badge: 'Read-Only',
      imageUrl: '/images/bhakarwadi.svg',
      href: '/products',
      actionLabel: 'Browse Catalog',
    },
  ],
  ADMIN: [
    {
      id: 'role-admin-1',
      title: 'Live Plan Quotas & Platform Oversight',
      subtitle: 'Admin Controls',
      description: 'Tune monthly AI limits, content prompt templates, and tagline placeholders without redeploying.',
      badge: 'Admin Hub',
      imageUrl: '/images/admin-hub.svg',
      href: '/admin',
      actionLabel: 'Manage Plans',
    },
    {
      id: 'role-admin-2',
      title: 'Monitor Cross-Role RAG Vector Coverage',
      subtitle: 'RAG Index',
      description: 'Products, shop profiles, active offers, and verified insights stay synced in pgvector.',
      badge: 'Vector Index',
      imageUrl: '/images/broker-network.svg',
      href: '/insights',
      actionLabel: 'View Signals',
    },
  ],
};

function defaultImageForSource(sourceType: string): string {
  switch (sourceType) {
    case 'offer':
      return '/images/kesar-peda.svg';
    case 'insight':
      return '/images/area-insight.svg';
    case 'shop':
      return '/images/broker-network.svg';
    default:
      return '/images/chai-bun.svg';
  }
}

export function useRagRecommendations(surface: string, extraDeps: unknown[] = []) {
  const { user, activeShopId } = useAuth();
  const { plainWords } = usePlainWords();
  const [items, setItems] = useState<RagRecommendation[]>([]);
  const [insights, setInsights] = useState<AreaInsight[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const role = user?.role || 'SELLER';
      const [ragRes, insRes] = await Promise.all([
        apiFetch<{ items: RagRecommendation[] }>(
          `/api/rag/recommendations?surface=${encodeURIComponent(surface)}&role=${encodeURIComponent(role)}&plain=${plainWords ? '1' : '0'}`,
        ).catch(() => ({ items: [] as RagRecommendation[] })),
        apiFetch<{ insights: AreaInsight[] }>('/api/v1/insights').catch(() => ({
          insights: [] as AreaInsight[],
        })),
      ]);
      setItems(ragRes.items || []);
      setInsights(insRes.insights || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load recommendations.');
    } finally {
      setLoading(false);
    }
  }, [surface, user?.role, plainWords, activeShopId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    reload();
  }, [reload, ...extraDeps]); // eslint-disable-line react-hooks/exhaustive-deps

  return { items, insights, loading, error, reload };
}

export function RecommendationsPanel({
  surface,
  carouselTitle,
  extraCarouselItems = [],
  tips = [],
  extraContent,
}: {
  surface: string;
  carouselTitle: string;
  extraCarouselItems?: CarouselItem[];
  tips?: string[];
  extraContent?: React.ReactNode;
}) {
  const { user, business } = useAuth();
  const { items, insights } = useRagRecommendations(surface);
  const roleKey = user?.role || 'SELLER';

  const ragCarouselItems: CarouselItem[] = items.map((r) => ({
    id: `rag-${r.id}`,
    title: r.title,
    subtitle: r.area ? `${r.category} · ${r.area}` : r.category,
    description: r.blurb || r.subtitle,
    badge: r.badge || r.source_type.toUpperCase(),
    imageUrl: r.image_url || defaultImageForSource(r.source_type),
    href: r.target_path,
    actionLabel: 'Explore',
  }));

  const normalizedExtra = extraCarouselItems.map((item) => ({
    ...item,
    imageUrl: item.imageUrl || ROLE_DEFAULT_SLIDES[roleKey]?.[0]?.imageUrl || '/images/chai-bun.svg',
  }));

  const combined = [...normalizedExtra, ...ragCarouselItems];
  const mergedItems =
    combined.length >= 2 ? combined : [...combined, ...(ROLE_DEFAULT_SLIDES[roleKey] || ROLE_DEFAULT_SLIDES.SELLER)];

  return (
    <div className="space-y-4">
      <AutoCarousel
        title={carouselTitle}
        items={mergedItems}
        emptyLabel="Add items or publish local insights to populate tailored recommendations."
      />

      {extraContent}

      <div className="mm-card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-tealaccent" aria-hidden="true" />
            <h3 className="text-sm font-semibold">
              {user?.role === 'BROKER'
                ? 'Broker Shop Context'
                : user?.role === 'AREA_EXPERT'
                  ? 'Local Market Watch'
                  : user?.role === 'ADMIN'
                    ? 'Platform Oversight'
                    : 'Relevant Local & RAG Picks'}
            </h3>
          </div>
          {business && (
            <span className="rounded-full border border-warm-border px-2 py-0.5 text-[11px] font-medium text-ink-muted dark:border-night-border dark:text-[#9CA3AF]">
              {business.location || business.business_type}
            </span>
          )}
        </div>

        {tips.length > 0 && (
          <ul className="space-y-1.5 text-xs text-ink-muted dark:text-[#9CA3AF]">
            {tips.map((t) => (
              <li key={t} className="rounded-lg bg-warm-surface px-3 py-2 dark:bg-night-surface">
                {t}
              </li>
            ))}
          </ul>
        )}

        {insights.length > 0 && (
          <div className="space-y-2 border-t border-warm-border pt-3 dark:border-night-border">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted dark:text-[#9CA3AF]">
              Verified Area Insights
            </p>
            {insights.slice(0, 2).map((ins) => (
              <div
                key={ins.id}
                className="flex items-start gap-2.5 rounded-lg border border-warm-border bg-warm-surface p-2.5 text-xs dark:border-night-border dark:bg-night-surface"
              >
                <img
                  src="/images/area-insight.svg"
                  alt={ins.area_name}
                  loading="lazy"
                  className="h-10 w-10 shrink-0 rounded-md object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink dark:text-[#F9FAFB]">{ins.title}</span>
                    {ins.author_verified && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                        Verified Expert
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-ink-muted dark:text-[#9CA3AF]">{ins.summary}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
