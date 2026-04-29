import { useState, useEffect, useCallback } from "react";
import {
  Download,
  CheckCircle2,
  Clock,
  XCircle,
  Loader2,
  RefreshCw,
  ThumbsUp,
  Minus,
  ThumbsDown,
  Flame,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Sparkles,
} from "lucide-react";
import { useAuth } from "./auth-context";

export interface CampaignContact {
  id: string;
  name: string;
  email: string;
  company: string;
  subject: string;
  sentAt: string;
  status: "sent" | "replied" | "bounced";
  respondedAt: string | null;
  responseSpeed: number | null;
  enthusiasm: "hot" | "warm" | "neutral" | "cold" | null;
}

const enthusiasmConfig = {
  hot: { icon: Flame, label: "Hot", color: "text-red-400/80", bg: "bg-red-500/5", border: "border-red-500/15" },
  warm: { icon: ThumbsUp, label: "Warm", color: "text-amber-400/80", bg: "bg-amber-500/5", border: "border-amber-500/15" },
  neutral: { icon: Minus, label: "Neutral", color: "text-blue-400/80", bg: "bg-blue-500/5", border: "border-blue-500/15" },
  cold: { icon: ThumbsDown, label: "Cold", color: "text-slate-400/80", bg: "bg-slate-500/5", border: "border-slate-500/15" },
};

const statusConfig = {
  sent: { icon: Clock, label: "Awaiting", color: "text-amber-400/80", bg: "bg-amber-500/5" },
  replied: { icon: CheckCircle2, label: "Replied", color: "text-emerald-400/80", bg: "bg-emerald-500/5" },
  bounced: { icon: XCircle, label: "Bounced", color: "text-red-400/80", bg: "bg-red-500/5" },
};

