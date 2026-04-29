import { createContext, useContext, useCallback, type ReactNode } from "react";
import { projectId, publicAnonKey } from "/utils/supabase/info";

const API_BASE = `https://${projectId}.supabase.co/functions/v1/make-server-5ad39949`;

interface AuthContextType {
  user: null;
  accessToken: null;
  loading: false;
  apiFetch: (path: string, options?: RequestInit) => Promise<Response>;
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signUp: (email: string, password: string, name: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  accessToken: null,
  loading: false,
  apiFetch: () => Promise.reject("Not initialized"),
  signIn: async () => ({ error: "Auth disabled" }),
  signUp: async () => ({ error: "Auth disabled" }),
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const apiFetch = useCallback(async (path: string, options: RequestInit = {}) => {
    const headers = new Headers(options.headers);
    headers.set("Authorization", `Bearer ${publicAnonKey}`);
    if (!headers.has("Content-Type") && options.body) {
      headers.set("Content-Type", "application/json");
    }
    return fetch(`${API_BASE}${path}`, { ...options, headers });
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user: null,
        accessToken: null,
        loading: false,
        apiFetch,
        signIn: async () => ({ error: "Auth disabled" }),
        signUp: async () => ({ error: "Auth disabled" }),
        signOut: async () => {},
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
