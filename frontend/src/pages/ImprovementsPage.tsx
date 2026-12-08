import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, RefreshCw, XCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { PageShell } from '../components/PageShell';
import { RecommendationsPanel } from '../components/RecommendationsPanel';
import { CarouselItem } from '../components/AutoCarousel';
import { ImprovementSuggestion } from '../types/api';

export function ImprovementsPage() {
  const { activeShopId } = useAuth();
  const [suggestions, setSuggestions] = useState<ImprovementSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [err, setErr] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await apiFetch<{ suggestions: ImprovementSuggestion[] }>('/api/v1/improvements');
      setSuggestions(res.suggestions);
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll, activeShopId]);

  const handleEvaluate = async () => {
    setErr('');
    try {
      const res = await apiFetch<{ suggestions: ImprovementSuggestion[] }>('/api/v1/improvements/evaluate', {
        method: 'POST',
      });
      setSuggestions(res.suggestions);
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const updateStatus = async (id: number, status: 'done' | 'dismissed') => {
    setErr('');
    try {
      await apiFetch(`/api/v1/improvements/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadAll();
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const improvementCarouselItems: CarouselItem[] = useMemo(
    () =>
      suggestions.map((s) => ({
        id: `imp-${s.id}`,
        title: s.headline,
        subtitle: `Rule: ${s.rule_key}`,
        description: s.plain_explanation,
        badge: s.status,
        imageUrl: '/images/area-insight.svg',
      })),
    [suggestions],
  );

  return (
    <PageShell
      header={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">Evidence-Linked Improvements</h1>
            <p className="mt-0.5 text-[14px] text-ink-muted dark:text-[#9CA3AF]">
              Every suggestion explains which real numbers it used and tracks follow-up results without claiming guaranteed causality.
            </p>
          </div>
          <button type="button" onClick={handleEvaluate} className="mm-btn-secondary px-4 py-1.5 text-[13px]">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh checks
          </button>
        </div>
      }
      aState={{ loading, error: err || null, onRetry: loadAll }}
      compartmentA={
        <div className="space-y-4">
          {suggestions.map((s) => (
            <article key={s.id} className="mm-card space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="text-base font-semibold">{s.headline}</h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    s.status === 'done'
                      ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200'
                      : s.status === 'dismissed'
                        ? 'bg-warm-hover text-ink-muted dark:bg-night-hover dark:text-[#9CA3AF]'
                        : 'bg-tealaccent/15 text-tealaccent dark:text-tealaccent-bright'
                  }`}
                >
                  {s.status}
                </span>
              </div>

              <p className="text-[14px]">{s.plain_explanation}</p>

              <div>
                <button
                  type="button"
                  onClick={() => setExpandedId(expandedId === s.id ? null : s.id)}
                  className="text-xs font-semibold text-tealaccent hover:underline dark:text-tealaccent-bright"
                >
                  {expandedId === s.id ? 'Hide evidence numbers' : 'Why this suggestion?'}
                </button>
                {expandedId === s.id && (
                  <pre className="mt-2 overflow-x-auto rounded-[10px] border border-warm-border bg-warm-surface p-3 text-xs dark:border-night-border dark:bg-night-bg">
                    {JSON.stringify(s.evidence, null, 2)}
                  </pre>
                )}
              </div>

              {s.followup_comparison && Object.keys(s.followup_comparison).length > 0 && (
                <div className="rounded-[10px] border border-warm-border bg-warm-surface p-3 text-xs dark:border-night-border dark:bg-night-bg">
                  <p className="font-semibold">Observed follow-up comparison:</p>
                  <p className="mt-1">
                    Before: {String(s.followup_comparison.baseline_label)} ({String(s.followup_comparison.baseline_enquiries)} enquiries)
                    {' -> '}Latest: {String(s.followup_comparison.latest_label)} ({String(s.followup_comparison.latest_enquiries)} enquiries)
                  </p>
                  <p className="mt-1 text-ink-muted dark:text-[#9CA3AF]">{String(s.followup_comparison.note)}</p>
                </div>
              )}

              {s.status === 'open' && s.rule_key !== 'insufficient_data' && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button type="button" onClick={() => updateStatus(s.id, 'done')} className="mm-btn-primary px-4 py-1.5 text-xs">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Mark applied / done
                  </button>
                  <button type="button" onClick={() => updateStatus(s.id, 'dismissed')} className="mm-btn-secondary px-4 py-1.5 text-xs">
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Dismiss
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      }
      compartmentB={
        <RecommendationsPanel
          surface="improvements"
          carouselTitle="Actionable Wins & Evidence Highlights"
          extraCarouselItems={improvementCarouselItems}
          tips={[
            'Follow-up metrics compare before vs after periods honestly without over-claiming cause and effect.',
            'Click Refresh checks after logging new weekly Analytics rows.',
          ]}
        />
      }
    />
  );
}
