"use client";

import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  onIdTokenChanged,
  type User,
} from "firebase/auth";
import {
  getFirebaseAuth,
  isFirebaseClientConfigured,
} from "@/lib/firebase/client";
import { readApiJson } from "@/lib/api-client";

interface AuthState {
  user: User | null;
  loading: boolean;
  configured: boolean;
  sessionError: string;
  isAdmin: boolean;
  refreshClaims: () => Promise<boolean>;
}

const AuthContext = createContext<AuthState>({
  user: null,
  loading: true,
  configured: false,
  sessionError: "",
  isAdmin: false,
  refreshClaims: async () => false,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const configured = isFirebaseClientConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(configured);
  const [sessionError, setSessionError] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!configured) {
      return;
    }
    let firstAuthEvent = true;
    let sessionQueue = Promise.resolve();
    return onIdTokenChanged(getFirebaseAuth(), (currentUser) => {
      setUser(currentUser);
      if (!currentUser) setIsAdmin(false);
      const isInitialState = firstAuthEvent;
      firstAuthEvent = false;

      const synchronizeSession = async () => {
        try {
          if (currentUser) {
            const tokenResult = await currentUser.getIdTokenResult();
            setIsAdmin(tokenResult.claims.admin === true);
            const idToken = await currentUser.getIdToken();
            const response = await fetch("/api/auth/session", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ idToken }),
            });
            await readApiJson(response);
          } else {
            const response = await fetch("/api/auth/session", { method: "DELETE" });
            await readApiJson(response);
          }
          setSessionError("");
        } catch (error) {
          setSessionError(error instanceof Error ? error.message : "Could not synchronize the sign-in session.");
        } finally {
          if (isInitialState) setLoading(false);
        }
      };

      if (!currentUser) setLoading(false);
      sessionQueue = sessionQueue.then(synchronizeSession, synchronizeSession);
    });
  }, [configured]);

  const refreshClaims = useCallback(async () => {
    if (!user) {
      setIsAdmin(false);
      return false;
    }
    const tokenResult = await user.getIdTokenResult(true);
    const response = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: tokenResult.token }),
    });
    await readApiJson(response);
    const hasAdminClaim = tokenResult.claims.admin === true;
    setIsAdmin(hasAdminClaim);
    return hasAdminClaim;
  }, [user]);

  const value = useMemo(
    () => ({ user, loading, configured, sessionError, isAdmin, refreshClaims }),
    [user, loading, configured, sessionError, isAdmin, refreshClaims],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
