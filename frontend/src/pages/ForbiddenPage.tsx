import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function ForbiddenPage() {
  const { user } = useAuth();
  const homePath =
    user?.role === 'AREA_EXPERT'
      ? '/insights'
      : user?.role === 'BROKER'
        ? '/leads'
        : user
          ? '/content'
          : '/login';

  return (
    <div className="mx-auto max-w-[630px] py-12">
      <div className="mm-card space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-wide text-tealaccent">403 · Access restricted</p>
        <h1 className="text-2xl font-semibold">This page is not available for your role</h1>
        <p className="text-sm text-ink-muted dark:text-[#9CA3AF]">
          Your signed-in role ({user?.role || 'GUEST'}) does not have permission to view or edit this workspace area.
        </p>
        <div className="pt-2">
          <Link to={homePath} className="mm-btn-primary">
            Go to your workspace
          </Link>
        </div>
      </div>
    </div>
  );
}
