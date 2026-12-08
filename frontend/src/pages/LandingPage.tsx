import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Plan } from '../types/api';

const LIGHTING_PALETTE = ['#14B8A6', '#10B981', '#F59E0B', '#F43F5E', '#6366F1'] as const;

const THREE_LIGHT_CARDS = [
  {
    roleLabel: 'For Shop Sellers',
    title: 'Human-Approved Content & Profit Guard',
    desc: 'Preview Instagram-style captions paired with real product photos and automatic margin protection before any discount goes live.',
    image: '/images/chai-bun.svg',
  },
  {
    roleLabel: 'For Multi-Shop Brokers',
    title: 'Unified Shop Switcher & Lead Pipeline',
    desc: 'Switch between linked neighbourhood shops from one header, draft studio campaigns on their behalf, and track masked leads.',
    image: '/images/broker-network.svg',
  },
  {
    roleLabel: 'For Area Experts & Insights',
    title: 'Verified Local Demand & Festival Pulses',
    desc: 'Share street-level festival timing and pricing benchmarks backed by RAG matching so nearby shops act on timely local signals.',
    image: '/images/area-insight.svg',
  },
];

const FOUR_STEPS = [
  {
    step: '1',
    title: 'Five-Minute Shop Setup',
    desc: 'Answer 5 plain questions about what you sell, who buys, and your budget.',
  },
  {
    step: '2',
    title: 'Approve Drafts & Plan Weeks',
    desc: 'Generate posts in your tone and lay out a weekly calendar. Nothing posts automatically.',
  },
  {
    step: '3',
    title: 'Group Customers & Guard Margins',
    desc: 'See everyday groups and check what every discount leaves per item before running an offer.',
  },
  {
    step: '4',
    title: 'Read Honest Numbers & Improve',
    desc: 'Log weekly results and get suggestions linked directly to your own numbers.',
  },
];

