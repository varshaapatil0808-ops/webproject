import { Sparkles } from 'lucide-react';

export function PageLoader({ label = 'Loading workspace...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      data-testid="page-loader"
      className="flex min-h-[42vh] flex-col items-center justify-center gap-4 py-10"
    >
      <div className="relative flex h-16 w-16 items-center justify-center">
        <span
          aria-hidden="true"
          className="mm-loader-ring absolute inset-0 rounded-full border-[3px] border-transparent border-t-teal-500 border-r-emerald-500 border-b-amber-500"
        />
        <span
          aria-hidden="true"
          className="mm-loader-ring-reverse absolute inset-2 rounded-full border-2 border-transparent border-l-rose-500 border-t-indigo-500"
        />
        <span className="mm-gradient flex h-8 w-8 items-center justify-center rounded-full text-white shadow-sm">
          <Sparkles className="h-4 w-4 animate-pulse" aria-hidden="true" />
        </span>
      </div>
      <div className="text-center">
        <p className="text-sm font-semibold text-ink dark:text-[#F9FAFB]">{label}</p>
        <p className="mt-0.5 text-xs text-ink-muted dark:text-[#9CA3AF]">
          Syncing shop data &amp; recommendations
        </p>
      </div>
    </div>
  );
}

export function RouteProgressBar({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div
      aria-hidden="true"
      data-testid="route-loading-bar"
      className="fixed inset-x-0 top-0 z-50 h-[3px] overflow-hidden bg-transparent"
    >
      <div className="mm-route-bar mm-gradient h-full w-full" />
    </div>
  );
}
