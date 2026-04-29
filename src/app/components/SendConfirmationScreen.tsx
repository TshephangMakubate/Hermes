import { useMemo } from "react";
import {
  CheckCircle2,
  XCircle,
  SkipForward,
  Download,
  RotateCcw,
  Send,
} from "lucide-react";
import { useCampaign, type InvestorStatus } from "./campaign-context";

const STATUS_STYLES: Record<string, { bg: string; text: string }> = {
  sent: { bg: "bg-blue-500/10", text: "text-blue-400" },
  failed: { bg: "bg-red-500/10", text: "text-red-400" },
  skipped: { bg: "bg-white/[0.06]", text: "text-white/70" },
  pending: { bg: "bg-white/[0.06]", text: "text-white/80" },
  approved: { bg: "bg-emerald-500/10", text: "text-emerald-400" },
  edited: { bg: "bg-amber-500/10", text: "text-amber-400" },
};

export function SendConfirmationScreen() {
  const { investors, resetCampaign } = useCampaign();

  const counts = useMemo(() => {
    const sent = investors.filter((i) => i.status === "sent").length;
    const failed = investors.filter((i) => i.status === "failed").length;
    const skipped = investors.filter(
      (i) => i.status === "skipped" || i.status === "pending"
    ).length;
    return { sent, failed, skipped };
  }, [investors]);

  const handleExportLog = () => {
    const headers = ["Name", "Firm", "Email", "Status", "Error", "Timestamp"];
    const rows = investors.map((inv) => [
      inv.name,
      inv.firm,
      inv.email,
      inv.status,
      inv.error || "",
      inv.sentAt || "",
    ]);
    const csvContent = [
      headers.join(","),
      ...rows.map((row) => row.map((cell) => `"${cell}"`).join(",")),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `hermes_campaign_log_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[880px] mx-auto w-full flex flex-col gap-6">
      {/* Header */}
      <div className="text-center">
        <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto mb-4">
          <Send className="w-7 h-7 text-emerald-400" />
        </div>
        <h2 className="text-white text-[1.375rem] font-[700] tracking-[-0.02em] mb-1">
          Campaign Complete
        </h2>
        <p className="text-white/75 text-[0.875rem] font-[400]">
          Here's a summary of your outreach campaign
        </p>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-[#0F172A] border border-white/[0.12] rounded-2xl p-5 backdrop-blur-sm text-center">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center mx-auto mb-3">
            <CheckCircle2 className="w-5 h-5 text-blue-400" />
          </div>
          <p className="text-white text-[1.75rem] font-[800] tracking-[-0.02em]">{counts.sent}</p>
          <p className="text-white/75 text-[0.8125rem] font-[400]">Sent</p>
        </div>
        <div className="bg-[#0F172A] border border-white/[0.12] rounded-2xl p-5 backdrop-blur-sm text-center">
          <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center mx-auto mb-3">
            <XCircle className="w-5 h-5 text-red-400" />
          </div>
          <p className="text-white text-[1.75rem] font-[800] tracking-[-0.02em]">{counts.failed}</p>
          <p className="text-white/75 text-[0.8125rem] font-[400]">Failed</p>
        </div>
        <div className="bg-[#0F172A] border border-white/[0.12] rounded-2xl p-5 backdrop-blur-sm text-center">
          <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/[0.12] flex items-center justify-center mx-auto mb-3">
            <SkipForward className="w-5 h-5 text-white/70" />
          </div>
          <p className="text-white text-[1.75rem] font-[800] tracking-[-0.02em]">{counts.skipped}</p>
          <p className="text-white/75 text-[0.8125rem] font-[400]">Skipped</p>
        </div>
      </div>

      {/* Log table */}
      <div className="bg-[#0F172A] border border-white/[0.12] rounded-2xl overflow-hidden backdrop-blur-sm">
        <div className="p-4 border-b border-white/[0.12]">
          <h3 className="text-white text-[0.9375rem] font-[600]">Send Log</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/[0.12]">
                {["Name", "Firm", "Email", "Status", "Error", "Timestamp"].map((h) => (
                  <th
                    key={h}
                    className="text-left px-4 py-3 text-white/70 text-[0.75rem] font-[500] uppercase tracking-[0.06em]"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {investors.map((inv) => {
                const st = STATUS_STYLES[inv.status] || STATUS_STYLES.pending;
                return (
                  <tr key={inv.id} className="border-b border-white/[0.04] last:border-0">
                    <td className="px-4 py-3 text-white text-[0.8125rem] font-[500]">{inv.name}</td>
                    <td className="px-4 py-3 text-white/50 text-[0.8125rem] font-[400]">{inv.firm}</td>
                    <td className="px-4 py-3 text-white/80 text-[0.8125rem] font-[400] font-mono">{inv.email}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[0.6875rem] font-[500] capitalize ${st.bg} ${st.text}`}>
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-red-400/70 text-[0.75rem] font-[400] max-w-[200px] truncate" title={inv.error || ""}>
                      {inv.error || "—"}
                    </td>
                    <td className="px-4 py-3 text-white/70 text-[0.75rem] font-[400]">
                      {inv.sentAt
                        ? new Date(inv.sentAt).toLocaleString("en-US", {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })
                        : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-center gap-3 flex-wrap">
        <button
          onClick={handleExportLog}
          className="flex items-center gap-2 px-5 py-3 rounded-xl border border-white/[0.15] bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] text-white/50 text-[0.875rem] font-[500] hover:bg-white/[0.05] hover:text-white/70 transition-all cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Export Log
        </button>
        <button
          onClick={resetCampaign}
          className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-br from-[#0EA5E9]/30 to-[#0284C7]/20 backdrop-blur-xl border border-white/20 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] text-[0.875rem] font-[600] hover:shadow-[0_0_32px_rgba(14,165,233,0.3)] transition-all cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          Start New Campaign
        </button>
      </div>
    </div>
  );
}