export function CampaignTracker() {
  const { apiFetch, user } = useAuth();
  const [contacts, setContacts] = useState<CampaignContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<"sentAt" | "responseSpeed" | "enthusiasm">("sentAt");
  const [replyInputId, setReplyInputId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [suggestion, setSuggestion] = useState<{ enthusiasm: "hot" | "warm" | "neutral" | "cold"; reason: string } | null>(null);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiFetch("/data");
      const data = await res.json();
      setContacts(data.campaigns || []);
    } catch (err) {
      console.log("Failed to load campaigns:", err);
    }
    setLoading(false);
  }, [user, apiFetch]);

  useEffect(() => { load(); }, [load]);

  const markReplied = async (contact: CampaignContact, enthusiasm: "hot" | "warm" | "neutral" | "cold") => {
    setUpdatingId(contact.id);
    try {
      await apiFetch("/campaigns/respond", {
        method: "PUT",
        body: JSON.stringify({
          contactId: contact.id,
          respondedAt: new Date().toISOString(),
          enthusiasm,
        }),
      });
      await load();
    } catch (err) {
      console.log("Failed to mark response:", err);
    }
    setUpdatingId(null);
  };

  const analyzeReply = async () => {
    if (!replyText.trim()) return;
    setAnalyzing(true);
    setAnalyzeError(null);
    setSuggestion(null);
    try {
      const res = await apiFetch("/campaigns/analyze", {
        method: "POST",
        body: JSON.stringify({ replyText }),
      });
      const data = await res.json();
      if (data.error) {
        setAnalyzeError(data.error);
      } else {
        setSuggestion({ enthusiasm: data.enthusiasm, reason: data.reason });
      }
    } catch (err: any) {
      console.log("Analyze error:", err);
      setAnalyzeError("Failed to analyze reply");
    }
    setAnalyzing(false);
  };

  const openReplyInput = (contactId: string) => {
    setReplyInputId(contactId);
    setReplyText("");
    setSuggestion(null);
    setAnalyzeError(null);
  };

  const closeReplyInput = () => {
    setReplyInputId(null);
    setReplyText("");
    setSuggestion(null);
    setAnalyzeError(null);
  };

  const exportCSV = () => {
    const sorted = [...contacts].sort((a, b) => {
      if (sortBy === "responseSpeed") {
        if (a.responseSpeed === null && b.responseSpeed === null) return 0;
        if (a.responseSpeed === null) return 1;
        if (b.responseSpeed === null) return -1;
        return a.responseSpeed - b.responseSpeed;
      }
      if (sortBy === "enthusiasm") {
        const order = { hot: 0, warm: 1, neutral: 2, cold: 3 };
        const aVal = a.enthusiasm ? order[a.enthusiasm] : 99;
        const bVal = b.enthusiasm ? order[b.enthusiasm] : 99;
        return aVal - bVal;
      }
      return new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime();
    });

    const headers = [
      "Name", "Email", "Company", "Subject", "Sent At", "Status",
      "Responded At", "Response Time (hours)", "Enthusiasm",
    ];

    const rows = sorted.map((c) => [
      c.name, c.email, c.company, c.subject,
      c.sentAt ? new Date(c.sentAt).toLocaleString() : "",
      c.status,
      c.respondedAt ? new Date(c.respondedAt).toLocaleString() : "",
      c.responseSpeed !== null ? c.responseSpeed.toString() : "",
      c.enthusiasm || "",
    ]);

    const csv =
      [headers.join(","), ...rows.map((r) => r.map((cell) => `"${(cell || "").replace(/"/g, '""')}"`).join(","))].join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hermes-campaign-export-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!user) return null;

  const replied = contacts.filter((c) => c.status === "replied");
  const avgResponseTime =
    replied.length > 0
      ? (replied.reduce((sum, c) => sum + (c.responseSpeed || 0), 0) / replied.length).toFixed(1)
      : null;
  const hotCount = contacts.filter((c) => c.enthusiasm === "hot").length;
  const warmCount = contacts.filter((c) => c.enthusiasm === "warm").length;

  if (contacts.length === 0 && !loading) return null;

  const displayContacts = expanded ? contacts : contacts.slice(0, 5);

  return (
    <div className="bg-[#0F172A] border border-white/[0.12] rounded-2xl p-6 backdrop-blur-sm">
      {/* Header */}
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <div className="flex items-center gap-2.5">
          <BarChart3 className="w-5 h-5 text-[#0EA5E9]/80" />
          <h3 className="text-white text-[1.125rem] font-[700] tracking-[-0.02em]">Campaign Tracker</h3>
          <span className="text-[0.6875rem] font-[500] text-[#0EA5E9]/70 bg-[#0EA5E9]/5 border border-[#0EA5E9]/15 px-2.5 py-0.5 rounded-lg">
            {contacts.length} contacts
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-white/[0.12] bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] text-white/80 text-[0.75rem] font-[500] hover:border-white/[0.12] hover:text-white/70 transition-all cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            onClick={exportCSV}
            disabled={contacts.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-br from-[#0EA5E9]/30 to-[#0284C7]/20 backdrop-blur-xl border border-white/20 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] text-[0.75rem] font-[600] hover:shadow-[0_0_20px_rgba(14,165,233,0.25)] transition-all cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3 h-3" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Quick stats */}
      {contacts.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          <div className="bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] border border-white/[0.12] rounded-xl p-4">
            <p className="text-white/65 text-[0.6875rem] font-[500]">Response Rate</p>
            <p className="text-white text-[1.25rem] font-[800] tracking-[-0.02em]">
              {contacts.length > 0 ? ((replied.length / contacts.length) * 100).toFixed(0) : 0}%
            </p>
          </div>
          <div className="bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] border border-white/[0.12] rounded-xl p-4">
            <p className="text-white/65 text-[0.6875rem] font-[500]">Avg Response Time</p>
            <p className="text-white text-[1.25rem] font-[800] tracking-[-0.02em]">
              {avgResponseTime ? `${avgResponseTime}h` : "\u2014"}
            </p>
          </div>
          <div className="bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] border border-white/[0.12] rounded-xl p-4">
            <p className="text-white/65 text-[0.6875rem] font-[500]">Hot Leads</p>
            <p className="text-red-400/80 text-[1.25rem] font-[800]">{hotCount}</p>
          </div>
          <div className="bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] border border-white/[0.12] rounded-xl p-4">
            <p className="text-white/65 text-[0.6875rem] font-[500]">Warm Leads</p>
            <p className="text-amber-400/80 text-[1.25rem] font-[800]">{warmCount}</p>
          </div>
        </div>
      )}

      {/* Sort */}
      <div className="flex items-center gap-2 mb-4">
        <span className="text-white/60 text-[0.6875rem] font-[500]">Sort by:</span>
        {([
          { key: "sentAt", label: "Date Sent" },
          { key: "responseSpeed", label: "Fastest Reply" },
          { key: "enthusiasm", label: "Enthusiasm" },
        ] as const).map((s) => (
          <button
            key={s.key}
            onClick={() => setSortBy(s.key)}
            className={`px-2.5 py-1 rounded-lg text-[0.6875rem] font-[500] transition-all cursor-pointer ${
              sortBy === s.key
                ? "bg-[#0EA5E9]/8 text-[#0EA5E9]/80 border border-[#0EA5E9]/20"
                : "text-white/65 border border-white/[0.12] hover:border-white/[0.12]"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-10">
          <Loader2 className="w-5 h-5 text-[#0EA5E9]/60 animate-spin" />
        </div>
      ) : (
        <>
          {/* Contact list */}
          <div className="flex flex-col gap-2.5">
            {[...displayContacts]
              .sort((a, b) => {
                if (sortBy === "responseSpeed") {
                  if (a.responseSpeed === null && b.responseSpeed === null) return 0;
                  if (a.responseSpeed === null) return 1;
                  if (b.responseSpeed === null) return -1;
                  return a.responseSpeed - b.responseSpeed;
                }
                if (sortBy === "enthusiasm") {
                  const order = { hot: 0, warm: 1, neutral: 2, cold: 3 };
                  const aVal = a.enthusiasm ? order[a.enthusiasm] : 99;
                  const bVal = b.enthusiasm ? order[b.enthusiasm] : 99;
                  return aVal - bVal;
                }
                return new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime();
              })
              .map((c) => {
                const st = statusConfig[c.status];
                const StIcon = st.icon;
                return (
                  <div key={c.id} className="bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] border border-white/[0.12] rounded-xl p-4 hover:border-white/[0.1] transition-all">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#0EA5E9]/8 flex items-center justify-center text-[#0EA5E9]/80 text-[0.75rem] font-[700] shrink-0">
                          {c.name?.charAt(0) || "?"}
                        </div>
                        <div className="min-w-0">
                          <p className="text-white/90 text-[0.8125rem] font-[600] truncate">{c.name || c.email}</p>
                          <p className="text-white/65 text-[0.6875rem] font-[400] truncate">
                            {c.email} {c.company ? `\u00B7 ${c.company}` : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-[0.6875rem] font-[500] ${st.color} ${st.bg}`}>
                          <StIcon className="w-3 h-3" />
                          {st.label}
                        </span>
                        {c.enthusiasm && (() => {
                          const ec = enthusiasmConfig[c.enthusiasm];
                          const EIcon = ec.icon;
                          return (
                            <span className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-[0.6875rem] font-[500] ${ec.color} ${ec.bg} border ${ec.border}`}>
                              <EIcon className="w-3 h-3" />
                              {ec.label}
                            </span>
                          );
                        })()}
                        {c.responseSpeed !== null && (
                          <span className="text-white/70 text-[0.6875rem] font-[400]">
                            {c.responseSpeed < 1
                              ? `${Math.round(c.responseSpeed * 60)}m`
                              : c.responseSpeed < 24
                              ? `${c.responseSpeed}h`
                              : `${Math.round(c.responseSpeed / 24)}d`}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Mark as replied */}
                    {c.status === "sent" && (
                      <div className="mt-3 pt-3 border-t border-white/[0.04]">
                        {replyInputId === c.id ? (
                          <div className="flex flex-col gap-2.5">
                            <div className="flex items-center gap-2">
                              <Sparkles className="w-3.5 h-3.5 text-[#0EA5E9]/80" />
                              <span className="text-[#0EA5E9]/80 text-[0.6875rem] font-[600]">AI Reply Analysis</span>
                            </div>
                            <textarea
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              className="w-full h-20 px-3.5 py-2.5 rounded-xl border border-white/[0.12] bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] text-white text-[0.75rem] font-[400] resize-none placeholder:text-white/55 focus:border-[#0EA5E9]/25 focus:outline-none transition-colors"
                              placeholder="Paste the reply email text here and Claude will analyze the enthusiasm level..."
                            />
                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                onClick={analyzeReply}
                                disabled={analyzing || !replyText.trim()}
                                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[0.6875rem] font-[600] bg-gradient-to-br from-[#0EA5E9]/30 to-[#0284C7]/20 backdrop-blur-xl border border-white/20 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] hover:shadow-[0_0_12px_rgba(14,165,233,0.25)] transition-all cursor-pointer disabled:opacity-40"
                              >
                                {analyzing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                                {analyzing ? "Analyzing..." : "Analyze with Claude"}
                              </button>
                              <button
                                onClick={closeReplyInput}
                                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[0.6875rem] font-[500] text-white/70 border border-white/[0.12] hover:border-white/[0.12] hover:text-white/50 transition-all cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>

                            {suggestion && (
                              <div className="flex flex-col gap-2 p-3.5 rounded-xl bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] border border-white/[0.12]">
                                <div className="flex items-center gap-2">
                                  <span className="text-white/65 text-[0.6875rem] font-[500]">Claude suggests:</span>
                                  {(() => {
                                    const ec = enthusiasmConfig[suggestion.enthusiasm];
                                    const EIcon = ec.icon;
                                    return (
                                      <span className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-[0.6875rem] font-[600] ${ec.color} ${ec.bg} border ${ec.border}`}>
                                        <EIcon className="w-3 h-3" />
                                        {ec.label}
                                      </span>
                                    );
                                  })()}
                                </div>
                                <p className="text-white/75 text-[0.6875rem] font-[400] italic">{suggestion.reason}</p>
                                <div className="flex items-center gap-2 pt-1 flex-wrap">
                                  <button
                                    onClick={() => { markReplied(c, suggestion.enthusiasm); closeReplyInput(); }}
                                    disabled={updatingId === c.id}
                                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[0.6875rem] font-[600] bg-gradient-to-br from-[#0EA5E9]/30 to-[#0284C7]/20 backdrop-blur-xl border border-white/20 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] hover:shadow-[0_0_12px_rgba(14,165,233,0.25)] transition-all cursor-pointer disabled:opacity-40"
                                  >
                                    {updatingId === c.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                                    Accept &amp; Mark as {enthusiasmConfig[suggestion.enthusiasm].label}
                                  </button>
                                  <span className="text-white/60 text-[0.6875rem]">or override:</span>
                                  {(["hot", "warm", "neutral", "cold"] as const).filter(l => l !== suggestion.enthusiasm).map((level) => {
                                    const ec = enthusiasmConfig[level];
                                    const EIcon = ec.icon;
                                    return (
                                      <button
                                        key={level}
                                        onClick={() => { markReplied(c, level); closeReplyInput(); }}
                                        disabled={updatingId === c.id}
                                        className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[0.6875rem] font-[500] ${ec.color} ${ec.bg} border ${ec.border} hover:brightness-125 transition-all cursor-pointer disabled:opacity-40`}
                                      >
                                        <EIcon className="w-3 h-3" />
                                        {ec.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {analyzeError && (
                              <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/5 border border-red-500/15">
                                <XCircle className="w-3.5 h-3.5 text-red-400/80 shrink-0" />
                                <span className="text-red-400/80 text-[0.6875rem] font-[500]">{analyzeError}</span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              onClick={() => openReplyInput(c.id)}
                              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[0.6875rem] font-[600] bg-[#0EA5E9]/8 text-[#0EA5E9]/80 border border-[#0EA5E9]/15 hover:bg-[#0EA5E9]/12 transition-all cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3" />
                              Analyze Reply with AI
                            </button>
                            <span className="text-white/55 text-[0.6875rem]">or quick mark:</span>
                            {(["hot", "warm", "neutral", "cold"] as const).map((level) => {
                              const ec = enthusiasmConfig[level];
                              const EIcon = ec.icon;
                              return (
                                <button
                                  key={level}
                                  onClick={() => markReplied(c, level)}
                                  disabled={updatingId === c.id}
                                  className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[0.6875rem] font-[500] ${ec.color} ${ec.bg} border ${ec.border} hover:brightness-125 transition-all cursor-pointer disabled:opacity-40`}
                                >
                                  {updatingId === c.id ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <EIcon className="w-3 h-3" />
                                  )}
                                  {ec.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>

          {contacts.length > 5 && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="mt-3 text-[#0EA5E9]/70 text-[0.8125rem] font-[500] hover:text-[#0EA5E9] cursor-pointer flex items-center gap-1 transition-colors"
            >
              {expanded ? "Show less" : `Show ${contacts.length - 5} more`}
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}

          {/* Export hint */}
          <div className="mt-5 flex items-start gap-3 p-4 rounded-2xl bg-[#0EA5E9]/[0.03] border border-[#0EA5E9]/10">
            <Sparkles className="w-4 h-4 text-[#0EA5E9]/60 shrink-0 mt-0.5" />
            <div>
              <p className="text-[#0EA5E9]/70 text-[0.8125rem] font-[500]">Export to see who responded fastest</p>
              <p className="text-white/60 text-[0.75rem] font-[400]">
                The CSV export sorts contacts by response speed and enthusiasm level, so you can prioritize
                follow-ups and identify your warmest leads.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
