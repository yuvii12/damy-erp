"use client";

import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from "react";
import { useRouter } from "next/navigation";
import { api, setAccessToken, apiErrorMessage } from "./api";

export interface CurrentUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  isSuperAdmin: boolean;
  permissions: string[];
  organization: { id: string; name: string; currency: string; logo_url: string | null; invoice_prefix: string };
}

interface AuthContextValue {
  user: CurrentUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: { organizationName: string; fullName: string; email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  can: (...permissionCodes: string[]) => boolean;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const loadMe = useCallback(async () => {
    try {
      const res = await api.get("/auth/me");
      setUser(res.data.data);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  async function login(email: string, password: string) {
    const res = await api.post("/auth/login", { email, password });
    setAccessToken(res.data.data.accessToken);
    await loadMe();
    router.push("/dashboard");
  }

  async function register(payload: { organizationName: string; fullName: string; email: string; password: string }) {
    const res = await api.post("/auth/register", payload);
    setAccessToken(res.data.data.accessToken);
    await loadMe();
    router.push("/dashboard");
  }

  async function logout() {
    try {
      await api.post("/auth/logout");
    } catch {
      /* ignore */
    }
    setAccessToken(null);
    setUser(null);
    router.push("/login");
  }

  function can(...codes: string[]) {
    if (!user) return false;
    if (user.isSuperAdmin) return true;
    return codes.every((c) => user.permissions.includes(c));
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, can, refreshUser: loadMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export { apiErrorMessage };
