import { Settings, Wifi, WifiOff, Loader2 } from "lucide-react";
import { useSettings } from "./settings-context";

interface Props {
  onSettingsClick: () => void;
}

export function Navbar({ onSettingsClick }: Props) {
  const { isConnected, connectionHealth } = useSettings();

  return (
    <nav className="flex items-center justify-between px-4 sm:px-6 py-4 sm:py-5 border-b border-white/[0.12]">
      <div className="flex items-center gap-2.5 sm:gap-3">
        <div className="flex flex-col">
          <span className="text-white text-[0.9375rem] sm:text-[1.0625rem] font-[700] tracking-[-0.02em] leading-none">Hermes</span>
          <span className="text-white/65 text-[0.625rem] font-[400] tracking-[0.08em] uppercase mt-0.5 hidden sm:block">Automated Email Outreach Machine</span>
        </div>
      </div>
      <div className="flex items-center gap-2.5">
        {/* Connection status */}
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[0.6875rem] font-[500] border backdrop-blur-sm ${
            connectionHealth === "checking"
              ? "text-amber-400/80 bg-amber-500/5 border-amber-500/15"
              : isConnected
              ? connectionHealth === "unhealthy"
                ? "text-amber-400/80 bg-amber-500/5 border-amber-500/15"
                : "text-emerald-400/80 bg-emerald-500/5 border-emerald-500/15"
              : connectionHealth === "unhealthy"
              ? "text-red-400/80 bg-red-500/5 border-red-500/15"
              : "text-white/70 bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] border-white/[0.12]"
          }`}
        >
          {connectionHealth === "checking" ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : isConnected ? (
            <Wifi className="w-3 h-3" />
          ) : (
            <WifiOff className="w-3 h-3" />
          )}
          <span className="hidden sm:inline">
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

        {/* Settings button */}
        <button
          onClick={onSettingsClick}
          className="w-9 h-9 rounded-xl border border-white/[0.12] bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] flex items-center justify-center text-white/70 hover:text-white/70 hover:border-white/[0.12] hover:bg-white/[0.06] transition-all cursor-pointer"
        >
          <Settings className="w-[1.0625rem] h-[1.0625rem]" />
        </button>
      </div>
    </nav>
  );
}