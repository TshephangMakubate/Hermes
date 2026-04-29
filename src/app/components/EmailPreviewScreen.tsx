import { useState, useRef, useEffect } from "react";
import {
  RefreshCw,
  Check,
  Trash2,
  Send,
  Search,
  ArrowLeft,
  Loader2,
  ChevronRight,
} from "lucide-react";
import { useCampaign, type InvestorStatus, type Investor } from "./campaign-context";
import { useSettings } from "./settings-context";
import { useAuth } from "./auth-context";
import { useStats } from "./stats-context";

const STATUS_STYLES: Record<InvestorStatus, { bg: string; text: string; label: string }> = {
  pending: { bg: "bg-white/[0.06]", text: "text-white/80", label: "Pending" },
  approved: { bg: "bg-emerald-500/10", text: "text-emerald-400", label: "Approved" },
  edited: { bg: "bg-amber-500/10", text: "text-amber-400", label: "Edited" },
  sent: { bg: "bg-blue-500/10", text: "text-blue-400", label: "Sent" },
  failed: { bg: "bg-red-500/10", text: "text-red-400", label: "Failed" },
  skipped: { bg: "bg-white/[0.06]", text: "text-white/65", label: "Skipped" },
};

function StatusBadge({ status }: { status: InvestorStatus }) {
  const s = STATUS_STYLES[status];
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[0.6875rem] font-[500] ${s.bg} ${s.text}`}>
      {s.label}
    </span>
  );
}

export function EmailPreviewScreen() {
  const {
    investors,
    updateInvestor,
    selectedId,
    setSelectedId,
    setScreen,
    setInvestors,
    setup,
  } = useCampaign();
  const { settings, isConnected } = useSettings();
  const { apiFetch } = useAuth();
  const { recordSent } = useStats();
  const [search, setSearch] = useState("");
  const [regenerating, setRegenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [mobileShowEmail, setMobileShowEmail] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [regenPrompt, setRegenPrompt] = useState("");
  const [showRegenInput, setShowRegenInput] = useState(false);

  const filtered = investors.filter(
    (inv) =>
      inv.name.toLowerCase().includes(search.toLowerCase()) ||
      inv.firm.toLowerCase().includes(search.toLowerCase())
  );

  const selected = investors.find((inv) => inv.id === selectedId) || null;
  const approvedCount = investors.filter((inv) => inv.status === "approved" || inv.status === "edited").length;
  const totalCount = investors.length;

  // Auto-resize body textarea
  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.style.height = "auto";
      bodyRef.current.style.height = bodyRef.current.scrollHeight + "px";
    }
  }, [selected?.body]);

  const handleRegenerate = async () => {
    if (!selected) return;
    setRegenerating(true);

    // If Claude API key is available, use Claude for regeneration
    if (settings.claudeApiKey) {
      try {
        const customInstruction = regenPrompt.trim()
          ? `\n\nADDITIONAL INSTRUCTION FROM USER: ${regenPrompt.trim()}`
          : "";
        const res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": settings.claudeApiKey,
            "anthropic-version": "2023-06-01",
            "anthropic-dangerous-direct-browser-access": "true",
          },
          body: JSON.stringify({
            model: "claude-sonnet-4-6",
            max_tokens: 1024,
            messages: [
              {
                role: "user",
                content: `Write a cold investor outreach email. Keep it concise (under 150 words). Use plain text with newlines — NO HTML tags. Sign off as "Best,\n${settings.companyName ? `${settings.senderName || "Hermes"}\n${settings.companyName}` : settings.senderName || "Hermes"}" — do NOT use placeholder text like "[Your Name]". The sign-off MUST start with "Best," on its own line.

Investor: ${selected.name} at ${selected.firm}
Focus: ${selected.investmentFocus}
Portfolio: ${selected.knownPortfolio}
Why good fit: ${selected.whyGoodFit}

Our company: ${setup.companyDescription}

Tone: ${setup.tone}${customInstruction}

Return ONLY a JSON object: {"subject": "...", "body": "..."}`,
              },
            ],
          }),
        });
        const data = await res.json();
        const text = data.content?.[0]?.text || "";
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          updateInvestor(selected.id, {
            subject: parsed.subject || selected.subject,
            body: parsed.body || selected.body,
            status: "pending",
          });
        }
      } catch (err) {
        console.log("Claude regeneration failed:", err);
      }
    } else {
      // Simple regeneration without Claude
      await new Promise((r) => setTimeout(r, 800));
      const firstName = selected.name.split(" ")[0];
      updateInvestor(selected.id, {
        subject: `${selected.firm} x Our Vision — Let's Connect`,
        body: `Hi ${firstName},\n\nI came across ${selected.firm}'s work in ${selected.investmentFocus} and was impressed by your portfolio companies like ${selected.knownPortfolio}.\n\n${setup.companyDescription}\n\n${selected.whyGoodFit ? `I see a natural fit: ${selected.whyGoodFit}.` : ""}\n\nWould you be open to a 15-minute call to explore potential alignment?\n\nBest,\n${settings.senderName || "Hermes"}${settings.companyName ? `\n${settings.companyName}` : ""}`,
        status: "pending",
      });
    }
    setRegenerating(false);
    setShowRegenInput(false);
    setRegenPrompt("");
  };

  const handleApprove = () => {
    if (!selected) return;
    updateInvestor(selected.id, { status: "approved" });
    // Auto-advance to next pending
    const nextPending = investors.find((inv) => inv.id !== selected.id && inv.status === "pending");
    if (nextPending) {
      setSelectedId(nextPending.id);
    }
  };

  const handleDiscard = () => {
    if (!selected) return;
    updateInvestor(selected.id, { status: "skipped" });
    const nextPending = investors.find((inv) => inv.id !== selected.id && inv.status === "pending");
    if (nextPending) {
      setSelectedId(nextPending.id);
    }
  };

  const handleBodyChange = (value: string) => {
    if (!selected) return;
    updateInvestor(selected.id, {
      body: value,
      status: selected.status === "approved" || selected.status === "pending" ? "edited" : selected.status,
    });
  };

  const handleSubjectChange = (value: string) => {
    if (!selected) return;
    updateInvestor(selected.id, {
      subject: value,
      status: selected.status === "approved" || selected.status === "pending" ? "edited" : selected.status,
    });
  };

  const handleSendApproved = async () => {
    const toSend = investors.filter((inv) => inv.status === "approved" || inv.status === "edited");
    if (toSend.length === 0) return;
    setSending(true);

    for (const inv of toSend) {
      try {
        if (isConnected && settings.scriptUrl) {
          const res = await apiFetch("/proxy/apps-script", {
            method: "POST",
            body: JSON.stringify({
              scriptUrl: settings.scriptUrl,
              action: "sendEmails",
              payload: {
                action: "sendEmails",
                emails: [
                  {
                    to: inv.email,
                    subject: inv.subject,
                    body: inv.body.replace(/\n/g, "<br>"),
                  },
                ],
                senderName: settings.senderName || "Hermes",
              },
            }),
          });
          const data = await res.json();
          console.log("Apps Script response for", inv.email, JSON.stringify(data));
          // Check top-level error OR individual result failure
          const resultErr = data.results?.[0]?.status === "failed" ? data.results[0].error : null;
          if (data.error || resultErr) {
            updateInvestor(inv.id, { status: "failed", error: data.error || resultErr || "Send failed", sentAt: new Date().toISOString() });
          } else if (data.results?.[0]?.status === "sent" || data.sent > 0) {
            updateInvestor(inv.id, { status: "sent", sentAt: new Date().toISOString() });
          } else {
            updateInvestor(inv.id, { status: "failed", error: `Unexpected response: ${JSON.stringify(data).slice(0, 200)}`, sentAt: new Date().toISOString() });
          }
        } else {
          // Demo mode — simulate
          await new Promise((r) => setTimeout(r, 300));
          const success = Math.random() > 0.1;
          updateInvestor(inv.id, {
            status: success ? "sent" : "failed",
            error: success ? undefined : "Simulated failure",
            sentAt: new Date().toISOString(),
          });
        }
      } catch (err: any) {
        updateInvestor(inv.id, { status: "failed", error: err.message, sentAt: new Date().toISOString() });
      }
    }

    // Record stats
    const sentCount = toSend.filter((inv) => {
      const updated = investors.find((i) => i.id === inv.id);
      return updated?.status === "sent";
    }).length;
    if (sentCount > 0) recordSent(sentCount);

    setSending(false);
    setScreen("confirmation");
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Top bar */}
      <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
        <button
          onClick={() => setScreen("setup")}
          className="flex items-center gap-2 text-white/80 text-[0.8125rem] font-[500] hover:text-white/70 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Setup
        </button>
        <div className="relative flex-1 max-w-[280px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/60" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search investors..."
            className="w-full bg-white/[0.06] border border-white/[0.12] rounded-xl pl-9 pr-3 py-2 text-white text-[0.8125rem] font-[400] placeholder:text-white/60 outline-none focus:border-[#0EA5E9]/30 transition-all"
          />
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-0">
        {/* Left sidebar — investor list */}
        <div className={`lg:w-[320px] shrink-0 flex flex-col bg-[#0F172A] border border-white/[0.12] rounded-2xl overflow-hidden backdrop-blur-sm ${mobileShowEmail ? "hidden lg:flex" : "flex"}`}>
          <div className="p-3 border-b border-white/[0.12]">
            <p className="text-white/70 text-[0.75rem] font-[500]">
              {filtered.length} investor{filtered.length !== 1 ? "s" : ""}
            </p>
          </div>
          <div className="flex-1 overflow-y-auto min-h-0 max-h-[calc(100vh-380px)]">
            {filtered.map((inv) => (
              <button
                key={inv.id}
                onClick={() => {
                  setSelectedId(inv.id);
                  setMobileShowEmail(true);
                }}
                className={`w-full text-left px-4 py-3.5 border-b border-white/[0.04] transition-all cursor-pointer ${
                  selectedId === inv.id
                    ? "bg-[#0EA5E9]/5 border-l-2 border-l-[#0EA5E9]"
                    : "hover:bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-white text-[0.8125rem] font-[600] truncate">{inv.name}</p>
                    <p className="text-white/70 text-[0.75rem] font-[400] truncate">{inv.firm}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <StatusBadge status={inv.status} />
                    <ChevronRight className="w-3.5 h-3.5 text-white/55 lg:hidden" />
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right panel — email preview */}
        <div className={`flex-1 flex flex-col bg-[#0F172A] border border-white/[0.12] rounded-2xl overflow-hidden backdrop-blur-sm ${!mobileShowEmail && selectedId ? "hidden lg:flex" : mobileShowEmail ? "flex" : "hidden lg:flex"}`}>
          {selected ? (
            <>
              {/* Mobile back */}
              <div className="lg:hidden p-3 border-b border-white/[0.12]">
                <button
                  onClick={() => setMobileShowEmail(false)}
                  className="flex items-center gap-1.5 text-white/80 text-[0.8125rem] font-[500] hover:text-white/70 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to list
                </button>
              </div>

              {/* Toolbar */}
              <div className="flex items-center gap-2 p-4 border-b border-white/[0.12] flex-wrap">
                <div className="flex-1 min-w-0">
                  <p className="text-white text-[0.9375rem] font-[600] truncate">{selected.name}</p>
                  <p className="text-white/70 text-[0.75rem] font-[400] truncate">
                    {selected.firm} · {selected.email}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      if (settings.claudeApiKey) {
                        setShowRegenInput(!showRegenInput);
                      } else {
                        handleRegenerate();
                      }
                    }}
                    disabled={regenerating}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/[0.15] bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] text-white/50 text-[0.8125rem] font-[500] hover:bg-white/[0.05] hover:text-white/70 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {regenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                    Regenerate
                  </button>
                  <button
                    onClick={handleApprove}
                    disabled={selected.status === "sent"}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[0.8125rem] font-[500] hover:bg-emerald-500/15 transition-all cursor-pointer disabled:opacity-30"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Approve
                  </button>
                  <button
                    onClick={handleDiscard}
                    disabled={selected.status === "sent"}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-500/5 border border-red-500/15 text-red-400/70 text-[0.8125rem] font-[500] hover:bg-red-500/10 hover:text-red-400 transition-all cursor-pointer disabled:opacity-30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Discard
                  </button>
                </div>
              </div>

              {/* Email content */}
              <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4 min-h-0 max-h-[calc(100vh-440px)]">
                {/* Regeneration prompt input */}
                {showRegenInput && settings.claudeApiKey && (
                  <div className="flex flex-col gap-2 p-3 bg-[#0EA5E9]/5 border border-[#0EA5E9]/15 rounded-xl">
                    <label className="text-white/50 text-[0.75rem] font-[500]">
                      What would you like Claude to focus on?
                    </label>
                    <textarea
                      value={regenPrompt}
                      onChange={(e) => setRegenPrompt(e.target.value)}
                      placeholder='e.g. "Make it shorter and more casual" or "Focus on our AI capabilities and mention their Series B fund"'
                      className="w-full bg-white/[0.06] border border-white/[0.12] rounded-lg px-3 py-2 text-white text-[0.8125rem] font-[400] placeholder:text-white/60 outline-none focus:border-[#0EA5E9]/30 transition-all resize-none"
                      rows={2}
                    />
                    <div className="flex items-center gap-2 justify-end">
                      <button
                        onClick={() => { setShowRegenInput(false); setRegenPrompt(""); }}
                        className="px-3 py-1.5 rounded-lg text-white/80 text-[0.75rem] font-[500] hover:text-white/60 transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleRegenerate}
                        disabled={regenerating}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0EA5E9]/15 border border-[#0EA5E9]/25 text-[#0EA5E9] text-[0.75rem] font-[600] hover:bg-[#0EA5E9]/25 transition-all cursor-pointer disabled:opacity-50"
                      >
                        {regenerating ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                        {regenPrompt.trim() ? "Regenerate with Instructions" : "Regenerate Default"}
                      </button>
                    </div>
                  </div>
                )}
                <div>
                  <label className="text-white/70 text-[0.6875rem] font-[500] uppercase tracking-[0.08em] mb-1.5 block">
                    Subject
                  </label>
                  <input
                    value={selected.subject}
                    onChange={(e) => handleSubjectChange(e.target.value)}
                    disabled={selected.status === "sent"}
                    className="w-full bg-white/[0.06] border border-white/[0.12] rounded-xl px-4 py-3 text-white text-[0.875rem] font-[500] outline-none focus:border-[#0EA5E9]/30 transition-all disabled:opacity-50"
                  />
                </div>
                <div className="flex-1">
                  <label className="text-white/70 text-[0.6875rem] font-[500] uppercase tracking-[0.08em] mb-1.5 block">
                    Body
                  </label>
                  <textarea
                    ref={bodyRef}
                    value={selected.body}
                    onChange={(e) => handleBodyChange(e.target.value)}
                    disabled={selected.status === "sent"}
                    className="w-full min-h-[200px] bg-white/[0.06] border border-white/[0.12] rounded-xl px-4 py-3 text-white/80 text-[0.875rem] font-[400] leading-relaxed outline-none focus:border-[#0EA5E9]/30 transition-all resize-none disabled:opacity-50"
                  />
                </div>

                {/* Status indicator */}
                <div className="flex items-center gap-2">
                  <StatusBadge status={selected.status} />
                  {selected.status === "edited" && (
                    <span className="text-white/60 text-[0.75rem]">Changes will be saved when approved</span>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-white/60 text-[0.875rem]">Select an investor to preview their email</p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom bar */}
      <div className="mt-4 flex items-center justify-between sm:flex-row flex-col p-4 bg-[#0F172A] border border-white/[0.12] rounded-2xl backdrop-blur-sm flex-wrap gap-3">
        <p className="text-white/80 text-[0.875rem] font-[500]">
          <span className="text-white font-[700]">{approvedCount}</span> of{" "}
          <span className="text-white/60">{totalCount}</span> approved
        </p>
        <button
          onClick={handleSendApproved}
          disabled={approvedCount === 0 || sending}
          className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-br from-[#0EA5E9]/30 to-[#0284C7]/20 backdrop-blur-xl border border-white/20 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] text-[0.875rem] font-[600] hover:shadow-[0_0_32px_rgba(14,165,233,0.3)] transition-all cursor-pointer disabled:opacity-40"
        >
          {sending ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Sending...
            </>
          ) : (
            <>
              <Send className="w-4 h-4" />
              Send Approved Emails ({approvedCount})
            </>
          )}
        </button>
      </div>
    </div>
  );
}