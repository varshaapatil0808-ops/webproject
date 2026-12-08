import { useTheme } from '../lib/theme';

export function BrandLogo() {
  const { dark } = useTheme();
  return (
    <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
      <img
        src={dark ? '/brand/logo-icon-dark.svg' : '/brand/logo-icon-light.svg'}
        alt="MarketMate AI logo"
        className="h-7 w-7 shrink-0"
      />
      <span className="text-[17px] font-semibold tracking-tight text-ink dark:text-[#F9FAFB]">
        MarketMate
        <span className="ml-1 hidden font-normal text-ink-muted sm:inline dark:text-[#9CA3AF]">
          AI
        </span>
      </span>
    </span>
  );
}
