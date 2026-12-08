import React from 'react';
import { AlertCircle, Inbox } from 'lucide-react';
import { PageLoader } from './PageLoader';

export interface CompartmentState {
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyTitle?: string;
  emptyBody?: string;
  onRetry?: () => void;
}

function CompartmentFrame({
  title,
  subtitle,
  state,
  children,
  testId,
}: {
  title?: string;
  subtitle?: string;
  state?: CompartmentState;
  children: React.ReactNode;
  testId: string;
}) {
  return (
    <section
      data-testid={testId}
      aria-label={title || testId}
      className="min-w-0 space-y-4"
    >
      {(title || subtitle) && (
        <div className="space-y-0.5">
          {title && <h2 className="text-base font-semibold text-ink dark:text-[#F9FAFB]">{title}</h2>}
          {subtitle && <p className="text-xs text-ink-muted dark:text-[#9CA3AF]">{subtitle}</p>}
        </div>
      )}

      {state?.loading ? (
        <div className="mm-card space-y-3" role="status" aria-busy="true">
          <PageLoader label="Loading panel..." />
        </div>
      ) : state?.error ? (
        <div
          role="alert"
          className="mm-card border-rose-300 bg-rose-50/70 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-2 text-sm">
              <p className="font-medium">{state.error}</p>
              {state.onRetry && (
                <button type="button" onClick={state.onRetry} className="mm-btn-secondary text-xs">
                  Try again
                </button>
              )}
            </div>
          </div>
        </div>
      ) : state?.empty ? (
        <div className="mm-card flex flex-col items-center justify-center py-8 text-center">
          <Inbox className="mb-2 h-6 w-6 text-ink-muted dark:text-[#9CA3AF]" aria-hidden="true" />
          <p className="text-sm font-semibold">{state.emptyTitle || 'Nothing here yet'}</p>
          {state.emptyBody && (
            <p className="mt-1 max-w-sm text-xs text-ink-muted dark:text-[#9CA3AF]">{state.emptyBody}</p>
          )}
        </div>
      ) : (
        children
      )}
    </section>
  );
}

export function PageShell({
  header,
  compartmentA,
  compartmentB,
  aTitle,
  aSubtitle,
  bTitle,
  bSubtitle,
  aState,
  bState,
}: {
  header?: React.ReactNode;
  compartmentA: React.ReactNode;
  compartmentB: React.ReactNode;
  aTitle?: string;
  aSubtitle?: string;
  bTitle?: string;
  bSubtitle?: string;
  aState?: CompartmentState;
  bState?: CompartmentState;
}) {
  return (
    <div className="mm-page-enter mx-auto w-full max-w-[630px] space-y-5 xl:max-w-none">
      {header && <div>{header}</div>}
      <div className="space-y-6 xl:grid xl:grid-cols-[minmax(0,630px)_minmax(0,1fr)] xl:items-start xl:gap-6 xl:space-y-0">
        <CompartmentFrame
          testId="compartment-a"
          title={aTitle}
          subtitle={aSubtitle}
          state={aState}
        >
          {compartmentA}
        </CompartmentFrame>

        <CompartmentFrame
          testId="compartment-b"
          title={bTitle}
          subtitle={bSubtitle}
          state={bState}
        >
          {compartmentB}
        </CompartmentFrame>
      </div>
    </div>
  );
}
