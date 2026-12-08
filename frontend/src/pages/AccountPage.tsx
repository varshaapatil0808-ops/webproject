import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { PageShell } from '../components/PageShell';
import { RecommendationsPanel } from '../components/RecommendationsPanel';

interface UsageData {
  plan: {
    name: string;
    price_inr: number;
    is_placeholder: boolean;
    monthly_ai_limit: number;
    daily_ai_limit: number;
  };
  monthly_ai_used: number;
  products_count: number;
  customers_count: number;
  campaigns_count: number;
}

export function AccountPage() {
  const { user, refreshSession } = useAuth();
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [err, setErr] = useState('');
  const navigate = useNavigate();

  const loadUsage = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await apiFetch<UsageData>('/api/v1/account/usage');
      setUsage(res);
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsage();
  }, [loadUsage]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setPwMsg('');
    try {
      await apiFetch('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg('Password updated.');
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const handleDeleteAccount = async () => {
    setErr('');
    try {
      await apiFetch('/api/v1/account', { method: 'DELETE' });
      await refreshSession();
      navigate('/');
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  return (
    <PageShell
      header={
        <div className="mm-card">
          <h1 className="text-2xl font-bold">Account, Plan &amp; Data Control</h1>
          <p className="mt-1 text-sm text-ink-muted dark:text-slate-300">
            Signed in as <strong>{user?.email}</strong> ({user?.role?.replace('_', ' ')}) ·{' '}
            {user?.email_verified ? 'Email verified' : 'Email unverified'}
          </p>
        </div>
      }
      aState={{ loading, error: err && !usage ? err : null, onRetry: loadUsage }}
      compartmentA={
        <div className="space-y-6">
          {err && (
            <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-900 dark:bg-red-950/40 dark:text-red-200">
              {err}
            </div>
          )}

          {usage && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="mm-card space-y-2">
                <h2 className="text-lg font-bold">Current Plan</h2>
                <p className="text-xl font-bold text-tealaccent">
                  {usage.plan.name} · ₹{usage.plan.price_inr}/mo{' '}
                  {usage.plan.is_placeholder && <span className="text-xs font-normal">(Placeholder)</span>}
                </p>
                <p className="text-sm text-ink-muted dark:text-slate-300">
                  Monthly AI drafts used: {usage.monthly_ai_used} / {usage.plan.monthly_ai_limit} (Daily limit: {usage.plan.daily_ai_limit})
                </p>
              </div>
              <div className="mm-card space-y-2">
                <h2 className="text-lg font-bold">Saved Records</h2>
                <p className="text-sm">Products: {usage.products_count}</p>
                <p className="text-sm">Customers: {usage.customers_count}</p>
                <p className="text-sm">Campaigns: {usage.campaigns_count}</p>
              </div>
            </div>
          )}

          <div className="mm-card space-y-3">
            <h2 className="text-lg font-bold">Export Your Data</h2>
            <p className="text-sm text-ink-muted dark:text-slate-300">
              Download all products, customers, campaigns, offers, and analytics anytime.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="/api/v1/account/export?format=json" download="marketmate-export.json" className="mm-btn-secondary">
                <Download className="h-4 w-4" aria-hidden="true" />
                Export JSON
              </a>
              <a href="/api/v1/account/export?format=csv" download="marketmate-export.csv" className="mm-btn-secondary">
                <Download className="h-4 w-4" aria-hidden="true" />
                Export CSV
              </a>
            </div>
          </div>

          <form onSubmit={handleChangePassword} className="mm-card space-y-3">
            <h2 className="text-lg font-bold">Change Password</h2>
            {pwMsg && (
              <div role="status" className="rounded-xl bg-tealaccent/10 p-3 text-sm text-tealaccent-dark dark:text-tealaccent-bright">
                {pwMsg}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="cur-pw" className="block text-sm font-medium">Current password</label>
                <input id="cur-pw" type="password" className="mm-input mt-1" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="new-pw" className="block text-sm font-medium">New password (8+ characters)</label>
                <input id="new-pw" type="password" minLength={8} className="mm-input mt-1" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
              </div>
            </div>
            <button type="submit" className="mm-btn-secondary">Update password</button>
          </form>

          <div className="mm-card border-red-300 space-y-3 dark:border-red-900/50">
            <h2 className="text-lg font-bold text-red-700 dark:text-red-300">Delete Account &amp; Business Data</h2>
            <p className="text-sm text-ink-muted dark:text-slate-300">
              Permanently deletes your user login and all business records scoped to your shop.
            </p>
            {!confirmDelete ? (
              <button type="button" onClick={() => setConfirmDelete(true)} className="mm-btn-secondary border-red-400 text-red-700 dark:text-red-300">
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete my account
              </button>
            ) : (
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={handleDeleteAccount} className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">
                  Confirm permanent deletion
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)} className="mm-btn-secondary">
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      }
      compartmentB={
        <RecommendationsPanel
          surface="account"
          carouselTitle="Workspace Shortcuts & Highlights"
          tips={[
            'Export CSV or JSON snapshots anytime with zero lock-in.',
            'Account deletion cleanly removes shop-scoped records and linked broker/expert associations.',
          ]}
        />
      }
    />
  );
}
