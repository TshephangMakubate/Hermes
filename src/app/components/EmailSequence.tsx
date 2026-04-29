import { useState, useEffect, useCallback } from "react";
import {
  Mail,
  CheckCircle2,
  Clock,
  XCircle,
  Loader2,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Flame,
  ThumbsUp,
  Minus,
  ThumbsDown,
  Search,
  ArrowUpDown,
  Sparkles,
  Send,
  X,
} from "lucide-react";
import { useAuth } from "./auth-context";
import { type CampaignContact } from "./CampaignTracker";

const statusConfig = {
  sent: { icon: Clock, label: "Sent", color: "text-amber-400/80", bg: "bg-amber-500/5", border: "border-amber-500/15" },
  replied: { icon: CheckCircle2, label: "Replied", color: "text-emerald-400/80", bg: "bg-emerald-500/5", border: "border-emerald-500/15" },
  bounced: { icon: XCircle, label: "Bounced", color: "text-red-400/80", bg: "bg-red-500/5", border: "border-red-500/15" },
};

const enthusiasmConfig = {
  hot: { icon: Flame, label: "Hot", color: "text-red-400/80", bg: "bg-red-500/5", border: "border-red-500/15" },
  warm: { icon: ThumbsUp, label: "Warm", color: "text-amber-400/80", bg: "bg-amber-500/5", border: "border-amber-500/15" },
  neutral: { icon: Minus, label: "Neutral", color: "text-blue-400/80", bg: "bg-blue-500/5", border: "border-blue-500/15" },
  cold: { icon: ThumbsDown, label: "Cold", color: "text-slate-400/80", bg: "bg-slate-500/5", border: "border-slate-500/15" },
};

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function EmailSequence() {
  const { apiFetch, user } = useAuth();
  const [contacts, setContacts] = useState<CampaignContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sortAsc, setSortAsc] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [askClaudeId, setAskClaudeId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<Record<string, { role: "user" | "ai"; text: string }[]>>({});
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiFetch("/data");
      const data = await res.json();
      setContacts(data.campaigns || []);
    } catch (err) {
      console.log("Failed to load email history:", err);
    }
    setLoading(false);
  }, [user, apiFetch]);

  useEffect(() => { load(); }, [load]);

  const handleChatSend = (contactId: string, contact: CampaignContact) => {
    if (!chatInput.trim()) return;
    const userMsg = chatInput.trim();
    setChatInput("");
    setChatMessages((prev) => ({
      ...prev,
      [contactId]: [...(prev[contactId] || []), { role: "user", text: userMsg }],
    }));
    setChatLoading(true);
    setTimeout(() => {
      const name = contact.name || "this contact";
      const responses = [
        `I've revised the email for ${name}. The tone is now more ${userMsg.includes("casual") ? "conversational and friendly" : userMsg.includes("formal") ? "professional and polished" : "aligned with your feedback"}. The subject line and CTA have been adjusted accordingly. Want me to apply this to the next scheduled follow-up?`,
        `Great suggestion! I've updated the copy for ${name}'s upcoming emails. The new version ${userMsg.includes("short") ? "is more concise — down to 3 sentences" : "incorporates your changes"} while keeping the personalization around ${contact.company ? contact.company + "'s" : "their"} background. Should I show you a preview?`,
        `Done — I've adjusted the email sequence for ${name}. ${contact.enthusiasm === "cold" ? "Since they're a cold lead, I've made the approach softer and more value-driven." : contact.enthusiasm === "hot" ? "Given their high engagement, I've made the ask more direct." : "I've balanced the tone based on their engagement level."} Let me know if you'd like further tweaks.`,
      ];
      setChatMessages((prev) => ({
        ...prev,
        [contactId]: [
          ...(prev[contactId] || []),
          { role: "ai", text: responses[Math.floor(Math.random() * responses.length)] },
        ],
      }));
      setChatLoading(false);
    }, 1000);
  };

  const toggleAskClaude = (id: string) => {
    if (askClaudeId === id) {
      setAskClaudeId(null);
    } else {
      setAskClaudeId(id);
      setChatInput("");
      if (!chatMessages[id]) {
        setChatMessages((prev) => ({
          ...prev,
          [id]: [{ role: "ai", text: "I can help you adjust the emails for this contact. Tell me what you'd like to change — tone, length, subject line, CTA, personalization, or anything else." }],
        }));
      }
    }
  };

  if (!user) return null;

  const filtered = contacts
    .filter((c) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return c.name?.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      const diff = new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime();
      return sortAsc ? diff : -diff;
    });

  const displayed = showAll ? filtered : filtered.slice(0, 20);

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="bg-[#0F172A] border border-white/[0.12] rounded-2xl p-6 backdrop-blur-sm">
        <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
          <div className="flex items-center gap-2.5">
            <Mail className="w-5 h-5 text-[#0EA5E9]/80" />
            <h3 className="text-white text-[1.125rem] font-[700] tracking-[-0.02em]">Email History</h3>
            <span className="text-[0.6875rem] font-[500] text-[#0EA5E9]/70 bg-[#0EA5E9]/5 border border-[#0EA5E9]/15 px-2.5 py-0.5 rounded-lg">
              {contacts.length} emails
            </span>
          </div>
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-white/[0.12] bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] text-white/80 text-[0.75rem] font-[500] hover:border-white/[0.12] hover:text-white/70 transition-all cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {/* Search & sort */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/60" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or email..."
              className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-white/[0.12] bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] text-white text-[0.8125rem] font-[400] placeholder:text-white/60 focus:border-[#0EA5E9]/30 focus:outline-none transition-all"
            />
          </div>
          <button
            onClick={() => setSortAsc(!sortAsc)}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/[0.12] bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] text-white/80 text-[0.75rem] font-[500] hover:border-white/[0.12] hover:text-white/70 transition-all cursor-pointer shrink-0"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            {sortAsc ? "Oldest first" : "Newest first"}
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-5 h-5 text-[#0EA5E9]/60 animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-[#0F172A] border border-white/[0.12] rounded-2xl p-10 text-center backdrop-blur-sm">
          <Mail className="w-8 h-8 text-white/10 mx-auto mb-3" />
          <p className="text-white/50 text-[0.875rem] font-[500]">
            {contacts.length === 0 ? "No emails sent yet" : "No contacts match your search"}
          </p>
          <p className="text-white/60 text-[0.75rem] font-[400] mt-1">
            {contacts.length === 0
              ? "Upload contacts and send emails to see your history here"
              : "Try a different name or email"}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {displayed.map((c) => {
            const st = statusConfig[c.status];
            const StIcon = st.icon;
            return (
              <div
                key={c.id}
                className="bg-[#0F172A] border border-white/[0.12] rounded-2xl p-5 hover:border-white/[0.1] transition-all backdrop-blur-sm"
              >
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-xl bg-[#0EA5E9]/8 flex items-center justify-center text-[#0EA5E9]/80 text-[0.75rem] font-[700] shrink-0">
                      {c.name?.charAt(0)?.toUpperCase() || "?"}
                    </div>
                    <div className="min-w-0">
                      <p className="text-white/90 text-[0.8125rem] font-[600] truncate">
                        {c.name || "Unknown"}
                        {c.company && (
                          <span className="text-white/65 font-[400] ml-1.5">· {c.company}</span>
                        )}
                      </p>
                      <p className="text-white/65 text-[0.6875rem] font-[400] truncate">{c.email}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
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
                    <span className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-[0.6875rem] font-[500] ${st.color} ${st.bg} border ${st.border}`}>
                      <StIcon className="w-3 h-3" />
                      {st.label}
                    </span>
                  </div>
                </div>

                {/* Subject & date */}
                <div className="mt-2.5 ml-12">
                  <p className="text-white/60 text-[0.8125rem] font-[500] truncate">{c.subject || "No subject"}</p>
                  <p className="text-white/55 text-[0.6875rem] font-[400] mt-0.5">{formatDate(c.sentAt)}</p>
                  {c.status === "replied" && c.respondedAt && (
                    <p className="text-white/65 text-[0.6875rem] font-[400] mt-0.5">
                      Replied {formatDate(c.respondedAt)}
                      {c.responseSpeed !== null && (
                        <span className="text-white/80 ml-1.5">
                          ({c.responseSpeed < 1
                            ? `${Math.round(c.responseSpeed * 60)}m`
                            : c.responseSpeed < 24
                            ? `${c.responseSpeed}h`
                            : `${Math.round(c.responseSpeed / 24)}d`})
                        </span>
                      )}
                    </p>
                  )}
                </div>

                {/* Chat with Claude */}
                {askClaudeId === c.id && (
                  <div className="mt-4 ml-12 bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] border border-white/[0.12] rounded-2xl overflow-hidden">
                    {/* Chat header */}
                    <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.12]">
                      <div className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#0EA5E9]/80" />
                        <span className="text-[#0EA5E9]/80 text-[0.75rem] font-[600]">Ask Claude</span>
                        <span className="text-white/60 text-[0.6875rem] font-[400]">· Editing emails for {c.name || c.email}</span>
                      </div>
                      <button onClick={() => setAskClaudeId(null)} className="text-white/60 hover:text-white/50 transition-colors cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Messages */}
                    <div className="px-4 py-3 flex flex-col gap-2.5 max-h-[240px] overflow-y-auto">
                      {chatMessages[c.id]?.map((msg, index) => (
                        <div key={index} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                          <div className={`max-w-[85%] px-3.5 py-2.5 rounded-xl text-[0.8125rem] font-[400] leading-relaxed ${
                            msg.role === "ai"
                              ? "bg-[#0F172A] border border-white/[0.12] text-white/60"
                              : "bg-[#0EA5E9] text-white"
                          }`}>
                            {msg.role === "ai" && (
                              <div className="flex items-center gap-1 mb-1">
                                <Sparkles className="w-2.5 h-2.5 text-[#0EA5E9]/70" />
                                <span className="text-[#0EA5E9]/70 text-[0.625rem] font-[600]">Claude</span>
                              </div>
                            )}
                            {msg.text}
                          </div>
                        </div>
                      ))}
                      {chatLoading && (
                        <div className="flex justify-start">
                          <div className="bg-[#0F172A] border border-white/[0.12] px-3.5 py-2.5 rounded-xl flex items-center gap-2">
                            <Loader2 className="w-3 h-3 text-[#0EA5E9]/60 animate-spin" />
                            <span className="text-white/65 text-[0.75rem]">Thinking...</span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Input */}
                    <div className="px-4 py-3 border-t border-white/[0.12]">
                      <div className="flex items-center gap-2 bg-[#0F172A] border border-white/[0.12] rounded-xl px-3.5 py-2 focus-within:border-[#0EA5E9]/25 transition-all">
                        <input
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleChatSend(c.id, c)}
                          placeholder="e.g. make it shorter, change the CTA..."
                          className="flex-1 bg-transparent text-white text-[0.8125rem] font-[400] placeholder:text-white/55 outline-none"
                        />
                        <button
                          onClick={() => handleChatSend(c.id, c)}
                          disabled={chatLoading}
                          className="w-7 h-7 rounded-lg bg-[#0EA5E9] flex items-center justify-center hover:shadow-[0_0_12px_rgba(14,165,233,0.25)] transition-all cursor-pointer shrink-0 disabled:opacity-50"
                        >
                          <Send className="w-3 h-3 text-white" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                {/* Ask Claude button */}
                <div className="mt-3 ml-12">
                  <button
                    onClick={() => toggleAskClaude(c.id)}
                    className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[0.75rem] font-[500] transition-all cursor-pointer ${
                      askClaudeId === c.id
                        ? "bg-[#0EA5E9]/8 border border-[#0EA5E9]/20 text-[#0EA5E9]/80"
                        : "border border-white/[0.12] text-white/65 hover:border-[#0EA5E9]/20 hover:text-[#0EA5E9]/70"
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    {askClaudeId === c.id ? "Close Chat" : "Ask Claude"}
                  </button>
                </div>
              </div>
            );
          })}

          {filtered.length > 20 && !showAll && (
            <button
              onClick={() => setShowAll(true)}
              className="text-[#0EA5E9]/70 text-[0.8125rem] font-[500] hover:text-[#0EA5E9] cursor-pointer flex items-center gap-1 justify-center py-3 transition-colors"
            >
              Show {filtered.length - 20} more
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          )}
          {showAll && filtered.length > 20 && (
            <button
              onClick={() => setShowAll(false)}
              className="text-[#0EA5E9]/70 text-[0.8125rem] font-[500] hover:text-[#0EA5E9] cursor-pointer flex items-center gap-1 justify-center py-3 transition-colors"
            >
              Show less
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