export function LandingPage() {
  const { user, business, refreshSession } = useAuth();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [tagline, setTagline] = useState('Your marketing, made simple.');
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState('');
  const isDemoMode = import.meta.env.VITE_DEMO_MODE === 'true';
  const navigate = useNavigate();

  useEffect(() => {
    apiFetch<{ plans: Plan[] }>('/api/v1/plans')
      .then((d) => setPlans(d.plans))
      .catch(() => undefined);
    apiFetch<{ tagline: string }>('/api/v1/settings/brand')
      .then((b) => {
        if (b.tagline) setTagline(b.tagline);
      })
      .catch(() => undefined);
  }, []);

  const handleTryDemo = async () => {
    setDemoLoading(true);
    setDemoError('');
    try {
      await apiFetch('/api/v1/auth/demo-login', { method: 'POST' });
      await refreshSession();
      navigate('/content');
    } catch (err) {
      setDemoError((err as Error).message);
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="space-y-10">
      <section className="mm-card bg-warm-surface p-6 sm:p-10 dark:bg-night-card">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-tealaccent/30 bg-tealaccent/10 px-3 py-1 text-xs font-semibold text-tealaccent dark:text-tealaccent-bright">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          {tagline}
        </p>
        <h1 className="mt-4 max-w-3xl text-2xl font-semibold tracking-tight sm:text-4xl">
          Clear, honest marketing help for busy shop owners — without hiring an agency.
        </h1>
        <p className="mt-3 max-w-2xl text-[15px] text-ink-muted dark:text-[#9CA3AF]">
          Create your shop profile in five minutes, draft human-approved posts, plan weekly campaigns, check offer profits, and learn from real numbers in plain words.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to={user ? (business ? '/content' : '/setup') : '/register'} className="mm-btn-primary">
            {user ? 'Open my shop' : 'Start 5-minute setup'}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          {isDemoMode && (
            <button
              type="button"
              onClick={handleTryDemo}
              disabled={demoLoading}
              className="mm-btn-secondary"
            >
              {demoLoading ? 'Opening demo...' : 'Explore Sample Data Shop'}
            </button>
          )}
          <Link to="/business-case" className="mm-btn-secondary">
            Read Business Case
          </Link>
        </div>
        {demoError && (
          <div role="alert" className="mt-4 rounded-[12px] border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
            {demoError}
          </div>
        )}
      </section>

      {/* Five-Color Ambient Lighting Inside 3 Cards (no color/light labels) */}
      <section aria-labelledby="three-pillars-heading" className="space-y-4">
        <h2 id="three-pillars-heading" className="text-lg font-semibold">
          Built for Every Local Role
        </h2>

        <div className="grid gap-4 md:grid-cols-3" data-testid="three-five-color-cards">
          {THREE_LIGHT_CARDS.map((card, cardIdx) => {
            const c1 = LIGHTING_PALETTE[(cardIdx + 0) % 5];
            const c2 = LIGHTING_PALETTE[(cardIdx + 1) % 5];
            const c3 = LIGHTING_PALETTE[(cardIdx + 2) % 5];
            const c4 = LIGHTING_PALETTE[(cardIdx + 3) % 5];
            const c5 = LIGHTING_PALETTE[(cardIdx + 4) % 5];

            return (
              <article
                key={card.roleLabel}
                data-testid={`lighting-card-${cardIdx + 1}`}
                className="relative overflow-hidden rounded-[14px] border border-warm-border bg-white p-5 transition duration-200 dark:border-night-border dark:bg-night-card"
              >
                <div
                  aria-hidden="true"
                  className="mm-five-light-aura pointer-events-none absolute -inset-4 opacity-25 blur-2xl dark:opacity-30"
                  style={{
                    background: `radial-gradient(circle at 15% 15%, ${c1} 0%, transparent 45%),
                      radial-gradient(circle at 85% 20%, ${c2} 0%, transparent 45%),
                      radial-gradient(circle at 50% 50%, ${c3} 0%, transparent 48%),
                      radial-gradient(circle at 20% 85%, ${c4} 0%, transparent 45%),
                      radial-gradient(circle at 85% 85%, ${c5} 0%, transparent 45%)`,
                  }}
                />
                <div aria-hidden="true" className="relative z-10 mb-3 grid grid-cols-5 gap-1">
                  {LIGHTING_PALETTE.map((hex) => (
                    <span
                      key={hex}
                      className="h-1.5 rounded-full"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>

                <div className="relative z-10 space-y-3">
                  <img
                    src={card.image}
                    alt={card.title}
                    loading="lazy"
                    className="h-28 w-full rounded-[10px] border border-warm-border/70 bg-white/80 object-cover dark:border-night-border dark:bg-night-bg/60"
                  />
                  <span className="inline-block rounded-full bg-tealaccent/15 px-2.5 py-0.5 text-[11px] font-semibold text-tealaccent dark:text-tealaccent-bright">
                    {card.roleLabel}
                  </span>
                  <h3 className="text-[15px] font-semibold text-ink dark:text-[#F9FAFB]">{card.title}</h3>
                  <p className="text-[13px] text-ink-muted dark:text-[#9CA3AF]">{card.desc}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="how-it-works">
        <h2 id="how-it-works" className="text-lg font-semibold">
          How it works in four steps
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FOUR_STEPS.map((item) => (
            <div key={item.step} className="mm-card">
              <span className="mm-gradient inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold text-white">
                {item.step}
              </span>
              <h3 className="mt-3 text-[15px] font-semibold">{item.title}</h3>
              <p className="mt-1 text-[13px] text-ink-muted dark:text-[#9CA3AF]">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="plans-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="plans-heading" className="text-lg font-semibold">
            Plans
          </h2>
          <p className="text-xs text-ink-muted dark:text-[#9CA3AF]">
            Placeholder names, prices, and limits — editable in Admin without code changes.
          </p>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {plans.map((p) => (
            <div key={p.id} className="mm-card flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold">{p.name}</h3>
                  {p.is_placeholder && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                      Placeholder
                    </span>
                  )}
                </div>
                <p className="mt-2 text-2xl font-semibold">
                  ₹{p.price_inr.toLocaleString('en-IN')}
                  <span className="ml-1 text-xs font-normal text-ink-muted dark:text-[#9CA3AF]">
                    {p.billing_label}
                  </span>
                </p>
                <p className="mt-2 text-[13px] text-ink-muted dark:text-[#9CA3AF]">{p.summary}</p>
                <ul className="mt-4 space-y-2 text-[13px]">
                  {p.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-tealaccent" aria-hidden="true" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Link to="/register" className="mm-btn-secondary mt-5 w-full">
                Start with {p.name}
              </Link>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
