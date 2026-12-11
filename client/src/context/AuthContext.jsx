import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  api,
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [gymSettings, setGymSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setGymSettings(null);
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await api.get('/settings');
      setGymSettings(res.settings);
    } catch {
      // Ignore if unauthenticated
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      const token = getStoredToken();
      if (!token) {
        if (active) setLoading(false);
        return;
      }
      try {
        const [meRes, settingsRes] = await Promise.all([
          api.get('/auth/me'),
          api.get('/settings'),
        ]);
        if (active) {
          setUser(meRes.user);
          setGymSettings(settingsRes.settings);
        }
      } catch {
        if (active) clearSession();
      } finally {
        if (active) setLoading(false);
      }
    }
    hydrate();
    return () => {
      active = false;
    };
  }, [clearSession]);

  const login = useCallback(async (username, password) => {
    const res = await api.post('/auth/login', { username, password });
    setStoredToken(res.token);
    setUser(res.user);
    try {
      const settingsRes = await api.get('/settings');
      setGymSettings(settingsRes.settings);
    } catch {
      // Non-blocking
    }
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Always clear local session even if token already expired
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = {
    user,
    gymSettings,
    loading,
    isAuthenticated: Boolean(user),
    isAdmin: user?.role === 'Admin',
    login,
    logout,
    refreshSettings,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
