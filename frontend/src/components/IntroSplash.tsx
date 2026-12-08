import { useEffect, useState } from 'react';

const SPLASH_DURATION_MS = 5000;
const SPLASH_STORAGE_KEY = 'mm_intro_splash_v1';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)')?.matches);
}

export function IntroSplash() {
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (prefersReducedMotion()) return false;
    try {
      return window.sessionStorage.getItem(SPLASH_STORAGE_KEY) !== '1';
    } catch {
      return false;
    }
  });
  const [fadingOut, setFadingOut] = useState(false);

  const dismiss = () => {
    try {
      window.sessionStorage.setItem(SPLASH_STORAGE_KEY, '1');
    } catch {
      // ignore storage failure
    }
    setFadingOut(true);
    window.setTimeout(() => setVisible(false), 380);
  };

  useEffect(() => {
    if (!visible) return;
    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
      try {
        window.sessionStorage.setItem(SPLASH_STORAGE_KEY, '1');
      } catch {
        // ignore
      }
    }, SPLASH_DURATION_MS - 380);
    const doneTimer = window.setTimeout(() => setVisible(false), SPLASH_DURATION_MS);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="MarketMate AI 3D Welcome Intro"
      data-testid="intro-splash-3d"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#070B0A] px-6 text-white transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Ambient lighting halo behind 3D logo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-[420px] w-[420px] rounded-full opacity-45 blur-3xl"
        style={{
          background:
            'radial-gradient(circle at 30% 30%, #14B8A6 0%, #10B981 26%, #F59E0B 52%, #F43F5E 76%, #6366F1 100%)',
        }}
      />

      {/* 3D Perspective Stage with MarketMate AI Logo inside cube faces */}
      <div className="mm-scene-3d relative mb-8 flex h-44 w-44 items-center justify-center">
        <div
          aria-hidden="true"
          className="mm-orbit-ring-a absolute inset-2 rounded-full border-2 border-teal-400/50"
        />
        <div
          aria-hidden="true"
          className="mm-orbit-ring-b absolute inset-5 rounded-full border-2 border-amber-400/50"
        />

        <div className="mm-cube-3d relative h-20 w-20">
          <div className="mm-cube-face mm-cube-front mm-gradient p-3">
            <img
              src="/brand/logo-icon-dark.svg"
              alt="MarketMate AI 3D logo"
              className="h-11 w-11 rounded-lg bg-[#070B0A]/25 p-1"
            />
          </div>
          <div className="mm-cube-face mm-cube-back bg-emerald-500/90 p-3">
            <img
              src="/brand/logo-icon-dark.svg"
              alt=""
              aria-hidden="true"
              className="h-10 w-10 rounded-lg bg-[#070B0A]/25 p-1"
            />
          </div>
          <div className="mm-cube-face mm-cube-right bg-teal-500/90" />
          <div className="mm-cube-face mm-cube-left bg-amber-500/90" />
          <div className="mm-cube-face mm-cube-top bg-rose-500/85" />
          <div className="mm-cube-face mm-cube-bottom bg-indigo-500/85" />
        </div>
      </div>

      <div className="relative z-10 flex flex-col items-center space-y-3 text-center">
        <div className="inline-flex items-center gap-2.5 rounded-2xl bg-white/10 px-5 py-2.5 backdrop-blur-md ring-1 ring-white/25">
          <img
            src="/brand/logo-icon-dark.svg"
            alt="MarketMate AI"
            className="h-8 w-8 shrink-0"
          />
          <span className="text-xl font-semibold tracking-tight text-white">
            MarketMate <span className="font-normal text-teal-200">AI</span>
          </span>
        </div>
        <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
          Smart Neighbourhood Marketing
        </h2>
        <p className="max-w-md text-xs text-slate-300 sm:text-sm">
          Preparing your Sellers, Brokers, Area Experts &amp; Insights workspace...
        </p>

        {/* 5-second countdown bar */}
        <div className="mt-2 h-1.5 w-56 overflow-hidden rounded-full bg-white/15">
          <div className="mm-splash-bar mm-gradient h-full rounded-full" />
        </div>

        <button
          type="button"
          onClick={dismiss}
          className="mt-3 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur transition hover:bg-white/20"
        >
          Skip intro
        </button>
      </div>
    </div>
  );
}
