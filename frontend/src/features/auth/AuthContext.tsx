import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authApi } from '@/lib/api';
import {
  requestTokenRefresh,
  setAuthTokens,
  setOnSessionExpired,
} from '@/lib/apiClient';
import type { AuthSessionPayload, AuthTenant, AuthUser } from '@/types/api';

interface AuthContextValue {
  user: AuthUser | null;
  tenant: AuthTenant | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  login: (input: { email: string; password: string; rememberMe?: boolean }) => Promise<void>;
  register: (input: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  updateLocalUser: (patch: Partial<AuthUser>) => void;
  updateLocalTenant: (patch: Partial<AuthTenant>) => void;
  clearSession: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [tenant, setTenant] = useState<AuthTenant | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  const applySession = useCallback((session: AuthSessionPayload) => {
    setAuthTokens(session.accessToken, session.csrfToken);
    setUser(session.user);
    setTenant(session.tenant);
  }, []);

  const clearSession = useCallback(() => {
    setAuthTokens(null, null);
    setUser(null);
    setTenant(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    setOnSessionExpired(() => {
      clearSession();
    });
    return () => {
      setOnSessionExpired(null);
    };
  }, [clearSession]);

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      try {
        const refreshed = await requestTokenRefresh();
        if (active && refreshed) {
          applySession(refreshed);
        }
      } finally {
        if (active) {
          setIsInitializing(false);
        }
      }
    }

    void bootstrapSession();

    return () => {
      active = false;
    };
  }, [applySession]);

  const login = useCallback(
    async (input: { email: string; password: string; rememberMe?: boolean }) => {
      const session = await authApi.login(input);
      applySession(session);
      queryClient.clear();
    },
    [applySession, queryClient]
  );

  const register = useCallback(
    async (input: {
      name: string;
      email: string;
      password: string;
      confirmPassword: string;
    }) => {
      const session = await authApi.register(input);
      applySession(session);
      queryClient.clear();
    },
    [applySession, queryClient]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local session regardless of network outcome
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const updateLocalUser = useCallback((patch: Partial<AuthUser>) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const updateLocalTenant = useCallback((patch: Partial<AuthTenant>) => {
    setTenant((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      tenant,
      isAuthenticated: Boolean(user && tenant),
      isInitializing,
      login,
      register,
      logout,
      updateLocalUser,
      updateLocalTenant,
      clearSession,
    }),
    [user, tenant, isInitializing, login, register, logout, updateLocalUser, updateLocalTenant, clearSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
