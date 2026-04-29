import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import { useAuth } from "./auth-context";

export interface HermesSettings {
  scriptUrl: string;
  senderName: string;
  companyName: string;
  connectedAt: string | null;
  sheetUrl: string;
  claudeApiKey: string;
  contactLimit: number;
}

const defaultSettings: HermesSettings = {
  scriptUrl: "",
  senderName: "",
  companyName: "",
  connectedAt: null,
  sheetUrl: "",
  claudeApiKey: "",
  contactLimit: 50,
};

interface SettingsContextValue {
  settings: HermesSettings;
  update: (partial: Partial<HermesSettings>) => void;
  isConnected: boolean;
  connectionHealth: "unknown" | "checking" | "healthy" | "unhealthy";
}

const SettingsContext = createContext<SettingsContextValue>({
  settings: defaultSettings,
  update: () => {},
  isConnected: false,
  connectionHealth: "unknown",
});

const LS_KEY = "hermes_settings";

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { apiFetch } = useAuth();
  const [settings, setSettings] = useState<HermesSettings>(() => {
    try {
      const saved = localStorage.getItem(LS_KEY);
      return saved ? { ...defaultSettings, ...JSON.parse(saved) } : defaultSettings;
    } catch {
      return defaultSettings;
    }
  });
  const [connectionHealth, setConnectionHealth] = useState<"unknown" | "checking" | "healthy" | "unhealthy">("unknown");

  const saveToLocal = useCallback((s: HermesSettings) => {
    try { localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch {}
  }, []);

  // Auto-ping health check
  useEffect(() => {
    const url = settings.scriptUrl?.trim();
    if (!url) {
      setConnectionHealth("unknown");
      return;
    }
    let cancelled = false;
    setConnectionHealth("checking");
    const ping = async () => {
      try {
        const res = await apiFetch("/proxy/apps-script", {
          method: "POST",
          body: JSON.stringify({ scriptUrl: url, action: "ping" }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (data.status === "ok") {
          setConnectionHealth("healthy");
          setSettings((prev) => {
            const next = { ...prev, connectedAt: new Date().toISOString() };
            saveToLocal(next);
            return next;
          });
        } else {
          setConnectionHealth("unhealthy");
        }
      } catch {
        if (!cancelled) setConnectionHealth("unhealthy");
      }
    };
    ping();
    const interval = setInterval(ping, 5 * 60 * 1000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [settings.scriptUrl, apiFetch, saveToLocal]);

  const update = useCallback(
    (partial: Partial<HermesSettings>) =>
      setSettings((prev) => {
        const next = { ...prev, ...partial };
        saveToLocal(next);
        return next;
      }),
    [saveToLocal]
  );

  const isConnected = !!settings.scriptUrl.trim() && (!!settings.connectedAt || connectionHealth === "healthy");

  return (
    <SettingsContext.Provider value={{ settings, update, isConnected, connectionHealth }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}