import { Settings, Wifi, WifiOff, Loader2 } from "lucide-react";
import { useSettings } from "./settings-context";
import { useCampaign } from "./campaign-context";

interface Props {
  onSettingsClick: () => void;
}

const STEPS = [
  { key: "setup", label: "Setup", num: 1 },
  { key: "preview", label: "Preview", num: 2 },
  { key: "confirmation", label: "Results", num: 3 },
] as const;

export function Sidebar({ onSettingsClick }: Props) {
  const { isConnected, connectionHealth } = useSettings();
  const { screen } = useCampaign();

  return (
    <aside className="hidden lg:flex w-[220px] shrink-0 border-r border-white/[0.12] flex-col h-screen sticky top-0 px-5 py-6">
      <div className="mb-10">
        <span className="block text-white text-[1.0625rem] font-[700] tracking-[-0.02em] leading-none">
          Hermes
        </span>
        <span className="block text-white/65 text-[0.625rem] font-[400] tracking-[0.08em] uppercase mt-1.5">
          Email Outreach
        </span>
      </div>

      <nav className="flex flex-col gap-1">
        {STEPS.map((step, i) => {
          const isActive = screen === step.key;
          const isPast =
            (step.key === "setup" && (screen === "preview" || screen === "confirmation")) ||
            (step.key === "preview" && screen === "confirmation");
          return (
            <div key={step.key} className="flex items-center gap-3 py-2.5">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center text-[0.75rem] font-[700] transition-all shrink-0 ${
                  isActive
                    ? "bg-[#0EA5E9] text-white shadow-[0_0_16px_rgba(14,165,233,0.3)]"
                    : isPast
                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/20"
                    : "bg-white/[0.04] text-white/55 border border-white/[0.12]"
                }`}
              >
                {isPast ? "✓" : step.num}
              </div>
              <span
                className={`text-[0.875rem] font-[500] ${
                  isActive ? "text-white" : isPast ? "text-emerald-400/70" : "text-white/55"
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-2.5">
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[0.6875rem] font-[500] border backdrop-blur-sm w-fit ${
            connectionHealth === "checking"
              ? "text-amber-400/80 bg-amber-500/5 border-amber-500/15"
              : isConnected
              ? connectionHealth === "unhealthy"
                ? "text-amber-400/80 bg-amber-500/5 border-amber-500/15"
                : "text-emerald-400/80 bg-emerald-500/5 border-emerald-500/15"
              : connectionHealth === "unhealthy"
              ? "text-red-400/80 bg-red-500/5 border-red-500/15"
              : "text-white/70 bg-white/[0.08] border-white/[0.12]"
          }`}
        >
          {connectionHealth === "checking" ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : isConnected ? (
            <Wifi className="w-3 h-3" />
          ) : (
            <WifiOff className="w-3 h-3" />
          )}
          <span>
            {connectionHealth === "checking"
              ? "Checking"
              : isConnected
              ? connectionHealth === "unhealthy"
                ? "Reconnecting"
                : "Connected"
              : connectionHealth === "unhealthy"
              ? "Offline"
              : "Demo"}
          </span>
        </div>
        <button
          onClick={onSettingsClick}
          className="flex items-center gap-2 px-3 py-2 rounded-xl border border-white/[0.12] bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] text-white/70 hover:text-white text-[0.8125rem] font-[500] transition-all cursor-pointer"
        >
          <Settings className="w-4 h-4" />
          Settings
        </button>
        <p className="text-white/55 text-[0.6875rem] font-[400] tracking-[0.04em] pt-3 border-t border-white/[0.08]">
          Developed by <span className="text-white/65 font-[500]">Tshephang Makubate</span>
        </p>
      </div>
    </aside>
  );
}
