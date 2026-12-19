import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import api from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('novachat_user') || 'null'); }
    catch { return null; }
  });
  const [checking, setChecking] = useState(Boolean(localStorage.getItem('novachat_token')));

  useEffect(() => {
    const unauthorized = () => { setUser(null); setChecking(false); };
    window.addEventListener('novachat:unauthorized', unauthorized);
    const token = localStorage.getItem('novachat_token');
    if (!token) { setChecking(false); return () => window.removeEventListener('novachat:unauthorized', unauthorized); }
    api.get('/auth/me').then(({ data }) => {
      setUser(data.user);
      localStorage.setItem('novachat_user', JSON.stringify(data.user));
    }).catch(() => {
      localStorage.removeItem('novachat_token');
      localStorage.removeItem('novachat_user');
      setUser(null);
    }).finally(() => setChecking(false));
    return () => window.removeEventListener('novachat:unauthorized', unauthorized);
  }, []);

  const login = async (identity, password) => {
    const { data } = await api.post('/auth/login', { identity, password });
    localStorage.setItem('novachat_token', data.token);
    localStorage.setItem('novachat_user', JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  };
  const register = async (values) => {
    const { data } = await api.post('/auth/register', values);
    localStorage.setItem('novachat_token', data.token);
    localStorage.setItem('novachat_user', JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  };
  const logout = () => {
    localStorage.removeItem('novachat_token');
    localStorage.removeItem('novachat_user');
    setUser(null);
  };
  const updateUser = (nextUser) => {
    setUser(nextUser);
    localStorage.setItem('novachat_user', JSON.stringify(nextUser));
  };

  const value = useMemo(() => ({ user, checking, login, register, logout, updateUser }), [user, checking]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
