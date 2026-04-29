import { createContext, useContext, useState, useCallback, type ReactNode } from "react";

export interface HermesStats {
  totalSent: number;
  totalOpened: number;
  totalReplies: number;
  contactsLoaded: number;
  emailsQueued: number;
  lastSentAt: string | null;
  dailyLog: { date: string; sent: number; opened: number; replies: number }[];
}

const defaultStats: HermesStats = {
  totalSent: 0,
  totalOpened: 0,
  totalReplies: 0,
  contactsLoaded: 0,
  emailsQueued: 0,
  lastSentAt: null,
  dailyLog: [],
};

const LS_KEY = "hermes_stats";

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function loadStats(): HermesStats {
  try {
    const saved = localStorage.getItem(LS_KEY);
    return saved ? { ...defaultStats, ...JSON.parse(saved) } : defaultStats;
  } catch {
    return defaultStats;
  }
}

function saveStats(s: HermesStats) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch {}
}

interface StatsContextValue {
  stats: HermesStats;
  recordSent: (count: number) => void;
  recordOpened: (count: number) => void;
  recordReplies: (count: number) => void;
  setContactsLoaded: (count: number) => void;
  setEmailsQueued: (count: number) => void;
  resetStats: () => void;
  openRate: number;
  replyRate: number;
  weeklyChange: { sent: number; opened: number; replies: number };
  syncing: boolean;
}

const StatsContext = createContext<StatsContextValue>({
  stats: defaultStats,
  recordSent: () => {},
  recordOpened: () => {},
  recordReplies: () => {},
  setContactsLoaded: () => {},
  setEmailsQueued: () => {},
  resetStats: () => {},
  openRate: 0,
  replyRate: 0,
  weeklyChange: { sent: 0, opened: 0, replies: 0 },
  syncing: false,
});

export function StatsProvider({ children }: { children: ReactNode }) {
  const [stats, setStats] = useState<HermesStats>(loadStats);

  const updateStats = useCallback(
    (updater: (prev: HermesStats) => HermesStats) => {
      setStats((prev) => {
        const next = updater(prev);
        saveStats(next);
        return next;
      });
    },
    []
  );

  const updateDailyLog = useCallback(
    (field: "sent" | "opened" | "replies", count: number, prevStats: HermesStats) => {
      const today = todayKey();
      const log = [...prevStats.dailyLog];
      const idx = log.findIndex((d) => d.date === today);
      if (idx >= 0) {
        log[idx] = { ...log[idx], [field]: log[idx][field] + count };
      } else {
        log.push({ date: today, sent: 0, opened: 0, replies: 0, [field]: count });
      }
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 30);
      const cutoffStr = cutoff.toISOString().slice(0, 10);
      return log.filter((d) => d.date >= cutoffStr);
    },
    []
  );

  const recordSent = useCallback(
    (count: number) =>
      updateStats((prev) => ({
        ...prev,
        totalSent: prev.totalSent + count,
        lastSentAt: new Date().toISOString(),
        dailyLog: updateDailyLog("sent", count, prev),
      })),
    [updateStats, updateDailyLog]
  );

  const recordOpened = useCallback(
    (count: number) =>
      updateStats((prev) => ({
        ...prev,
        totalOpened: prev.totalOpened + count,
        dailyLog: updateDailyLog("opened", count, prev),
      })),
    [updateStats, updateDailyLog]
  );

  const recordReplies = useCallback(
    (count: number) =>
      updateStats((prev) => ({
        ...prev,
        totalReplies: prev.totalReplies + count,
        dailyLog: updateDailyLog("replies", count, prev),
      })),
    [updateStats, updateDailyLog]
  );

  const setContactsLoaded = useCallback(
    (count: number) => updateStats((prev) => ({ ...prev, contactsLoaded: count })),
    [updateStats]
  );

  const setEmailsQueued = useCallback(
    (count: number) => updateStats((prev) => ({ ...prev, emailsQueued: count })),
    [updateStats]
  );

  const resetStats = useCallback(() => {
    setStats(defaultStats);
    saveStats(defaultStats);
  }, []);

  const openRate = stats.totalSent > 0 ? (stats.totalOpened / stats.totalSent) * 100 : 0;
  const replyRate = stats.totalSent > 0 ? (stats.totalReplies / stats.totalSent) * 100 : 0;

  const weeklyChange = (() => {
    const now = new Date();
    const thisWeekStart = new Date(now);
    thisWeekStart.setDate(now.getDate() - now.getDay());
    const lastWeekStart = new Date(thisWeekStart);
    lastWeekStart.setDate(lastWeekStart.getDate() - 7);
    const thisWeekStr = thisWeekStart.toISOString().slice(0, 10);
    const lastWeekStr = lastWeekStart.toISOString().slice(0, 10);
    const thisWeek = { sent: 0, opened: 0, replies: 0 };
    const lastWeek = { sent: 0, opened: 0, replies: 0 };
    for (const d of stats.dailyLog) {
      if (d.date >= thisWeekStr) {
        thisWeek.sent += d.sent; thisWeek.opened += d.opened; thisWeek.replies += d.replies;
      } else if (d.date >= lastWeekStr) {
        lastWeek.sent += d.sent; lastWeek.opened += d.opened; lastWeek.replies += d.replies;
      }
    }
    const pct = (curr: number, prev: number) =>
      prev === 0 ? (curr > 0 ? 100 : 0) : Math.round(((curr - prev) / prev) * 100);
    return { sent: pct(thisWeek.sent, lastWeek.sent), opened: pct(thisWeek.opened, lastWeek.opened), replies: pct(thisWeek.replies, lastWeek.replies) };
  })();

  return (
    <StatsContext.Provider
      value={{ stats, recordSent, recordOpened, recordReplies, setContactsLoaded, setEmailsQueued, resetStats, openRate, replyRate, weeklyChange, syncing: false }}
    >
      {children}
    </StatsContext.Provider>
  );
}

export function useStats() {
  return useContext(StatsContext);
}
