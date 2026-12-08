let csrfToken = '';

export function setCsrfToken(token: string) {
  if (token) {
    csrfToken = token;
  }
}

export async function ensureCsrfToken(): Promise<string> {
  if (csrfToken) return csrfToken;
  const res = await fetch('/api/v1/auth/csrf', { credentials: 'include' });
  if (res.ok) {
    const data = await res.json();
    csrfToken = data.csrf_token || '';
  }
  return csrfToken;
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type') && method !== 'GET') {
    headers.set('Content-Type', 'application/json');
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const token = await ensureCsrfToken();
    if (token) {
      headers.set('X-CSRF-Token', token);
    }
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await res.text();
  let payload: Record<string, unknown> = {};
  if (text) {
    try {
      payload = JSON.parse(text) as Record<string, unknown>;
    } catch {
      payload = { error: `Unexpected server response (${res.status})` };
    }
  }
  if (typeof payload?.csrf_token === 'string') {
    setCsrfToken(payload.csrf_token);
  }
  if (!res.ok) {
    const err = new Error(
      typeof payload?.error === 'string' ? payload.error : `Request failed (${res.status})`
    ) as Error & {
      status?: number;
      data?: unknown;
    };
    err.status = res.status;
    err.data = payload;
    throw err;
  }
  return payload as T;
}
