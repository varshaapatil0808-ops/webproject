import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { User, UserRole } from '../types/api';

const DEMO_ROLES: Array<{ role: UserRole; label: string; email: string }> = [
  { role: 'SELLER', label: 'Seller Demo', email: 'seller@demo' },
  { role: 'BROKER', label: 'Broker Demo', email: 'broker@demo' },
  { role: 'AREA_EXPERT', label: 'Area Expert Demo', email: 'expert@demo' },
  { role: 'ADMIN', label: 'Admin Demo', email: 'admin@demo' },
];

function roleHome(role: UserRole | undefined, hasBusiness: boolean): string {
  if (role === 'AREA_EXPERT') return '/insights';
  if (role === 'BROKER') return '/leads';
  if (role === 'ADMIN') return hasBusiness ? '/content' : '/admin';
  return hasBusiness ? '/content' : '/setup';
}

export function AuthPage({ mode }: { mode: 'login' | 'register' | 'verify' | 'reset' }) {
  const { refreshSession } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const isDemoMode = import.meta.env.VITE_DEMO_MODE === 'true';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verifyToken, setVerifyToken] = useState(params.get('token') || '');
  const [devToken, setDevToken] = useState('');
  const [resetRequested, setResetRequested] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      if (mode === 'register') {
        const res = await apiFetch<{
          has_business: boolean;
          dev_verification_token?: string;
        }>('/api/v1/auth/register', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        await refreshSession();
        if (res.dev_verification_token) {
          setDevToken(res.dev_verification_token);
          setVerifyToken(res.dev_verification_token);
          setMessage('Account created! Click "Verify email now" below (local dev mode) or continue to Shop Setup.');
        } else {
          navigate('/setup');
        }
      } else if (mode === 'login') {
        const res = await apiFetch<{ user: User; has_business: boolean }>('/api/v1/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        await refreshSession();
        navigate(roleHome(res.user?.role, res.has_business));
      } else if (mode === 'reset') {
        if (!resetRequested && !verifyToken) {
          const res = await apiFetch<{ message: string; dev_reset_token?: string }>(
            '/api/v1/auth/request-password-reset',
            {
              method: 'POST',
              body: JSON.stringify({ email }),
            }
          );
          setResetRequested(true);
          if (res.dev_reset_token) {
            setVerifyToken(res.dev_reset_token);
            setMessage('Local dev reset token generated below. Enter a new password to finish.');
          } else {
            setMessage(res.message);
          }
        } else {
          await apiFetch('/api/v1/auth/reset-password', {
            method: 'POST',
            body: JSON.stringify({ token: verifyToken, new_password: password }),
          });
          setMessage('Password reset! You can now sign in.');
          setTimeout(() => navigate('/login'), 700);
        }
      } else {
        await apiFetch('/api/v1/auth/verify-email', {
          method: 'POST',
          body: JSON.stringify({ token: verifyToken }),
        });
        await refreshSession();
        setMessage('Email verified! Redirecting to setup...');
        setTimeout(() => navigate('/setup'), 700);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDemoLogin = async (role: UserRole) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await apiFetch<{ user: User; has_business: boolean }>('/api/v1/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      await refreshSession();
      navigate(roleHome(res.user?.role || role, res.has_business));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyDevToken = async () => {
    setBusy(true);
    setError('');
    try {
      await apiFetch('/api/v1/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token: devToken }),
      });
      await refreshSession();
      navigate('/setup');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md">
      <div className="mm-card">
        <h1 className="text-2xl font-bold">
          {mode === 'register'
            ? 'Create your shop account'
            : mode === 'login'
              ? 'Sign in to MarketMate AI'
              : mode === 'reset'
                ? 'Reset your password'
                : 'Verify your email'}
        </h1>
        <p className="mt-1 text-sm text-ink-muted dark:text-slate-300">
          {mode === 'register'
            ? 'Set up your shop profile in under five minutes.'
            : mode === 'login'
              ? 'Welcome back. Pick up right where you left off.'
              : mode === 'reset'
                ? 'Request a reset token and choose a new password.'
                : 'Paste your verification token below.'}
        </p>

        {error && (
          <div role="alert" className="mt-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}
        {message && (
          <div role="status" className="mt-4 rounded-xl border border-tealaccent/40 bg-tealaccent/10 p-3 text-sm text-tealaccent-dark dark:text-tealaccent-bright">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'verify' ? (
            <div>
              <label htmlFor="verify-token" className="block text-sm font-medium">
                Verification token
              </label>
              <input
                id="verify-token"
                className="mm-input mt-1"
                value={verifyToken}
                onChange={(e) => setVerifyToken(e.target.value)}
                required
              />
            </div>
          ) : mode === 'reset' ? (
            <>
              {!resetRequested && !verifyToken ? (
                <div>
                  <label htmlFor="reset-email" className="block text-sm font-medium">
                    Email address
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    className="mm-input mt-1"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label htmlFor="reset-token" className="block text-sm font-medium">
                      Reset token
                    </label>
                    <input
                      id="reset-token"
                      className="mm-input mt-1"
                      value={verifyToken}
                      onChange={(e) => setVerifyToken(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="reset-new-pw" className="block text-sm font-medium">
                      New password (8+ characters)
                    </label>
                    <input
                      id="reset-new-pw"
                      type="password"
                      className="mm-input mt-1"
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <div>
                <label htmlFor="auth-email" className="block text-sm font-medium">
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  className="mm-input mt-1"
                  placeholder="you@yourshop.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="auth-password" className="block text-sm font-medium">
                  Password {mode === 'register' && '(8+ characters)'}
                </label>
                <input
                  id="auth-password"
                  type="password"
                  className="mm-input mt-1"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={mode === 'register' ? 8 : 1}
                  required
                />
              </div>
            </>
          )}

          <button type="submit" disabled={busy} className="mm-btn-primary w-full">
            {busy
              ? 'Working...'
              : mode === 'register'
                ? 'Create account'
                : mode === 'login'
                  ? 'Sign in'
                  : mode === 'reset'
                    ? resetRequested || verifyToken
                      ? 'Save new password'
                      : 'Send reset link'
                    : 'Verify email'}
          </button>
        </form>

        {devToken && (
          <div className="mt-4 space-y-2 rounded-xl border border-warm-border p-3 text-xs dark:border-night-border">
            <p className="font-semibold">Local Dev Email Verification</p>
            <p className="text-ink-muted dark:text-slate-400">
              No external email subscription needed locally. Click below to verify immediately:
            </p>
            <button type="button" disabled={busy} onClick={handleVerifyDevToken} className="mm-btn-primary w-full text-xs">
              Verify email now &amp; start Shop Setup
            </button>
          </div>
        )}

        {mode === 'login' && isDemoMode && (
          <div className="mt-5 space-y-2.5 rounded-xl border border-tealaccent/30 bg-tealaccent/5 p-3.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-tealaccent dark:text-tealaccent-bright">
              Demo login
            </p>
            <p className="text-xs text-ink-muted dark:text-[#9CA3AF]">
              One-click sign-in for seeded sample accounts:
            </p>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ROLES.map((item) => (
                <button
                  key={item.role}
                  type="button"
                  disabled={busy}
                  onClick={() => handleDemoLogin(item.role)}
                  className="mm-btn-secondary flex-col items-start gap-0.5 px-3 py-2 text-left text-xs"
                >
                  <span className="font-semibold text-ink dark:text-[#F9FAFB]">{item.label}</span>
                  <span className="text-[11px] font-normal text-ink-muted dark:text-[#9CA3AF]">
                    {item.email}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 space-y-2 border-t border-warm-border pt-4 text-center text-sm dark:border-night-border">
          {mode === 'login' ? (
            <>
              <p>
                New to MarketMate?{' '}
                <Link to="/register" className="font-semibold text-tealaccent hover:underline">
                  Create an account
                </Link>
              </p>
              <p>
                <Link to="/reset-password" className="text-xs font-semibold text-ink-muted hover:underline dark:text-slate-400">
                  Forgot password?
                </Link>
              </p>
            </>
          ) : (
            <p>
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-tealaccent hover:underline">
                Sign in
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
