import { createContext, useContext, useState, useEffect, useCallback } from 'react';

const API = import.meta.env.VITE_API_URL || '';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('fr_token'));
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    localStorage.removeItem('fr_token');
    setToken(null);
    setUser(null);
  }, []);

  // Verify token on mount
  useEffect(() => {
    if (!token) { setLoading(false); return; }
    fetch(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(u => setUser(u))
      .catch(logout)
      .finally(() => setLoading(false));
  }, [token, logout]);

  const loginWithToken = useCallback((t) => {
    localStorage.setItem('fr_token', t);
    setToken(t);
  }, []);

  // Dev login (no Google OAuth needed for local dev)
  const devLogin = useCallback(async (name) => {
    const res = await fetch(`${API}/auth/dev-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email: `${name.toLowerCase().replace(/\s+/g, '.')}@dev.local` }),
    });
    const data = await res.json();
    loginWithToken(data.token);
    setUser(data.user);
    return data;
  }, [loginWithToken]);

  return (
    <AuthContext.Provider value={{ user, token, loading, loginWithToken, devLogin, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

// Authenticated API fetch helper
export function useApi() {
  const { token, logout } = useAuth();

  return useCallback(async (path, opts = {}) => {
    const res = await fetch(`${API}${path}`, {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...opts.headers,
      },
    });
    if (res.status === 401) { logout(); return null; }
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  }, [token, logout]);
}
