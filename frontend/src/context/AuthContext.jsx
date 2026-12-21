import React, { createContext, useState, useEffect, useContext } from 'react';
import apiClient, { TOKEN_STORAGE_KEY, USER_STORAGE_KEY, REFRESH_TOKEN_STORAGE_KEY } from '../api/client';

export const AuthContext = createContext(null);

export const ROLES = {
  SUPERADMIN: 'superadmin',       // Platforma egasi / SaaS Boshqaruvchi
  OWNER: 'owner',                 // Bosh shifokor / Klinika egasi (Full access)
  ADMINISTRATOR: 'administrator', // Klinika ma'muri (Operations, Staff, Patients, Finance view)
  DOCTOR: 'doctor',               // Shifokor (Clinical, Patients, Odontogram, Calendar)
  ACCOUNTANT: 'accountant',       // Buxgalter (Finance, Invoices, Payments, Inventory)
  RECEPTIONIST: 'receptionist',   // Qabulxona (Patients, Calendar)
  NURSE: 'nurse'                  // Hamshira (Patients view, Inventory)
};

export const ROLE_PERMISSIONS = {
  [ROLES.SUPERADMIN]: ['superadmin', 'dashboard', 'clinics', 'applications', 'analytics', 'settings'],
  [ROLES.OWNER]: ['dashboard', 'patients', 'calendar', 'treatment', 'finance', 'inventory', 'settings', 'analytics', 'team'],
  [ROLES.ADMINISTRATOR]: ['dashboard', 'patients', 'calendar', 'treatment', 'finance', 'inventory', 'settings', 'analytics', 'team'],
  [ROLES.DOCTOR]: ['dashboard', 'patients', 'calendar', 'treatment', 'inventory'],
  [ROLES.ACCOUNTANT]: ['dashboard', 'finance', 'inventory'],
  [ROLES.RECEPTIONIST]: ['dashboard', 'patients', 'calendar'],
  [ROLES.NURSE]: ['dashboard', 'patients', 'inventory']
};

/** Session user as the pages use it, built from a backend user record. */
function toSessionUser(u) {
  const clinicInfo = u.clinic || {};
  return {
    id: u.id,
    name: u.name,
    username: u.username || null,
    shortName: u.shortName || u.name,
    title: u.title || '',
    role: u.role,
    email: u.email,
    phone: u.phone || '',
    clinic: clinicInfo.name || '',
    clinicId: u.clinicId || clinicInfo.id || null,
    clinicInfo,
    chairsCount: Number(clinicInfo.chairsCount) || 1,
    avatar: u.avatarUrl || null,
    avatarUrl: u.avatarUrl || null,
    mustChangePassword: Boolean(u.mustChangePassword)
  };
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY) || null);

  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(USER_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
      return null;
    } catch {
      return null;
    }
  });

  const [isAuthenticated, setIsAuthenticated] = useState(Boolean(user && token));

  useEffect(() => {
    if (user) {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
      setIsAuthenticated(true);
    } else {
      localStorage.removeItem(USER_STORAGE_KEY);
      setIsAuthenticated(false);
    }
  }, [user]);

  useEffect(() => {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
      // Fetch latest profile from backend to ensure chairsCount, clinic info, and avatar are always in sync
      apiClient.get('/auth/me')
        .then((result) => setUser(toSessionUser(result.data)))
        .catch(() => {}); // an expired session is handled by apiClient; offline keeps the saved profile
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  }, [token]);

  // Listen for global 401 unauthorized event from apiClient
  useEffect(() => {
    const handleUnauthorized = () => {
      logout();
    };
    window.addEventListener('dentuz:auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('dentuz:auth:unauthorized', handleUnauthorized);
  }, []);

  const login = async ({ login: identifier, email, password }) => {
    const name = (identifier || email || '').trim();
    try {
      const result = await apiClient.post('/auth/login', { email: name, login: name, password });
      const sessionUser = toSessionUser({
        ...result.data,
        mustChangePassword: result.data.mustChangePassword ?? result.mustChangePassword
      });
      if (result.refreshToken) {
        localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, result.refreshToken);
      }
      // Stored before the state update: pages start their first requests before effects here run.
      localStorage.setItem(TOKEN_STORAGE_KEY, result.token);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(sessionUser));
      setToken(result.token);
      setUser(sessionUser);
      setIsAuthenticated(true);
      return { success: true, data: sessionUser };
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    setIsAuthenticated(false);
    localStorage.removeItem(USER_STORAGE_KEY);
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
  };

  /**
   * Check if the current user has permission to access a specific module
   */
  const canAccess = (moduleKey) => {
    if (!user || !user.role) return false;
    const permissions = ROLE_PERMISSIONS[user.role] || [];
    return permissions.includes(moduleKey);
  };

  /**
   * Check if the current user has one of the allowed roles
   */
  const hasRole = (allowedRoles = []) => {
    if (!user || !user.role) return false;
    if (typeof allowedRoles === 'string') return user.role === allowedRoles;
    return allowedRoles.includes(user.role);
  };

  const updateUser = (updater) => {
    setUser((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
      return next;
    });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        login,
        logout,
        setUser,
        updateUser,
        canAccess,
        hasRole,
        ROLES
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
