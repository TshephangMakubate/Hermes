import { useState, useEffect, useRef, useCallback } from "react";
import { AlertTriangle, Cloud, Loader2 } from "lucide-react";
import { useAuth } from "./auth-context";

const stepMeta = [
  { label: "Initial → Follow-up 1", sub: "Time after first email", min: 1, max: 14 },
  { label: "Follow-up 1 → Follow-up 2", sub: "Time between follow-ups", min: 1, max: 14 },
  { label: "Follow-up 2 → Final", sub: "Last follow-up delay", min: 1, max: 21 },
];

export function FrequencyTab() {
  const { apiFetch, user } = useAuth();
  const [steps, setSteps] = useState([3, 4, 5]);
  const [dailyLimit, setDailyLimit] = useState(100);
  const [syncing, setSyncing] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load from server
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch("/data");
        if (cancelled) return;
        const data = await res.json();
        if (data.frequency) {
          if (data.frequency.steps) setSteps(data.frequency.steps.map((s: any) => s.value ?? s));
          if (data.frequency.dailyLimit) setDailyLimit(data.frequency.dailyLimit);
        }
        setLoaded(true);
      } catch (err) {
        console.log("Failed to load frequency settings:", err);
        setLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, [user, apiFetch]);

  const saveToServer = useCallback(
    (newSteps: number[], newLimit: number) => {
      if (!user) return;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(async () => {
        setSyncing(true);
        try {
          await apiFetch("/data/frequency", {
            method: "PUT",
            body: JSON.stringify({
              steps: newSteps.map((v) => ({ value: v })),
              dailyLimit: newLimit,
            }),
          });
          // Recalculate pending follow-up dates based on new cadence
          await apiFetch("/campaigns/recalculate-schedule", {
            method: "POST",
            body: JSON.stringify({
              steps: newSteps.map((v) => ({ value: v })),
            }),
          });
        } catch (err) {
          console.log("Failed to save frequency:", err);
        }
        setSyncing(false);
      }, 800);
    },
    [user, apiFetch]
  );

  const updateStep = (idx: number, value: number) => {
    const newSteps = [...steps];
    newSteps[idx] = value;
    setSteps(newSteps);
    saveToServer(newSteps, dailyLimit);
  };

  const updateLimit = (value: number) => {
    setDailyLimit(value);
    saveToServer(steps, value);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Sync indicator */}
      <div className="flex items-center justify-end gap-1.5">
        {syncing ? (
          <span className="flex items-center gap-1 text-white/60 text-[0.6875rem]">
            <Loader2 className="w-3 h-3 animate-spin" /> Saving...
          </span>
        ) : loaded ? (
          <span className="flex items-center gap-1 text-emerald-400/40 text-[0.6875rem]">
            <Cloud className="w-3 h-3" /> Synced
          </span>
        ) : null}
      </div>

      <div className="bg-[#0F172A] border border-white/[0.12] rounded-2xl p-7 backdrop-blur-sm">
        <h3 className="text-white text-[1.125rem] font-[700] tracking-[-0.02em] mb-1">Send Cadence</h3>
        <p className="text-white/70 text-[0.8125rem] font-[400] mb-7">
          Control the timing between each step in your sequence
        </p>
        <div className="flex flex-col gap-7">
          {stepMeta.map((s, i) => (
            <div key={i} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6">
              <div className="sm:w-56 shrink-0">
                <div className="text-white/80 text-[0.875rem] font-[500]">{s.label}</div>
                <div className="text-white/65 text-[0.75rem] font-[400]">{s.sub}</div>
              </div>
              <div className="flex-1 flex items-center gap-4">
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  value={steps[i]}
                  onChange={(e) => updateStep(i, +e.target.value)}
                  className="flex-1 h-1.5 cursor-pointer"
                  style={{ accentColor: "#0EA5E9" }}
                />
                <span className="text-[#0EA5E9] text-[1.125rem] font-[700] w-16 text-right tabular-nums">
                  {steps[i]} {steps[i] === 1 ? "day" : "days"}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-[#0F172A] border border-white/[0.12] rounded-2xl p-7 backdrop-blur-sm">
        <h3 className="text-white text-[1.125rem] font-[700] tracking-[-0.02em] mb-1">Daily Send Limit</h3>
        <p className="text-white/70 text-[0.8125rem] font-[400] mb-7">
          Maximum emails sent per day across all sequences
        </p>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6">
          <div className="flex-1 flex items-center gap-4">
            <input
              type="range"
              min={10}
              max={300}
              value={dailyLimit}
              onChange={(e) => updateLimit(+e.target.value)}
              className="flex-1 h-1.5 cursor-pointer"
              style={{ accentColor: "#0EA5E9" }}
            />
            <span className="text-[#0EA5E9] text-[1.125rem] font-[700] w-12 text-right tabular-nums">
              {dailyLimit}
            </span>
          </div>
        </div>
        {dailyLimit > 50 && dailyLimit < 150 && (
          <div className="mt-5 flex items-center gap-2.5 text-amber-400/80 text-[0.8125rem] font-[400] bg-amber-500/5 border border-amber-500/15 rounded-xl px-4 py-3">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Sending more than 50 emails/day increases your risk of being flagged as spam. We recommend staying under 50 for optimal deliverability.
          </div>
        )}
        {dailyLimit >= 150 && (
          <div className="mt-5 flex items-center gap-2.5 text-red-400/80 text-[0.8125rem] font-[400] bg-red-500/5 border border-red-500/15 rounded-xl px-4 py-3">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Danger zone — sending 150+ emails/day will very likely get your account flagged as spam and damage your domain reputation.
          </div>
        )}
      </div>
    </div>
  );
}
