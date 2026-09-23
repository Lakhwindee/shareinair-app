import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { AdminUser } from '../types/admin';
import { getStoredAdminToken, verifyAdminSession, loginAdmin, logoutAdmin } from '../services/adminApi';

interface AuthContextType {
  currentAdmin: AdminUser | null;
  isAuthChecking: boolean;
  login: (email?: string, passkey?: string) => Promise<AdminUser>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentAdmin, setCurrentAdmin] = useState<AdminUser | null>(null);
  const [isAuthChecking, setIsAuthChecking] = useState<boolean>(true);

  const checkAuth = useCallback(async () => {
    setIsAuthChecking(true);
    try {
      const token = getStoredAdminToken();
      if (token) {
        const user = await verifyAdminSession();
        if (user) {
          setCurrentAdmin(user);
          return;
        }
      }
      setCurrentAdmin(null);
    } catch (err) {
      console.warn('Admin session verification failed:', err);
      setCurrentAdmin(null);
    } finally {
      setIsAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const login = async (email?: string, passkey?: string): Promise<AdminUser> => {
    const data = await loginAdmin(email, passkey);
    setCurrentAdmin(data.admin);
    return data.admin;
  };

  const logout = async (): Promise<void> => {
    try {
      await logoutAdmin();
    } finally {
      setCurrentAdmin(null);
    }
  };

  return (
    <AuthContext.Provider value={{ currentAdmin, isAuthChecking, login, logout, checkAuth }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAdminAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAdminAuth must be used within an AuthProvider');
  }
  return context;
};
