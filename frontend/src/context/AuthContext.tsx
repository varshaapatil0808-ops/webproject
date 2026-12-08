import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, setCsrfToken } from '../lib/api';
import { Business, ShopSummary, User } from '../types/api';
import { usePlainWords } from './PlainWordsContext';

interface AuthContextValue {
  user: User | null;
  business: Business | null;
  brokerShops: ShopSummary[];
  activeShopId: number | null;
  loading: boolean;
  refreshSession: () => Promise<void>;
  setBusiness: (biz: Business | null) => void;
  switchActiveShop: (businessId: number) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  business: null,
  brokerShops: [],
  activeShopId: null,
  loading: true,
  refreshSession: async () => undefined,
  setBusiness: () => undefined,
  switchActiveShop: async () => undefined,
  logout: async () => undefined,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [brokerShops, setBrokerShops] = useState<ShopSummary[]>([]);
  const [activeShopId, setActiveShopId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const { setPlainWords } = usePlainWords();

  const refreshSession = useCallback(async () => {
    try {
      const me = await apiFetch<{
        user: User;
        has_business: boolean;
        csrf_token?: string;
      }>('/api/v1/auth/me');
      if (me.csrf_token) setCsrfToken(me.csrf_token);
      setUser(me.user);

      if (me.user.role === 'BROKER' || me.user.role === 'ADMIN') {
        try {
          const shopRes = await apiFetch<{ active_business_id: number | null; shops: ShopSummary[] }>(
            '/api/v1/broker/shops',
          );
          setBrokerShops(shopRes.shops || []);
          setActiveShopId(shopRes.active_business_id);
        } catch {
          setBrokerShops([]);
        }
      } else if (me.user.role === 'AREA_EXPERT') {
        try {
          const browseRes = await apiFetch<{ active_business_id: number | null; shops: ShopSummary[] }>(
            '/api/v1/shops/browse',
          );
          setBrokerShops(browseRes.shops || []);
          setActiveShopId(browseRes.active_business_id);
        } catch {
          setBrokerShops([]);
        }
      } else {
        setBrokerShops([]);
        setActiveShopId(null);
      }

      if (me.has_business) {
        const bizRes = await apiFetch<{ business: Business }>('/api/v1/business');
        setBusiness(bizRes.business);
        setActiveShopId(bizRes.business.id);
        setPlainWords(bizRes.business.plain_words_enabled);
      } else {
        setBusiness(null);
      }
    } catch {
      setUser(null);
      setBusiness(null);
      setBrokerShops([]);
      setActiveShopId(null);
    } finally {
      setLoading(false);
    }
  }, [setPlainWords]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const switchActiveShop = useCallback(
    async (businessId: number) => {
      if (!user) return;
      if (user.role === 'AREA_EXPERT') {
        await apiFetch('/api/v1/shops/browse/select', {
          method: 'POST',
          body: JSON.stringify({ business_id: businessId }),
        });
      } else {
        await apiFetch('/api/v1/broker/active-shop', {
          method: 'POST',
          body: JSON.stringify({ business_id: businessId }),
        });
      }
      await refreshSession();
    },
    [user, refreshSession],
  );

  const logout = async () => {
    await apiFetch('/api/v1/auth/logout', { method: 'POST' });
    setCsrfToken('');
    setUser(null);
    setBusiness(null);
    setBrokerShops([]);
    setActiveShopId(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        business,
        brokerShops,
        activeShopId,
        loading,
        refreshSession,
        setBusiness,
        switchActiveShop,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
