import { useCampaign, TONE_LABELS, type EmailTone, type Investor } from "./campaign-context";
import { useSettings } from "./settings-context";
import { useAuth } from "./auth-context";
import { useState } from "react";
import {
  ClipboardPaste,
  Download,
  Loader2,
  ChevronDown,
  Sparkles,
  FileSpreadsheet,
  AlertCircle,
  User,
  Building2,
  Settings,
} from "lucide-react";

function generateId() {
  return Math.random().toString(36).slice(2, 10);
}

function downloadTemplate() {
  const headers = ["Name", "Email", "Firm", "Investment Focus", "Known Portfolio", "Why Good Fit"];
  const sampleRows = [
    [
      "Sarah Chen",
      "sarah.chen@example.com",
      "Sequoia Capital",
      "B2B SaaS, AI/ML, Developer Tools, Series A–C",
      "Stripe, Notion, Linear, Retool, Figma",
      "Sequoia backs developer-first SaaS tools that expand into enterprise. Sarah led the Retool deal and has spoken publicly about AI-native workflow automation — which maps directly to our product.",
    ],
  ];

  const csvContent = [
    headers.join(","),
    ...sampleRows.map((row) => row.map((cell) => `"${cell}"`).join(",")),
  ].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "hermes_investor_template.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export function SetupScreen({ onOpenSettings }: { onOpenSettings?: () => void }) {
  const { setup, setSetup, setInvestors, setScreen, setSelectedId } = useCampaign();
  const { settings, update, isConnected } = useSettings();
  const { apiFetch } = useAuth();
  const [importing, setImporting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [toneOpen, setToneOpen] = useState(false);
  const [senderName, setSenderName] = useState(settings.senderName || "");
  const [companyName, setCompanyName] = useState(settings.companyName || "");

  const handleDownload = () => {
    setDownloading(true);
    setTimeout(() => {
      downloadTemplate();
      setDownloading(false);
    }, 1000);
  };

  const handleImport = async () => {
    setError("");
    if (!setup.sheetUrl.trim()) {
      setError("Please paste a Google Sheet URL.");
      return;
    }
    if (!setup.companyDescription.trim()) {
      setError("Please provide a company description.");
      return;
    }
    if (!senderName.trim()) {
      setError("Please enter your name — it will appear as the email sign-off.");
      return;
    }
    if (!settings.claudeApiKey?.trim()) {
      setError("Claude API key is required to generate emails. Add it in Settings.");
      return;
    }

    setImporting(true);
    // Save sender name and company name to settings for persistence
    update({ senderName: senderName.trim(), companyName: companyName.trim() });
    try {
      let rows: any[] = [];

      const hasSheetUrl = setup.sheetUrl.trim().includes("docs.google.com/spreadsheets");

      if (hasSheetUrl) {
        // Always read sheets directly via server-side CSV export (works for publicly shared sheets)
        // Apps Script is only used for sending emails, not reading sheets
        console.log("Reading Google Sheet via direct CSV export...");
        const res = await apiFetch("/read-public-sheet", {
          method: "POST",
          body: JSON.stringify({ sheetUrl: setup.sheetUrl }),
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        if (!data.rows?.length) {
          throw new Error("No data rows found. Make sure the sheet has data and is shared as 'Anyone with the link can view'.");
        }
        rows = data.rows;
      } else {
        // No valid sheet URL — use demo data
      }

      if (rows.length === 0) {
        throw new Error("No contacts found in the sheet. Make sure it has data rows below the header.");
      }

      // Validate rows — check for required fields and valid emails
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const warnings: string[] = [];
      const validRows: typeof rows = [];

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const name = (row.name || row.Name || "").trim();
        const email = (row.email || row.Email || "").trim();
        const firm = (row.firm || row.Firm || "").trim();
        const rowNum = i + 2; // +2 for 1-indexed + header row

        if (!name && !email && !firm) {
          // Completely blank row — skip silently
          continue;
        }
        if (!name) {
          warnings.push(`Row ${rowNum}: Missing name — skipped`);
          continue;
        }
        if (!email) {
          warnings.push(`Row ${rowNum} (${name}): Missing email — skipped`);
          continue;
        }
        if (!emailRegex.test(email)) {
          warnings.push(`Row ${rowNum} (${name}): Invalid email "${email}" — skipped`);
          continue;
        }
        if (!firm) {
          warnings.push(`Row ${rowNum} (${name}): Missing firm — skipped`);
          continue;
        }
        validRows.push(row);
      }

      // Check for duplicate emails
      const seenEmails = new Set<string>();
      const deduped: typeof validRows = [];
      for (const row of validRows) {
        const email = (row.email || row.Email || "").trim().toLowerCase();
        if (seenEmails.has(email)) {
          const name = (row.name || row.Name || "").trim();
          warnings.push(`${name}: Duplicate email "${email}" — skipped`);
          continue;
        }
        seenEmails.add(email);
        deduped.push(row);
      }

      if (deduped.length === 0) {
        throw new Error(
          `All ${rows.length} row(s) had issues and were skipped.${warnings.length > 0 ? "\n\n" + warnings.join("\n") : ""} Make sure each row has a Name, valid Email, and Firm.`
        );
      }

      if (warnings.length > 0) {
        console.warn("Sheet import warnings:", warnings);
      }

      // Apply contact limit from settings
      const contactLimit = settings.contactLimit || 50;
      let limitedDeduped = deduped;
      if (deduped.length > contactLimit) {
        warnings.push(`Contact limit is ${contactLimit} — only the first ${contactLimit} of ${deduped.length} contacts will be processed. You can increase this in Settings.`);
        limitedDeduped = deduped.slice(0, contactLimit);
      }

      // Try Claude-powered email generation first
      let investors: Investor[] = [];
      const skippedCount = rows.length - limitedDeduped.length;

      if (settings.claudeApiKey?.trim()) {
        try {
          console.log("Generating emails with Claude...");
          const contacts = limitedDeduped.map((row) => ({
            name: row.name || row.Name || "",
            email: row.email || row.Email || "",
            company: row.firm || row.Firm || "",
            investmentFocus: row["investment focus"] || row["Investment Focus"] || "",
            knownPortfolio: row["known portfolio"] || row["Known Portfolio"] || "",
            whyGoodFit: row["why good fit"] || row["Why Good Fit"] || "",
          }));

          const res = await apiFetch("/analyze-contacts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contacts,
              claudeApiKey: settings.claudeApiKey,
              senderName: senderName || "Hermes",
              companyName: companyName || "",
              companyDescription: setup.companyDescription,
              emailTone: setup.tone,
            }),
          });
          
          if (!res.ok) {
            const errText = await res.text();
            console.error(`analyze-contacts HTTP ${res.status}:`, errText);
            try {
              const errData = JSON.parse(errText);
              throw new Error(errData.error || `Server error ${res.status}`);
            } catch (e: any) {
              if (e.message.startsWith("Server error") || e.message.includes("Claude")) throw e;
              throw new Error(`Server error ${res.status}: ${errText.slice(0, 200)}`);
            }
          }
          
          const data = await res.json();
          console.log("Claude analyze-contacts response:", JSON.stringify(data).slice(0, 500));

          if (data.error) {
            throw new Error(data.error);
          }

          if (data.suggestions?.length) {
            investors = data.suggestions.map((s: any) => ({
              id: generateId(),
              name: s.contactName || s.name || "",
              firm: s.company || s.firm || "",
              email: s.email || "",
              investmentFocus: contacts.find((c) => c.email === s.email)?.investmentFocus || "",
              knownPortfolio: contacts.find((c) => c.email === s.email)?.knownPortfolio || "",
              whyGoodFit: contacts.find((c) => c.email === s.email)?.whyGoodFit || "",
              status: "pending" as const,
              subject: s.subjectLine || "",
              body: s.emailBody || "",
            }));
            console.log(`Claude generated ${investors.length} personalized emails`);
          } else {
            console.error("No suggestions in response. Full response:", JSON.stringify(data));
          }
        } catch (err: any) {
          throw new Error(`Claude failed to generate emails: ${err.message}${err.message === "Failed to fetch" ? ". This usually means the request timed out — try reducing your contact list or contact limit in Settings." : ""}`);
        }
      }

      if (investors.length === 0) {
        throw new Error("Claude did not return any email suggestions. Check browser console for details, verify your API key, and try again.");
      }

      setInvestors(investors);
      setSelectedId(investors[0]?.id || null);
      setScreen("preview");
    } catch (err: any) {
      setError(err.message || "Failed to import contacts.");
    }
    setImporting(false);
  };

  const inputCls = "w-full bg-transparent border-0 border-b border-white/[0.15] rounded-none px-0 py-3 text-white text-[0.9375rem] font-[400] placeholder:text-white/45 outline-none focus:border-[#0EA5E9] transition-colors";
  const labelCls = "text-white/70 text-[0.6875rem] font-[600] tracking-[0.1em] uppercase mb-2 block";

  return (
    <div className="w-full flex-1 flex flex-col">
      <div className="flex-1 flex flex-col justify-center py-10">
      {/* Header */}
      <div className="mb-10 max-w-[720px]">
        <h2 className="text-white text-[1.5rem] sm:text-[1.875rem] font-[700] tracking-[-0.02em] mb-1.5">
          Campaign Setup
        </h2>
        <p className="text-white/75 text-[0.875rem] font-[400]">
          Import your investor list and configure your outreach
        </p>
      </div>

      <div className="flex flex-col max-w-[720px]">
        <section className="py-7">
          <label className={labelCls}>Google Sheet URL</label>
          <input
            value={setup.sheetUrl}
            onChange={(e) => setSetup({ ...setup, sheetUrl: e.target.value })}
            placeholder="https://docs.google.com/spreadsheets/d/..."
            className={inputCls}
          />
          <p className="text-white/65 text-[0.75rem] font-[400] mt-3 leading-relaxed">
            Paste a Google Sheets link. Must follow the Hermes template: <span className="text-white/80">Name, Email, Firm, Investment Focus, Known Portfolio, Why Good Fit</span>
          </p>
          <button
            onClick={handleDownload}
            disabled={downloading}
            className="mt-4 flex items-center gap-2 px-4 py-2 rounded-xl border border-white/[0.15] bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] text-white/70 text-[0.8125rem] font-[500] hover:text-white transition-all cursor-pointer disabled:opacity-50"
          >
            {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Download Template (.csv)
          </button>
        </section>

        <hr className="border-white/[0.1]" />

        <section className="py-7">
          <label className={labelCls}>Company Description</label>
          <textarea
            value={setup.companyDescription}
            onChange={(e) => setSetup({ ...setup, companyDescription: e.target.value })}
            placeholder="e.g. We're building an AI-native legal ops platform for mid-market companies. $2M ARR, 130% NRR, Series A."
            rows={2}
            className={`${inputCls} resize-none leading-snug`}
          />
        </section>

        <hr className="border-white/[0.1]" />

        <section className="py-7">
          <label className={labelCls}>Your Details</label>
          <p className="text-white/65 text-[0.75rem] font-[400] mb-4 leading-relaxed">
            Your name and company will appear in the email sign-off (e.g. "Best, <span className="text-white/80">{senderName || "Your Name"}</span>")
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2">
            <div className="relative">
              <User className="absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 text-white/60" />
              <input
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="Your full name"
                className={`${inputCls} pl-7`}
              />
            </div>
            <div className="relative">
              <Building2 className="absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 text-white/60" />
              <input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Company name (optional)"
                className={`${inputCls} pl-7`}
              />
            </div>
          </div>
        </section>

        <hr className="border-white/[0.1]" />

        <section className="py-7">
          <label className={labelCls}>Email Tone</label>
          <div className="relative">
            <button
              onClick={() => setToneOpen(!toneOpen)}
              className="w-full flex items-center justify-between bg-transparent border-0 border-b border-white/[0.15] px-0 py-3 text-white text-[0.9375rem] font-[400] hover:border-white/30 transition-colors cursor-pointer"
            >
              {TONE_LABELS[setup.tone]}
              <ChevronDown className={`w-4 h-4 text-white/70 transition-transform ${toneOpen ? "rotate-180" : ""}`} />
            </button>
            {toneOpen && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-[#0c1220]/95 backdrop-blur-xl border border-white/[0.15] rounded-xl shadow-2xl shadow-black/40 z-50 overflow-hidden">
                {(Object.entries(TONE_LABELS) as [EmailTone, string][]).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => {
                      setSetup({ ...setup, tone: key });
                      setToneOpen(false);
                    }}
                    className={`w-full text-left px-4 py-3 text-[0.875rem] font-[400] transition-all cursor-pointer ${
                      setup.tone === key
                        ? "text-[#0EA5E9] bg-[#0EA5E9]/5"
                        : "text-white/60 hover:text-white/90 hover:bg-white/[0.06]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {error && (
          <>
            <hr className="border-white/[0.1]" />
            <div className="py-5 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-400/80 shrink-0 mt-0.5" />
              <p className="text-red-400/80 text-[0.8125rem] font-[400]">{error}</p>
            </div>
          </>
        )}

        {!isConnected && (
          <>
            <hr className="border-white/[0.1]" />
            <div className="py-5 flex items-start gap-3">
              <Sparkles className="w-4 h-4 text-[#0EA5E9] shrink-0 mt-0.5" />
              <p className="text-white/80 text-[0.8125rem] font-[400]">
                <span className="text-white/60 font-[500]">No Apps Script connected</span> — Hermes will read your Google Sheet directly. Make sure the sheet is shared as <span className="text-white/50 font-[500]">"Anyone with the link can view"</span>.
              </p>
            </div>
          </>
        )}
      </div>

      </div>
      <div className="sticky bottom-14 lg:bottom-0 -mx-4 sm:-mx-12 px-4 sm:px-12 py-3 sm:py-4 border-t border-white/[0.12] bg-[#0F172A]/95 backdrop-blur-xl flex items-center justify-between gap-3 whitespace-nowrap">
        <span className="text-white/65 text-[0.6875rem] sm:text-[0.75rem] font-[500] tracking-[0.06em] uppercase truncate">
          Step 1 of 3 · Setup
        </span>
        {!isConnected ? (
          <button
            onClick={onOpenSettings}
            className="px-6 py-3 rounded-xl bg-gradient-to-br from-[#0EA5E9]/30 to-[#0284C7]/20 backdrop-blur-xl border border-white/20 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] text-[0.875rem] font-[600] hover:shadow-[0_0_32px_rgba(14,165,233,0.3)] transition-all cursor-pointer flex items-center gap-2.5"
          >
            <Settings className="w-4 h-4" />
            Open Settings
          </button>
        ) : (
          <button
            onClick={handleImport}
            disabled={importing}
            className="px-6 py-3 rounded-xl bg-gradient-to-br from-[#0EA5E9]/30 to-[#0284C7]/20 backdrop-blur-xl border border-white/20 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] text-[0.875rem] font-[600] hover:shadow-[0_0_32px_rgba(14,165,233,0.3)] transition-all cursor-pointer disabled:opacity-50 flex items-center gap-2.5"
          >
            {importing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <FileSpreadsheet className="w-4 h-4" />
                Import & Generate
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}