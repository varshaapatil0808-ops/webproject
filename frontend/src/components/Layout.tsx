import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  Briefcase,
  Calendar,
  Lightbulb,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Package,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  Sun,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePlainWords } from '../context/PlainWordsContext';
import { useTheme } from '../lib/theme';
import { BrandLogo } from './BrandLogo';
import { RouteProgressBar } from './PageLoader';

interface NavItem {
  to: string;
  label: string;
  shortLabel?: string;
  icon: typeof Sparkles;
}

const ALL_ITEMS: Record<string, NavItem> = {
  content: { to: '/content', label: 'Content Studio', shortLabel: 'Studio', icon: Sparkles },
  campaigns: { to: '/campaigns', label: 'Campaigns', icon: Calendar },
  customers: { to: '/customers', label: 'Customers', icon: Users },
  analytics: { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  leads: { to: '/leads', label: 'Broker Leads', shortLabel: 'Leads', icon: Briefcase },
  insights: { to: '/insights', label: 'Area Insights', shortLabel: 'Insights', icon: MapPin },
  profile: { to: '/profile', label: 'Shop Profile', shortLabel: 'Shops', icon: Store },
  products: { to: '/products', label: 'Products', icon: Package },
  offers: { to: '/offers', label: 'Offer Lab', icon: Tag },
  improvements: { to: '/improvements', label: 'Improvements', icon: Lightbulb },
  businessCase: { to: '/business-case', label: 'Business Case', icon: BookOpen },
  account: { to: '/account', label: 'Account', icon: Settings },
  admin: { to: '/admin', label: 'Admin', icon: ShieldCheck },
};

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, business, brokerShops, activeShopId, switchActiveShop, logout } = useAuth();
  const { plainWords, togglePlainWords } = usePlainWords();
  const { dark, toggleTheme } = useTheme();
  const [moreOpen, setMoreOpen] = useState(false);
  const [switchingShop, setSwitchingShop] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setRouteLoading(true);
    const t = window.setTimeout(() => setRouteLoading(false), 420);
    return () => window.clearTimeout(t);
  }, [location.pathname]);

  const role = user?.role || 'SELLER';
  const hasWorkspaceNav = Boolean(user && (business || role === 'AREA_EXPERT' || role === 'BROKER' || role === 'ADMIN'));
  const showShopSwitcher = Boolean(
    user && brokerShops.length > 0 && (role === 'BROKER' || role === 'AREA_EXPERT' || role === 'ADMIN'),
  );

  const desktopNavItems = useMemo(() => {
    if (role === 'BROKER') {
      return [
        ALL_ITEMS.content,
        ALL_ITEMS.leads,
        ALL_ITEMS.campaigns,
        ALL_ITEMS.customers,
        ALL_ITEMS.analytics,
        ALL_ITEMS.profile,
        ALL_ITEMS.products,
        ALL_ITEMS.offers,
        ALL_ITEMS.insights,
        ALL_ITEMS.account,
      ];
    }
    if (role === 'AREA_EXPERT') {
      return [
        ALL_ITEMS.insights,
        ALL_ITEMS.profile,
        ALL_ITEMS.products,
        ALL_ITEMS.campaigns,
        ALL_ITEMS.analytics,
        ALL_ITEMS.account,
      ];
    }
    if (role === 'ADMIN') {
      return [
        ALL_ITEMS.content,
        ALL_ITEMS.campaigns,
        ALL_ITEMS.customers,
        ALL_ITEMS.analytics,
        ALL_ITEMS.leads,
        ALL_ITEMS.insights,
        ALL_ITEMS.profile,
        ALL_ITEMS.products,
        ALL_ITEMS.offers,
        ALL_ITEMS.improvements,
        ALL_ITEMS.businessCase,
        ALL_ITEMS.account,
        ALL_ITEMS.admin,
      ];
    }
    return [
      ALL_ITEMS.content,
      ALL_ITEMS.campaigns,
      ALL_ITEMS.customers,
      ALL_ITEMS.analytics,
      ALL_ITEMS.profile,
      ALL_ITEMS.products,
      ALL_ITEMS.offers,
      ALL_ITEMS.improvements,
      ALL_ITEMS.insights,
      ALL_ITEMS.businessCase,
      ALL_ITEMS.account,
    ];
  }, [role]);

  const mobileTabs = useMemo(() => {
    if (role === 'BROKER') {
      return [ALL_ITEMS.content, ALL_ITEMS.leads, ALL_ITEMS.campaigns, ALL_ITEMS.analytics];
    }
    if (role === 'AREA_EXPERT') {
      return [ALL_ITEMS.insights, ALL_ITEMS.profile, ALL_ITEMS.products, ALL_ITEMS.analytics];
    }
    return [ALL_ITEMS.content, ALL_ITEMS.campaigns, ALL_ITEMS.customers, ALL_ITEMS.analytics];
  }, [role]);

  const moreItems = useMemo(
    () => desktopNavItems.filter((item) => !mobileTabs.some((t) => t.to === item.to)),
    [desktopNavItems, mobileTabs],
  );

  const isMoreActive = moreItems.some((i) => location.pathname === i.to);
  const isLanding = location.pathname === '/';
  const homeDestination = user
    ? role === 'AREA_EXPERT'
      ? '/insights'
      : role === 'BROKER'
        ? '/leads'
        : business
          ? '/content'
          : '/setup'
    : '/';

  const handleLogout = async () => {
    setMoreOpen(false);
    await logout();
    navigate('/');
  };

  const handleShopChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextId = Number(e.target.value);
    if (!nextId) return;
    setSwitchingShop(true);
    try {
      await switchActiveShop(nextId);
    } finally {
      setSwitchingShop(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-white text-ink dark:bg-night-bg dark:text-[#F9FAFB]">
      <RouteProgressBar active={routeLoading} />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-tealaccent focus:px-3 focus:py-2 focus:text-white"
      >
        Skip to main content
      </a>

      {/* Slim Instagram-style Desktop Left Sidebar */}
      {hasWorkspaceNav && (
        <aside
          aria-label="Desktop workspace navigation"
          className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-[228px] lg:flex-col lg:border-r lg:border-warm-border lg:bg-white lg:px-3 lg:py-5 dark:lg:border-night-border dark:lg:bg-night-bg"
        >
          <div className="px-3 pb-4">
            <Link to={homeDestination} className="inline-flex items-center">
              <BrandLogo />
            </Link>
            <div className="mt-2 flex items-center gap-1.5">
              <span className="rounded-full bg-tealaccent/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-tealaccent dark:text-tealaccent-bright">
                {role.replace('_', ' ')}
              </span>
            </div>
          </div>

          {showShopSwitcher && (
            <div className="mb-3 px-2">
              <label
                htmlFor="sidebar-shop-switcher"
                className="mb-1 block text-[11px] font-semibold text-ink-muted dark:text-[#9CA3AF]"
              >
                {role === 'AREA_EXPERT' ? 'Browse Shop (Read-only)' : 'Active Shop'}
              </label>
              <select
                id="sidebar-shop-switcher"
                aria-label="Active shop switcher"
                value={activeShopId || ''}
                onChange={handleShopChange}
                disabled={switchingShop}
                className="w-full rounded-[8px] border border-warm-border bg-warm-surface px-2.5 py-1.5 text-xs font-medium text-ink focus:border-tealaccent focus:outline-none dark:border-night-border dark:bg-night-surface dark:text-[#F9FAFB]"
              >
                {brokerShops.map((shop) => (
                  <option key={shop.id} value={shop.id}>
                    {shop.name} ({shop.location})
                  </option>
                ))}
              </select>
            </div>
          )}

          <nav className="mm-scroll flex-1 space-y-1 overflow-y-auto">
            {desktopNavItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `group relative flex items-center gap-3.5 rounded-[12px] px-3 py-2.5 text-[14px] transition duration-150 active:scale-[0.98] ${
                    isActive
                      ? 'font-semibold text-ink dark:text-[#F9FAFB]'
                      : 'font-normal text-ink-muted hover:bg-warm-hover hover:text-ink dark:text-[#9CA3AF] dark:hover:bg-night-hover dark:hover:text-[#F9FAFB]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="mm-gradient absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full"
                      />
                    )}
                    <Icon
                      className="h-6 w-6 shrink-0 transition-transform duration-150 group-hover:scale-105"
                      strokeWidth={isActive ? 2.4 : 1.75}
                      fill={isActive ? 'currentColor' : 'none'}
                      fillOpacity={isActive ? 0.16 : 0}
                      aria-hidden="true"
                    />
                    <span className="truncate">{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="mt-4 space-y-2 border-t border-warm-border pt-4 dark:border-night-border">
            <button
              type="button"
              onClick={togglePlainWords}
              aria-pressed={plainWords}
              aria-label={`Plain Words Mode: ${plainWords ? 'ON' : 'OFF'}`}
              className={`flex w-full items-center justify-between rounded-[12px] px-3 py-2 text-[13px] font-medium transition duration-150 ${
                plainWords
                  ? 'bg-tealaccent/10 text-tealaccent dark:text-tealaccent-bright'
                  : 'text-ink-muted hover:bg-warm-hover dark:text-[#9CA3AF] dark:hover:bg-night-hover'
              }`}
            >
              <span>Plain Words</span>
              <span className="font-semibold">{plainWords ? 'ON' : 'OFF'}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="flex flex-1 items-center justify-center gap-2 rounded-[12px] border border-warm-border px-3 py-2 text-[13px] font-medium text-ink transition duration-150 hover:bg-warm-hover dark:border-night-border dark:text-[#F9FAFB] dark:hover:bg-night-hover"
              >
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                <span>{dark ? 'Light' : 'Dark'}</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                className="flex items-center justify-center rounded-[12px] border border-warm-border px-3 py-2 text-[13px] font-medium text-ink transition duration-150 hover:bg-warm-hover dark:border-night-border dark:text-[#F9FAFB] dark:hover:bg-night-hover"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Sticky Top Header (always visible on mobile; visible on desktop when outside workspace sidebar) */}
      <header
        className={`sticky top-0 z-30 border-b border-warm-border bg-white/95 backdrop-blur dark:border-night-border dark:bg-night-bg/95 ${
          hasWorkspaceNav ? 'lg:hidden' : ''
        }`}
      >
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
          <Link to={homeDestination} className="flex shrink-0 items-center">
            <BrandLogo />
          </Link>

          {showShopSwitcher && (
            <select
              aria-label="Active shop switcher"
              value={activeShopId || ''}
              onChange={handleShopChange}
              disabled={switchingShop}
              className="max-w-[140px] truncate rounded-full border border-warm-border bg-warm-surface px-2.5 py-1 text-xs font-medium dark:border-night-border dark:bg-night-surface"
            >
              {brokerShops.map((shop) => (
                <option key={shop.id} value={shop.id}>
                  {shop.name}
                </option>
              ))}
            </select>
          )}

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={togglePlainWords}
              aria-pressed={plainWords}
              aria-label={`Plain Words Mode: ${plainWords ? 'ON' : 'OFF'}`}
              className={`whitespace-nowrap rounded-full border px-2.5 py-1.5 text-xs font-semibold transition duration-150 sm:px-3 ${
                plainWords
                  ? 'border-tealaccent bg-tealaccent/10 text-tealaccent dark:text-tealaccent-bright'
                  : 'border-warm-border text-ink-muted dark:border-night-border dark:text-[#9CA3AF]'
              }`}
            >
              <span className="sm:hidden">Plain: {plainWords ? 'ON' : 'OFF'}</span>
              <span className="hidden sm:inline">Plain Words: {plainWords ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="shrink-0 rounded-full border border-warm-border p-2 text-ink transition duration-150 hover:bg-warm-hover dark:border-night-border dark:text-[#F9FAFB] dark:hover:bg-night-hover"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {!user ? (
              <Link to="/login" className="mm-btn-primary whitespace-nowrap px-3.5 py-1.5 text-xs sm:text-sm">
                Sign in
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                className="mm-btn-secondary shrink-0 whitespace-nowrap px-2.5 py-1.5 text-xs sm:px-3.5"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Wrapper shifted right on desktop when slim sidebar is shown */}
      <div className={`flex flex-1 flex-col ${hasWorkspaceNav ? 'lg:pl-[228px]' : ''}`}>
        {business?.name.includes('Sample data') && (
          <div className="border-b border-warm-border bg-warm-surface px-4 py-2 text-center text-xs font-medium text-ink-muted dark:border-night-border dark:bg-night-surface dark:text-[#9CA3AF]">
            Viewing demo shop marked <strong className="text-ink dark:text-[#F9FAFB]">Sample data</strong>. Create your own account anytime for real shop data.
          </div>
        )}

        <main
          id="main-content"
          key={location.pathname}
          className={`mm-page-enter mx-auto w-full flex-1 px-4 py-6 sm:py-8 ${
            hasWorkspaceNav ? 'pb-24 lg:pb-10' : 'pb-10'
          } ${isLanding ? 'max-w-4xl' : 'max-w-[630px] xl:max-w-[1040px]'}`}
        >
          {children}
        </main>

        <footer
          className={`mt-auto border-t border-warm-border py-5 text-center text-xs text-ink-muted dark:border-night-border dark:text-[#9CA3AF] ${
            hasWorkspaceNav ? 'mb-16 lg:mb-0' : ''
          }`}
        >
          <div className="mx-auto flex max-w-[630px] flex-col items-center justify-between gap-1.5 px-4 sm:flex-row xl:max-w-[1040px]">
            <span>{business?.tagline || 'Your marketing, made simple.'}</span>
            <span>Human-approved drafts only — never auto-posted.</span>
          </div>
        </footer>
      </div>

      {/* Mobile Bottom Sheet for "More" */}
      {hasWorkspaceNav && moreOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/40 lg:hidden"
            onClick={() => setMoreOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label="More workspace pages"
            className="fixed inset-x-0 bottom-16 z-50 mx-auto max-w-[630px] rounded-t-[16px] border border-warm-border bg-white p-4 shadow-xl lg:hidden dark:border-night-border dark:bg-night-card"
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold">{business?.name || user?.email}</p>
                <p className="text-xs text-ink-muted dark:text-[#9CA3AF]">
                  Role: {role.replace('_', ' ')}
                  {business ? ` · Profile ${business.completeness_score}% complete` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close more menu"
                className="rounded-full p-2 text-ink-muted hover:bg-warm-hover dark:text-[#9CA3AF] dark:hover:bg-night-hover"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {moreItems.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-[12px] border px-3 py-2.5 text-[14px] transition duration-150 ${
                      isActive
                        ? 'border-tealaccent bg-tealaccent/10 font-semibold text-tealaccent dark:text-tealaccent-bright'
                        : 'border-warm-border bg-warm-surface text-ink dark:border-night-border dark:bg-night-bg dark:text-[#F9FAFB]'
                    }`
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Mobile Fixed 5-Tab Bottom Bar */}
      {hasWorkspaceNav && (
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-warm-border bg-white/95 backdrop-blur lg:hidden dark:border-night-border dark:bg-night-bg/95"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          <div className="mx-auto grid max-w-[630px] grid-cols-5">
            {mobileTabs.map(({ to, label, shortLabel, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMoreOpen(false)}
                className={({ isActive }) =>
                  `relative flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] transition duration-150 active:scale-[0.95] ${
                    isActive
                      ? 'font-semibold text-ink dark:text-[#F9FAFB]'
                      : 'font-normal text-ink-muted dark:text-[#9CA3AF]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="mm-gradient absolute top-0 h-[2.5px] w-8 rounded-b-full"
                      />
                    )}
                    <Icon
                      className="h-6 w-6"
                      strokeWidth={isActive ? 2.4 : 1.75}
                      fill={isActive ? 'currentColor' : 'none'}
                      fillOpacity={isActive ? 0.16 : 0}
                      aria-hidden="true"
                    />
                    <span>{shortLabel || label}</span>
                  </>
                )}
              </NavLink>
            ))}

            <button
              type="button"
              onClick={() => setMoreOpen((o) => !o)}
              aria-expanded={moreOpen}
              aria-label="More navigation options"
              className={`relative flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] transition duration-150 active:scale-[0.95] ${
                moreOpen || isMoreActive
                  ? 'font-semibold text-ink dark:text-[#F9FAFB]'
                  : 'font-normal text-ink-muted dark:text-[#9CA3AF]'
              }`}
            >
              {(moreOpen || isMoreActive) && (
                <span
                  aria-hidden="true"
                  className="mm-gradient absolute top-0 h-[2.5px] w-8 rounded-b-full"
                />
              )}
              <Menu
                className="h-6 w-6"
                strokeWidth={moreOpen || isMoreActive ? 2.4 : 1.75}
                aria-hidden="true"
              />
              <span>More</span>
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
