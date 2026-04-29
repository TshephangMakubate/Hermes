import { Send, Eye, MessageSquare, Users, RotateCcw } from "lucide-react";
import { useStats } from "./stats-context";

export function MetricCards() {
  const { stats, openRate, replyRate, weeklyChange, resetStats, syncing } = useStats();

  const fmt = (n: number) => n.toLocaleString();
  const pctStr = (n: number) => (n > 0 ? `+${n}%` : n < 0 ? `${n}%` : "—");

  const hasData = stats.totalSent > 0 || stats.contactsLoaded > 0;

  const metrics = [
    {
      label: "Total Sent",
      value: fmt(stats.totalSent),
      icon: Send,
      sub: hasData
        ? `${pctStr(weeklyChange.sent)} this week`
        : "No emails sent yet",
    },
    {
      label: "Open Rate",
      value: stats.totalSent > 0 ? `${openRate.toFixed(1)}%` : "—",
      icon: Eye,
      sub: hasData
        ? `${fmt(stats.totalOpened)} of ${fmt(stats.totalSent)} opened`
        : "Send emails to track opens",
    },
    {
      label: "Replies",
      value: stats.totalSent > 0 ? fmt(stats.totalReplies) : "—",
      icon: MessageSquare,
      sub: hasData
        ? `${replyRate.toFixed(1)}% reply rate`
        : "Replies will appear here",
    },
    {
      label: "Contacts",
      value: fmt(stats.contactsLoaded),
      icon: Users,
      sub: stats.emailsQueued > 0
        ? `${fmt(stats.emailsQueued)} emails queued`
        : "Load a sheet to get started",
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((m) => (
          <div
            key={m.label}
            className="bg-[#0F172A] border border-white/[0.12] rounded-2xl p-6 flex flex-col gap-3 backdrop-blur-sm hover:border-white/[0.1] transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-white/80 text-[0.8125rem] font-[500] tracking-wide">{m.label}</span>
              <div className="w-8 h-8 rounded-lg bg-[#0EA5E9]/8 flex items-center justify-center group-hover:bg-[#0EA5E9]/12 transition-colors">
                <m.icon className="w-4 h-4 text-[#0EA5E9]/80" />
              </div>
            </div>
            <span
              className={`text-[2rem] font-[800] tracking-[-0.03em] leading-none ${
                m.value === "—" ? "text-white/10" : "text-white"
              }`}
            >
              {m.value}
            </span>
            <span className="text-white/65 text-[0.75rem] font-[400]">{m.sub}</span>
          </div>
        ))}
      </div>
      {hasData && (
        <div className="flex justify-end">
          <button
            onClick={resetStats}
            className="flex items-center gap-1.5 text-white/55 text-[0.6875rem] font-[400] hover:text-red-400/60 transition-colors cursor-pointer"
          >
            <RotateCcw className={`w-3 h-3 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing..." : "Reset stats"}
          </button>
        </div>
      )}
    </div>
  );
}
