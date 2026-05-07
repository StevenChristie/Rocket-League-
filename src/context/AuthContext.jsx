import { createContext, useContext, useEffect, useState } from 'react';
import {
  watchAuthState,
  signInWithGoogle,
  signOutUser,
  isFirebaseConfigured,
  ensurePlayerDoc,
} from '../lib/firebase.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [needsUsername, setNeedsUsername] = useState(false);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setLoading(false);
      return;
    }
    const unsub = watchAuthState(async (u) => {
      setUser(u);
      if (u) {
        const { needsUsername: nu } = await ensurePlayerDoc(u);
        setNeedsUsername(nu);
      } else {
        setNeedsUsername(false);
      }
      setLoading(false);
    });
    return unsub;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        configured: isFirebaseConfigured,
        needsUsername,
        setNeedsUsername,
        signIn: signInWithGoogle,
        signOut: signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
}
