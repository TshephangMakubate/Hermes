import { Settings, Wifi, WifiOff } from "lucide-react";
import { useSettings } from "./settings-context";
import { useCampaign } from "./campaign-context";

const STEPS = ["setup", "preview", "confirmation"] as const;
const LABELS: Record<(typeof STEPS)[number], string> = {
  setup: "Setup",
  preview: "Preview",
  confirmation: "Results",
};

export function MobileTopBar() {
  const { screen } = useCampaign();
  const idx = STEPS.indexOf(screen as (typeof STEPS)[number]);
  const current = idx >= 0 ? idx : 0;
  const pct = ((current + 1) / STEPS.length) * 100;

  return (
    <div className="lg:hidden sticky top-0 z-30 bg-[#0F172A]/85 backdrop-blur-xl border-b border-white/[0.12]">
      <div className="flex items-center justify-between px-4 py-3">
        <span className="text-white text-[1rem] font-[700] tracking-[-0.02em]">Hermes</span>
        <span className="text-white/65 text-[0.6875rem] font-[600] tracking-[0.08em] uppercase">
          Step {current + 1} of {STEPS.length} · {LABELS[STEPS[current]]}
        </span>
      </div>
      <div className="h-[2px] bg-white/[0.06]">
        <div
          className="h-full bg-[#0EA5E9] transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function MobileBottomNav({ onSettingsClick }: { onSettingsClick: () => void }) {
  const { isConnected, connectionHealth } = useSettings();
  const statusLabel =
    connectionHealth === "checking"
      ? "Checking"
      : isConnected
      ? connectionHealth === "unhealthy"
        ? "Reconnecting"
        : "Connected"
      : connectionHealth === "unhealthy"
      ? "Offline"
      : "Demo";
  const statusColor =
    connectionHealth === "checking"
      ? "text-amber-400"
      : isConnected && connectionHealth !== "unhealthy"
      ? "text-emerald-400"
      : connectionHealth === "unhealthy"
      ? "text-red-400"
      : "text-white/65";

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-14 grid grid-cols-2 border-t border-white/[0.12] bg-[#0F172A]/95 backdrop-blur-xl">
      <div className="flex flex-col items-center gap-1 py-2.5">
        {isConnected ? (
          <Wifi className={`w-4 h-4 ${statusColor}`} />
        ) : (
          <WifiOff className={`w-4 h-4 ${statusColor}`} />
        )}
        <span className={`text-[0.625rem] font-[600] tracking-[0.06em] uppercase ${statusColor}`}>
          {statusLabel}
        </span>
      </div>
      <button
        onClick={onSettingsClick}
        className="flex flex-col items-center gap-1 py-2.5 text-white/70 hover:text-white border-l border-white/[0.08] transition-colors cursor-pointer"
      >
        <Settings className="w-4 h-4" />
        <span className="text-[0.625rem] font-[600] tracking-[0.06em] uppercase">Settings</span>
      </button>
    </nav>
  );
}
