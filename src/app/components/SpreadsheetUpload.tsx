import { useStats } from "./stats-context";
import { useSettings } from "./settings-context";
import { useAuth } from "./auth-context";
import { useState, useRef, useCallback } from "react";
import Papa from "papaparse";
import {
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Users,
  Mail,
  BarChart3,
  Trash2,
  Sparkles,
  ShieldAlert,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Loader2,
  Link2,
  Copy,
  Send,
  CheckCheck,
  XCircle,
  Clock,
} from "lucide-react";
import { type SheetContact, type SendEmailPayload, type SendEmailsResponse, getDemoContacts, simulateSendEmails } from "./google-apps-script";

// ---------- types ----------

interface QualityIssue {
  type: string;
  severity: "error" | "warning" | "info";
  message: string;
  contacts: string[];
}

interface OutreachSuggestion {
  contactName: string;
  company: string;
  email: string;
  hook: string;
  tone: string;
  subjectLine: string;
  emailBody: string;
}

interface AnalysisResult {
  overallScore: number;
  qualityIssues: QualityIssue[];
  outreachSuggestions: OutreachSuggestion[];
  summary: string;
}

type FlowStep = "source" | "loaded" | "analyzing" | "analyzed" | "sending" | "sent";

// ---------- helpers ----------

function guessColumn(headers: string[], keywords: string[]): string | undefined {
  const lower = headers.map((h) => h.toLowerCase().trim());
  for (const kw of keywords) {
    const idx = lower.findIndex((h) => h === kw);
    if (idx !== -1) return headers[idx];
  }
  for (const kw of keywords) {
    const idx = lower.findIndex((h) => h.includes(kw));
    if (idx !== -1) return headers[idx];
  }
  return undefined;
}

// Legacy simulateClaudeAnalysis kept only for quality checks reference
function simulateClaudeAnalysis(contacts: SheetContact[]): Promise<AnalysisResult> {
  return new Promise((resolve) => {
    setTimeout(() => {
      const emails = contacts.map((c) => c.email.toLowerCase());
      const duplicates = emails.filter((e, i) => emails.indexOf(e) !== i);
      const missingNames = contacts.filter((c) => !c.name.trim());
      const genericEmails = contacts.filter((c) =>
        /^(info|hello|contact|admin|support|sales|team)@/i.test(c.email)
      );
      const freeEmails = contacts.filter((c) =>
        /@(gmail|yahoo|hotmail|outlook|aol)\./i.test(c.email)
      );

      const issues: QualityIssue[] = [];
      if (duplicates.length > 0)
        issues.push({ type: "duplicate", severity: "error", message: `${[...new Set(duplicates)].length} duplicate email(s) — sending twice hurts deliverability`, contacts: [...new Set(duplicates)] });
      if (genericEmails.length > 0)
        issues.push({ type: "generic", severity: "warning", message: `${genericEmails.length} generic/role-based email(s) (info@, support@) — low reply probability`, contacts: genericEmails.map((c) => c.email) });
      if (missingNames.length > 0)
        issues.push({ type: "missing_name", severity: "warning", message: `${missingNames.length} contact(s) missing names — personalization limited`, contacts: missingNames.map((c) => c.email) });
      if (freeEmails.length > 0)
        issues.push({ type: "spam_risk", severity: "info", message: `${freeEmails.length} free email provider(s) — may be personal addresses`, contacts: freeEmails.map((c) => c.email) });

      const hooks = [
        (c: SheetContact) => `I noticed ${c.company} has been scaling quickly — teams at that stage often hit a wall with outbound. We helped a similar company 3x their reply rate in 2 weeks.`,
        (c: SheetContact) => `Came across ${c.company} and was impressed by what you're building. Curious if outreach is a priority right now — I have a few ideas that might resonate.`,
        (c: SheetContact) => `A colleague mentioned ${c.company} and I thought of something that could help your team close more deals without adding headcount.`,
        (c: SheetContact) => `Quick question: is ${c.company} still using manual outreach? I've been working on an approach that's saving teams like yours ~10 hours/week.`,
        (c: SheetContact) => `I've been following ${c.company}'s growth — really impressive. Wanted to share how similar companies in your space are automating their top-of-funnel.`,
      ];
      const tones = ["Warm & consultative", "Direct & value-focused", "Casual & peer-to-peer", "Professional & data-driven", "Friendly & curious"];
      const subjectTemplates = [
        (c: SheetContact) => `Quick idea for ${c.company}`,
        (c: SheetContact) => `${c.name.split(" ")[0]}, saw something about ${c.company}`,
        (c: SheetContact) => `Helping teams like ${c.company} scale outbound`,
        (c: SheetContact) => `A question for ${c.name.split(" ")[0]}`,
        (c: SheetContact) => `${c.company} + Hermes — worth a look?`,
      ];

      const namedContacts = contacts.filter((c) => c.name.trim() && c.company.trim());
      // Deduplicate by email
      const seen = new Set<string>();
      const unique = namedContacts.filter((c) => {
        const e = c.email.toLowerCase();
        if (seen.has(e)) return false;
        seen.add(e);
        return true;
      });

      const suggestions: OutreachSuggestion[] = unique.slice(0, 8).map((c, i) => {
        const idx = i % hooks.length;
        const hookText = hooks[idx](c);
        return {
          contactName: c.name,
          company: c.company,
          email: c.email,
          hook: hookText,
          tone: tones[idx],
          subjectLine: subjectTemplates[idx](c),
          emailBody: generateEmailBody(c, hookText),
        };
      });

      const errorCount = issues.filter((i) => i.severity === "error").reduce((a, i) => a + i.contacts.length, 0);
      const warnCount = issues.filter((i) => i.severity === "warning").reduce((a, i) => a + i.contacts.length, 0);
      const score = Math.max(20, Math.min(100, 100 - errorCount * 10 - warnCount * 3));

      resolve({
        overallScore: score,
        qualityIssues: issues,
        outreachSuggestions: suggestions,
        summary:
          score >= 80
            ? "Your contact list looks great. Minor improvements suggested below. Claude has crafted personalized outreach for each contact."
            : score >= 50
            ? "Some issues need attention. Fix them to improve deliverability. Personalized drafts are ready for your clean contacts."
            : "Several critical issues found. Address errors below before sending. Drafts are prepared for valid contacts.",
      });
    }, 2400);
  });
}

const severityConfig = {
  error: { icon: AlertCircle, color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/20" },
  warning: { icon: AlertTriangle, color: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/20" },
  info: { icon: ShieldAlert, color: "text-blue-400", bg: "bg-blue-500/10", border: "border-blue-500/20" },
};

// --- Deduplicate helper (pure function, no hook needed) ---
function mergeContacts(existing: SheetContact[], incoming: SheetContact[]): SheetContact[] {
  const seen = new Set(existing.map((c) => c.email.toLowerCase()));
  const unique = incoming.filter((c) => {
    const key = c.email.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [...existing, ...unique];
}

// ---------- component ----------

export function SpreadsheetUpload() {
  const fileRef = useRef<HTMLInputElement>(null);
  const { settings, isConnected } = useSettings();
  const { setContactsLoaded, setEmailsQueued, recordSent } = useStats();
  const { apiFetch } = useAuth();
  const [step, setStep] = useState<FlowStep>("source");
  const [sourceMode, setSourceMode] = useState<"file" | "sheet">("sheet");
  const [sheetUrl, setSheetUrl] = useState("");
  const [contacts, setContacts] = useState<SheetContact[]>([]);
  const [sheetName, setSheetName] = useState("");
  const [fileName, setFileName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);

  // Analysis
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [analyzeProgress, setAnalyzeProgress] = useState(0);
  const [expandedIssues, setExpandedIssues] = useState<Set<number>>(new Set());
  const [showAllSuggestions, setShowAllSuggestions] = useState(false);
  const [selectedEmails, setSelectedEmails] = useState<Set<number>>(new Set());

  // Send
  const [sendResult, setSendResult] = useState<SendEmailsResponse | null>(null);
  const [dailyLimitInfo, setDailyLimitInfo] = useState<{ sentToday: number; dailyLimit: number; capped: number } | null>(null);
  const [scheduledCount, setScheduledCount] = useState(0);

  // --- CSV parse ---
  const parseCSV = useCallback((file: File) => {
    setLoading(true);
    setError("");
    setFileName(file.name);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete(results) {
        const headers = results.meta.fields || [];
        const nameCol = guessColumn(headers, ["name", "full name", "first name", "contact", "first_name"]);
        const emailCol = guessColumn(headers, ["email", "email address", "e-mail", "email_address"]);
        const companyCol = guessColumn(headers, ["company", "organization", "org"]);
        if (!emailCol) {
          setError("No email column found. Ensure your CSV has an 'Email' header.");
          setLoading(false);
          return;
        }
        const parsed: SheetContact[] = (results.data as Record<string, string>[])
          .filter((r) => r[emailCol]?.includes("@"))
          .map((r) => ({
            name: nameCol ? r[nameCol] || "" : "",
            email: r[emailCol],
            company: companyCol ? r[companyCol] || "" : "",
          }));
        setContacts((prev) => {
          const merged = mergeContacts(prev, parsed);
          setContactsLoaded(merged.length);
          return merged;
        });
        setStep("loaded");
        setLoading(false);
      },
      error() {
        setError("Failed to parse CSV.");
        setLoading(false);
      },
    });
  }, [mergeContacts]);

  // --- Google Sheet fetch (demo mode) ---
  const fetchSheet = async () => {
    setLoading(true);
    setError("");
    if (!sheetUrl.trim()) {
      // Demo mode
      await new Promise((r) => setTimeout(r, 1200));
      const demo = getDemoContacts();
      setContacts((prev) => {
        const merged = mergeContacts(prev, demo);
        setContactsLoaded(merged.length);
        return merged;
      });
      setSheetName("Demo Sheet");
      setStep("loaded");
      setLoading(false);
      return;
    }
    // Real mode — requires deployed Apps Script
    if (!settings.scriptUrl.trim()) {
      setError("Paste your Apps Script Web App URL in settings first.");
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch("/proxy/apps-script", {
        method: "POST",
        body: JSON.stringify({
          scriptUrl: settings.scriptUrl,
          action: "readSheet",
          sheetUrl: sheetUrl.split("#")[0],
        }),
      });
      const data = await res.json();
      console.log("Apps Script proxy response:", JSON.stringify(data).slice(0, 500));
      if (!data || typeof data !== "object") {
        throw new Error("Apps Script returned an invalid response. Make sure the script is deployed correctly.");
      }
      if (data.code === 401 || data.message === "Invalid JWT") {
        throw new Error("Your session has expired. Please log out and log back in, then try again.");
      }
      if (data.error) throw new Error(data.error);
      if (!data.headers || !Array.isArray(data.headers)) {
        throw new Error(`Unexpected response from Apps Script. Response keys: [${Object.keys(data).join(", ")}]. Value preview: ${JSON.stringify(data).slice(0, 200)}. Make sure your Google Sheet is shared (at least "Anyone with the link" as Viewer) and the Apps Script has permission to access it.`);
      }
      if (!data.rows || !Array.isArray(data.rows)) {
        throw new Error("No rows returned from sheet. Make sure the sheet has data rows below the header.");
      }
      const headers: string[] = data.headers;
      const nameCol = guessColumn(headers, ["name", "full name", "first name"]);
      const emailCol = guessColumn(headers, ["email", "email address"]);
      const companyCol = guessColumn(headers, ["company", "organization"]);
      if (!emailCol) throw new Error("No email column found.");
      const parsed: SheetContact[] = data.rows
        .filter((r: Record<string, string>) => r[emailCol]?.includes("@"))
        .map((r: Record<string, string>) => ({
          name: nameCol ? r[nameCol] || "" : "",
          email: r[emailCol],
          company: companyCol ? r[companyCol] || "" : "",
        }));
      setContacts((prev) => {
        const merged = mergeContacts(prev, parsed);
        setContactsLoaded(merged.length);
        return merged;
      });
      setSheetName(data.sheetName || "Sheet");
      setStep("loaded");
    } catch (err: any) {
      console.error("Fetch contacts error:", err);
      setError(err.message || "Failed to fetch sheet.");
    }
    setLoading(false);
  };

  // --- Claude analysis ---
  const runAnalysis = async () => {
    setStep("analyzing");
    setAnalyzeProgress(0);

    // Run local quality checks immediately
    const emails = contacts.map((c) => c.email.toLowerCase());
    const duplicates = emails.filter((e, i) => emails.indexOf(e) !== i);
    const missingNames = contacts.filter((c) => !c.name.trim());
    const genericEmails = contacts.filter((c) =>
      /^(info|hello|contact|admin|support|sales|team)@/i.test(c.email)
    );
    const freeEmails = contacts.filter((c) =>
      /@(gmail|yahoo|hotmail|outlook|aol)\./i.test(c.email)
    );

    const issues: QualityIssue[] = [];
    if (duplicates.length > 0)
      issues.push({ type: "duplicate", severity: "error", message: `${[...new Set(duplicates)].length} duplicate email(s) — sending twice hurts deliverability`, contacts: [...new Set(duplicates)] });
    if (genericEmails.length > 0)
      issues.push({ type: "generic", severity: "warning", message: `${genericEmails.length} generic/role-based email(s) (info@, support@) — low reply probability`, contacts: genericEmails.map((c) => c.email) });
    if (missingNames.length > 0)
      issues.push({ type: "missing_name", severity: "warning", message: `${missingNames.length} contact(s) missing names — personalization limited`, contacts: missingNames.map((c) => c.email) });
    if (freeEmails.length > 0)
      issues.push({ type: "spam_risk", severity: "info", message: `${freeEmails.length} free email provider(s) — may be personal addresses`, contacts: freeEmails.map((c) => c.email) });

    const errorCount = issues.filter((i) => i.severity === "error").reduce((a, i) => a + i.contacts.length, 0);
    const warnCount = issues.filter((i) => i.severity === "warning").reduce((a, i) => a + i.contacts.length, 0);
    const score = Math.max(20, Math.min(100, 100 - errorCount * 10 - warnCount * 3));

    setAnalyzeProgress(20);

    // Deduplicate and filter for Claude
    const seen = new Set<string>();
    const uniqueContacts = contacts
      .filter((c) => c.name.trim() && c.company.trim())
      .filter((c) => {
        const e = c.email.toLowerCase();
        if (seen.has(e)) return false;
        seen.add(e);
        return true;
      });

    setAnalyzeProgress(30);

    let suggestions: OutreachSuggestion[] = [];

    // Try real Claude API via backend
    if (!settings.claudeApiKey?.trim()) {
      setError("Claude API key is required to analyze contacts and generate emails. Add it in Settings.");
      setAnalyzeProgress(0);
      return;
    }

    try {
      setAnalyzeProgress(40);
      const res = await apiFetch("/analyze-contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contacts: uniqueContacts,
          claudeApiKey: settings.claudeApiKey,
          senderName: settings.senderName || "Hermes",
        }),
      });
      const data = await res.json();
      setAnalyzeProgress(80);
      if (data.error) {
        setError(`Claude analysis error: ${data.error}`);
        setAnalyzeProgress(0);
        return;
      } else if (data.suggestions?.length) {
        suggestions = data.suggestions;
      }
    } catch (err: any) {
      setError(`Claude API call failed: ${err.message}`);
      setAnalyzeProgress(0);
      return;
    }

    if (suggestions.length === 0) {
      setError("Claude did not return any email suggestions. Please check your API key and try again.");
      setAnalyzeProgress(0);
      return;
    }

    setAnalyzeProgress(100);

    const summary = settings.claudeApiKey?.trim() && suggestions.length > 0
      ? score >= 80
        ? "Your contact list looks great. Claude has crafted personalized outreach for each contact."
        : score >= 50
        ? "Some issues need attention. Claude has prepared personalized drafts for your clean contacts."
        : "Several critical issues found. Address errors below. Claude drafts are ready for valid contacts."
      : score >= 80
        ? "Your contact list looks great. Add a Claude API key in Settings for AI-personalized emails, or use the template drafts below."
        : score >= 50
        ? "Some issues need attention. Template drafts are ready — add a Claude API key for personalized outreach."
        : "Several critical issues found. Address errors below before sending.";

    setAnalysis({ overallScore: score, qualityIssues: issues, outreachSuggestions: suggestions, summary });
    setSelectedEmails(new Set(suggestions.map((_, i) => i)));
    setEmailsQueued(suggestions.length);
    setStep("analyzed");
  };

  // --- Send emails ---
  const handleSend = async () => {
    if (!analysis) return;
    setStep("sending");
    setDailyLimitInfo(null);
    setScheduledCount(0);

    const allSelected = analysis.outreachSuggestions.filter((_, i) => selectedEmails.has(i));
    const payloads: SendEmailPayload[] = allSelected.map((s) => ({
      to: s.email,
      subject: s.subjectLine,
      body: s.emailBody,
      contactName: s.contactName,
    }));

    // 1. Check daily limit
    let dailyLimit = 100;
    let sentToday = 0;
    let frequencySteps = [3, 4, 5];
    try {
      const countRes = await apiFetch("/campaigns/daily-count");
      const countData = await countRes.json();
      dailyLimit = countData.dailyLimit || 100;
      sentToday = countData.sentToday || 0;
    } catch (err) {
      console.log("Failed to check daily limit, proceeding with defaults:", err);
    }

    // Load frequency steps for follow-up scheduling
    try {
      const dataRes = await apiFetch("/data");
      const data = await dataRes.json();
      if (data.frequency?.steps) {
        frequencySteps = data.frequency.steps.map((s: any) => s.value ?? s);
      }
    } catch (err) {
      console.log("Failed to load frequency settings:", err);
    }

    const remaining = Math.max(0, dailyLimit - sentToday);
    const toSendNow = payloads.slice(0, remaining);
    const capped = payloads.length - toSendNow.length;

    if (capped > 0) {
      setDailyLimitInfo({ sentToday, dailyLimit, capped });
    }

    // 2. Send initial emails (step 1) up to daily limit
    let result: SendEmailsResponse;
    if (toSendNow.length > 0) {
      if (settings.scriptUrl.trim()) {
        try {
          const res = await apiFetch("/proxy/apps-script", {
            method: "POST",
            body: JSON.stringify({
              scriptUrl: settings.scriptUrl,
              action: "sendEmails",
              payload: { action: "sendEmails", emails: toSendNow, senderName: "Hermes", sheetUrl: sheetUrl || undefined },
            }),
          });
          result = await res.json();
        } catch {
          result = await simulateSendEmails(toSendNow);
        }
      } else {
        result = await simulateSendEmails(toSendNow);
      }
    } else {
      result = { success: true, sent: 0, failed: 0, results: [] };
    }

    // Add capped emails as "not sent" in result
    const cappedResults = payloads.slice(remaining).map((p) => ({
      email: p.to,
      status: "failed" as const,
      error: "Daily limit reached — will retry tomorrow",
    }));
    const fullResult: SendEmailsResponse = {
      ...result,
      sent: result.sent,
      failed: result.failed + cappedResults.length,
      results: [...result.results, ...cappedResults],
    };

    setSendResult(fullResult);
    recordSent(result.sent);
    setEmailsQueued(0);

    // 3. Record sent campaign contacts
    try {
      const campaignContacts = toSendNow
        .map((p, i) => ({
          name: p.contactName,
          email: p.to,
          company: allSelected.find((s) => s.email === p.to)?.company || "",
          subject: p.subject,
          sentAt: new Date().toISOString(),
          status: result.results[i]?.status === "sent" ? "sent" : "bounced",
          stepNumber: 1,
        }));
      if (campaignContacts.length > 0) {
        await apiFetch("/campaigns/record", {
          method: "POST",
          body: JSON.stringify({ contacts: campaignContacts }),
        });
      }
    } catch (err) {
      console.log("Failed to record campaign:", err);
    }

    // 4. Schedule follow-up emails for contacts that were successfully sent
    try {
      const sentEmails = toSendNow.filter((_, i) => result.results[i]?.status === "sent");
      const followUpEmails: any[] = [];
      const now = new Date();

      for (const payload of sentEmails) {
        const contact = allSelected.find((s) => s.email === payload.to);
        if (!contact) continue;

        const firstName = contact.contactName.split(" ")[0] || "there";
        let cumulativeDays = 0;

        // Follow-up 1
        cumulativeDays += frequencySteps[0] || 3;
        followUpEmails.push({
          name: contact.contactName,
          email: contact.email,
          company: contact.company,
          subject: `Re: ${payload.subject}`,
          body: `<div style="font-family:sans-serif;color:#222;line-height:1.6"><p>Hi ${firstName},</p><p>Wanted to follow up on my last email — I shared an idea that could help ${contact.company || "your team"} and would love to hear your thoughts.</p><p>Would a quick 10-minute call this week work?</p><p>Best,<br/>Hermes</p></div>`,
          scheduledFor: new Date(now.getTime() + cumulativeDays * 86400000).toISOString(),
          stepNumber: 2,
        });

        // Follow-up 2
        cumulativeDays += frequencySteps[1] || 4;
        followUpEmails.push({
          name: contact.contactName,
          email: contact.email,
          company: contact.company,
          subject: `Quick question, ${firstName}`,
          body: `<div style="font-family:sans-serif;color:#222;line-height:1.6"><p>Hi ${firstName},</p><p>I know things get busy — just circling back to see if ${contact.company || "your team"} might benefit from a brief conversation about scaling outbound.</p><p>Happy to work around your schedule.</p><p>Best,<br/>Hermes</p></div>`,
          scheduledFor: new Date(now.getTime() + cumulativeDays * 86400000).toISOString(),
          stepNumber: 3,
        });

        // Final follow-up
        cumulativeDays += frequencySteps[2] || 5;
        followUpEmails.push({
          name: contact.contactName,
          email: contact.email,
          company: contact.company,
          subject: `Last note from me, ${firstName}`,
          body: `<div style="font-family:sans-serif;color:#222;line-height:1.6"><p>Hi ${firstName},</p><p>This will be my last reach out — I don't want to clutter your inbox. If the timing is ever right for ${contact.company || "your team"}, I'd love to connect.</p><p>Wishing you all the best!</p><p>Cheers,<br/>Hermes</p></div>`,
          scheduledFor: new Date(now.getTime() + cumulativeDays * 86400000).toISOString(),
          stepNumber: 4,
        });
      }

      if (followUpEmails.length > 0) {
        await apiFetch("/campaigns/schedule", {
          method: "POST",
          body: JSON.stringify({ emails: followUpEmails }),
        });
        setScheduledCount(followUpEmails.length);
      }
    } catch (err) {
      console.log("Failed to schedule follow-ups:", err);
    }

    setStep("sent");
  };

  const reset = () => {
    setStep("source");
    setContacts([]);
    setAnalysis(null);
    setSendResult(null);
    setAnalyzeProgress(0);
    setExpandedIssues(new Set());
    setSelectedEmails(new Set());
    setShowAllSuggestions(false);
    setError("");
    setFileName("");
    setSheetName("");
    if (fileRef.current) fileRef.current.value = "";
  };

  const toggleIssue = (idx: number) =>
    setExpandedIssues((p) => { const n = new Set(p); n.has(idx) ? n.delete(idx) : n.add(idx); return n; });
  const toggleEmailSelect = (idx: number) =>
    setSelectedEmails((p) => { const n = new Set(p); n.has(idx) ? n.delete(idx) : n.add(idx); return n; });

  const validEmails = contacts.filter((c) => c.email.includes("@")).length;
  const withNames = contacts.filter((c) => c.name.trim()).length;
  const withCompany = contacts.filter((c) => c.company?.trim()).length;

  const scoreColor = analysis && analysis.overallScore >= 80 ? "text-emerald-400/80" : analysis && analysis.overallScore >= 50 ? "text-amber-400/80" : "text-red-400/80";
  const scoreRingColor = analysis && analysis.overallScore >= 80 ? "#34d399" : analysis && analysis.overallScore >= 50 ? "#fbbf24" : "#f87171";

  return (
    <div className="bg-[#0F172A] border border-white/[0.12] rounded-2xl p-6 backdrop-blur-sm">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2.5">
          <FileSpreadsheet className="w-5 h-5 text-[#0EA5E9]/80" />
          <h3 className="text-white text-[1.125rem] font-[700] tracking-[-0.02em]">Contact List</h3>
          {step !== "source" && (
            <span className="text-[0.6875rem] font-[500] text-[#0EA5E9]/70 bg-[#0EA5E9]/5 border border-[#0EA5E9]/15 px-2.5 py-0.5 rounded-lg">
              {sheetName || fileName}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {step === "source" && !isConnected && (
            <span className="text-white/60 text-[0.75rem] font-[400]">Demo mode</span>
          )}
          {step !== "source" && (
            <button onClick={reset} className="flex items-center gap-1.5 text-white/65 text-[0.8125rem] font-[400] hover:text-red-400/70 transition-colors cursor-pointer">
              <Trash2 className="w-3.5 h-3.5" /> Reset
            </button>
          )}
        </div>
      </div>

      {/* Connection hint when not connected */}

      {/* STEP: Source selection */}
      {step === "source" && (
        <div className="flex flex-col gap-4">
          {/* Mode toggle */}
          <div className="flex gap-1 bg-white/[0.08] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] border border-white/[0.12] rounded-xl p-1">
            <button
              onClick={() => setSourceMode("sheet")}
              className={`flex-1 py-2.5 rounded-lg text-[0.8125rem] font-[500] transition-all cursor-pointer ${sourceMode === "sheet" ? "bg-[#0EA5E9] text-white shadow-[0_0_16px_rgba(14,165,233,0.2)]" : "text-white/70 hover:text-white/60"}`}
            >
              Google Sheet
            </button>
            <button
              onClick={() => setSourceMode("file")}
              className={`flex-1 py-2.5 rounded-lg text-[0.8125rem] font-[500] transition-all cursor-pointer ${sourceMode === "file" ? "bg-[#0EA5E9] text-white shadow-[0_0_16px_rgba(14,165,233,0.2)]" : "text-white/70 hover:text-white/60"}`}
            >
              Upload CSV
            </button>
          </div>

          {sourceMode === "sheet" && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-white/75 text-[0.75rem] font-[500]">Google Sheet URL</label>
                <input
                  value={sheetUrl}
                  onChange={(e) => setSheetUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/... (leave empty for demo)"
                  className="bg-[#0F172A] border border-white/[0.12] rounded-xl px-4 py-3 text-white text-[0.875rem] font-[400] placeholder:text-white/55 outline-none focus:border-[#0EA5E9]/30 transition-all"
                />
              </div>
              <button
                onClick={fetchSheet}
                disabled={loading}
                className="w-full py-3.5 rounded-xl bg-gradient-to-br from-[#0EA5E9]/30 to-[#0284C7]/20 backdrop-blur-xl border border-white/20 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] text-[0.875rem] font-[600] hover:shadow-[0_0_24px_rgba(14,165,233,0.3)] transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Connecting...
                  </>
                ) : (
                  <>
                    <FileSpreadsheet className="w-4 h-4" />
                    {sheetUrl.trim() ? "Fetch Contacts" : "Load Demo Data"}
                  </>
                )}
              </button>
              {!settings.scriptUrl && sheetUrl.trim() && (
                <p className="text-amber-400/50 text-[0.75rem] font-[400] flex items-center gap-1.5">
                  <AlertTriangle className="w-3 h-3" />
                  Connect your Apps Script in Settings (gear icon) to use real sheets
                </p>
              )}
            </div>
          )}

          {sourceMode === "file" && (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); if (e.dataTransfer.files[0]) parseCSV(e.dataTransfer.files[0]); }}
              onClick={() => fileRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-10 flex flex-col items-center gap-3 cursor-pointer transition-all ${dragOver ? "border-[#0EA5E9]/60 bg-[#0EA5E9]/[0.03]" : "border-white/[0.15] hover:border-white/[0.15]"}`}
            >
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${dragOver ? "bg-[#0EA5E9]/10" : "bg-white/[0.06]"}`}>
                <Upload className={`w-5 h-5 ${dragOver ? "text-[#0EA5E9]" : "text-white/65"}`} />
              </div>
              <div className="text-center">
                <p className="text-white/70 text-[0.875rem] font-[500]">
                  Drop your CSV here or <span className="text-[#0EA5E9]">browse</span>
                </p>
                <p className="text-white/60 text-[0.75rem] font-[400] mt-1">CSV/TSV with Name, Email, Company columns</p>
              </div>
              <input ref={fileRef} type="file" accept=".csv,.tsv,.txt" className="hidden" onChange={(e) => { if (e.target.files?.[0]) parseCSV(e.target.files[0]); }} />
            </div>
          )}

          {error && (
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-red-500/5 border border-red-500/15">
              <AlertCircle className="w-4 h-4 text-red-400/80 shrink-0 mt-0.5" />
              <p className="text-red-400/80 text-[0.8125rem] font-[400]">{error}</p>
            </div>
          )}
        </div>
      )}

      {/* STEP: Loaded — preview contacts */}
      {step === "loaded" && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-emerald-400 text-[0.875rem] font-[500]">{contacts.length} contacts loaded</p>
              <p className="text-emerald-400/60 text-[0.75rem] font-[300]">
                {sourceMode === "sheet" ? `From ${sheetName || "Google Sheet"}` : `From ${fileName}`}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { icon: Mail, val: validEmails, label: "Valid Emails" },
              { icon: Users, val: withNames, label: "With Names" },
              { icon: BarChart3, val: withCompany, label: "With Company" },
            ].map((m) => (
              <div key={m.label} className="flex items-center gap-3 bg-[#0A1628] border border-[#1a2744] rounded-xl p-3.5">
                <m.icon className="w-4 h-4 text-[#FF6B35]" />
                <div>
                  <p className="text-[#FF6B35] text-[1.125rem] font-[700] leading-none">{m.val}</p>
                  <p className="text-[#5a6478] text-[0.6875rem] font-[300] mt-0.5">{m.label}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#1a2744]">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-[#1a2744] bg-[#0A1628]">
                  <th className="px-4 py-2.5 text-[#5a6478] text-[0.75rem] font-[500]">#</th>
                  <th className="px-4 py-2.5 text-[#5a6478] text-[0.75rem] font-[500]">Name</th>
                  <th className="px-4 py-2.5 text-[#5a6478] text-[0.75rem] font-[500]">Email</th>
                  <th className="px-4 py-2.5 text-[#5a6478] text-[0.75rem] font-[500]">Company</th>
                </tr>
              </thead>
              <tbody>
                {contacts.slice(0, 5).map((c, i) => (
                  <tr key={i} className="border-b border-[#1a2744]/60 last:border-0">
                    <td className="px-4 py-2.5 text-[#3d4a5f] text-[0.8125rem]">{i + 1}</td>
                    <td className="px-4 py-2.5 text-white text-[0.8125rem]">{c.name || "—"}</td>
                    <td className="px-4 py-2.5 text-[#8892a5] text-[0.8125rem] font-[300]">{c.email}</td>
                    <td className="px-4 py-2.5 text-[#8892a5] text-[0.8125rem] font-[300]">{c.company || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {contacts.length > 5 && (
              <div className="px-4 py-2 bg-[#0A1628] text-[#5a6478] text-[0.75rem] font-[300] text-center">
                + {contacts.length - 5} more contacts
              </div>
            )}
          </div>

          <button
            onClick={runAnalysis}
            className="w-full py-3.5 rounded-xl bg-[#FF6B35] text-white text-[0.875rem] font-[600] hover:shadow-[0_0_20px_rgba(255,107,53,0.4)] transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            Analyze with Claude & Generate Outreach
          </button>
          <button
            onClick={() => { setStep("source"); setSheetUrl(""); }}
            className="w-full py-3 rounded-xl border border-[#1a2744] text-[#8892a5] text-[0.875rem] font-[500] hover:border-[#FF6B35]/40 hover:text-white transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Add More Contacts from Another Source
          </button>
        </div>
      )}

      {/* STEP: Analyzing */}
      {step === "analyzing" && (
        <div className="rounded-xl bg-[#0A1628] border border-[#1a2744] p-5">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-8 h-8 rounded-lg bg-[#FF6B35]/15 flex items-center justify-center">
              <Loader2 className="w-4 h-4 text-[#FF6B35] animate-spin" />
            </div>
            <div>
              <p className="text-white text-[0.875rem] font-[500]">Claude is analyzing your contacts...</p>
              <p className="text-[#5a6478] text-[0.75rem] font-[300]">
                {analyzeProgress < 30 ? "Validating emails & checking for duplicates..." : analyzeProgress < 60 ? "Assessing contact quality & spam risk..." : analyzeProgress < 90 ? "Writing personalized outreach for each contact..." : "Finalizing analysis..."}
              </p>
            </div>
          </div>
          <div className="h-1.5 bg-[#1a2744] rounded-full overflow-hidden">
            <div className="h-full bg-[#FF6B35] rounded-full transition-all duration-300" style={{ width: `${analyzeProgress}%` }} />
          </div>
        </div>
      )}

      {/* STEP: Analyzed — results + send */}
      {step === "analyzed" && analysis && (
        <div className="flex flex-col gap-4">
          {/* Score + summary */}
          <div className="rounded-xl bg-[#0A1628] border border-[#1a2744] p-5">
            <div className="flex items-start gap-4">
              <div className="relative w-16 h-16 shrink-0">
                <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
                  <circle cx="32" cy="32" r="28" fill="none" stroke="#1a2744" strokeWidth="4" />
                  <circle cx="32" cy="32" r="28" fill="none" stroke={scoreRingColor} strokeWidth="4" strokeDasharray={`${(analysis.overallScore / 100) * 175.9} 175.9`} strokeLinecap="round" />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className={`text-[1.125rem] font-[700] ${scoreColor}`}>{analysis.overallScore}</span>
                </div>
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <Sparkles className="w-4 h-4 text-[#FF6B35]" />
                  <h4 className="text-white text-[0.9375rem] font-[600]">Claude's Analysis</h4>
                </div>
                <p className="text-[#8892a5] text-[0.8125rem] font-[300] leading-relaxed">{analysis.summary}</p>
              </div>
            </div>
          </div>

          {/* Quality issues */}
          {analysis.qualityIssues.length > 0 && (
            <div className="rounded-xl bg-[#0A1628] border border-[#1a2744] p-5">
              <h4 className="text-white text-[0.9375rem] font-[600] mb-3 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#FF6B35]" /> Quality Report
              </h4>
              <div className="flex flex-col gap-2">
                {analysis.qualityIssues.map((issue, idx) => {
                  const cfg = severityConfig[issue.severity];
                  const Icon = cfg.icon;
                  const open = expandedIssues.has(idx);
                  return (
                    <div key={idx} className={`rounded-lg ${cfg.bg} border ${cfg.border} overflow-hidden`}>
                      <button onClick={() => toggleIssue(idx)} className="w-full flex items-start gap-3 p-3 text-left cursor-pointer">
                        <Icon className={`w-4 h-4 ${cfg.color} shrink-0 mt-0.5`} />
                        <span className={`${cfg.color} text-[0.8125rem] font-[400] flex-1`}>{issue.message}</span>
                        {open ? <ChevronUp className={`w-3.5 h-3.5 ${cfg.color} shrink-0`} /> : <ChevronDown className={`w-3.5 h-3.5 ${cfg.color} shrink-0`} />}
                      </button>
                      {open && (
                        <div className="px-3 pb-3 ml-7 flex flex-wrap gap-1.5">
                          {issue.contacts.slice(0, 10).map((c, ci) => (
                            <span key={ci} className="text-[0.6875rem] px-2 py-0.5 rounded bg-[#0f1d35] text-[#8892a5] border border-[#1a2744]">{c}</span>
                          ))}
                          {issue.contacts.length > 10 && <span className="text-[0.6875rem] text-[#5a6478] py-0.5">+{issue.contacts.length - 10} more</span>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Outreach suggestions */}
          {analysis.outreachSuggestions.length > 0 && (
            <div className="rounded-xl bg-[#0A1628] border border-[#1a2744] p-5">
              <div className="flex items-center justify-between mb-1">
                <h4 className="text-white text-[0.9375rem] font-[600] flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#FF6B35]" /> Personalized Email Drafts
                </h4>
                <span className="text-[#FF6B35] text-[0.75rem] font-[500]">{selectedEmails.size} selected</span>
              </div>
              <p className="text-[#5a6478] text-[0.75rem] font-[300] mb-4">
                Claude wrote a custom email for each contact. Toggle to include/exclude from send.
              </p>
              <div className="flex flex-col gap-3">
                {analysis.outreachSuggestions.slice(0, showAllSuggestions ? undefined : 3).map((s, idx) => {
                  const isSelected = selectedEmails.has(idx);
                  return (
                    <div key={idx} className={`rounded-lg border p-4 transition-all ${isSelected ? "bg-[#0f1d35] border-[#FF6B35]/30" : "bg-[#0f1d35]/50 border-[#1a2744] opacity-60"}`}>
                      <div className="flex items-start gap-3">
                        <button
                          onClick={() => toggleEmailSelect(idx)}
                          className={`mt-1 w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 cursor-pointer transition-all ${isSelected ? "bg-[#FF6B35] border-[#FF6B35]" : "border-[#3d4a5f] hover:border-[#FF6B35]/50"}`}
                        >
                          {isSelected && <CheckCheck className="w-3 h-3 text-white" />}
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-full bg-[#FF6B35]/15 flex items-center justify-center text-[#FF6B35] text-[0.6875rem] font-[700]">
                                {s.contactName.charAt(0)}
                              </div>
                              <div>
                                <p className="text-white text-[0.8125rem] font-[500]">{s.contactName}</p>
                                <p className="text-[#5a6478] text-[0.6875rem] font-[300]">{s.email} · {s.company}</p>
                              </div>
                            </div>
                            <span className="text-[0.6875rem] font-[500] text-[#FF6B35] bg-[#FF6B35]/10 border border-[#FF6B35]/20 px-2 py-0.5 rounded-md">{s.tone}</span>
                          </div>
                          <div className="mb-2">
                            <div className="flex items-center gap-2 mb-0.5">
                              <p className="text-[#5a6478] text-[0.6875rem] font-[500]">Subject</p>
                              <button onClick={() => {
                                const ta = document.createElement("textarea");
                                ta.value = s.subjectLine;
                                ta.style.position = "fixed";
                                ta.style.opacity = "0";
                                document.body.appendChild(ta);
                                ta.select();
                                document.execCommand("copy");
                                document.body.removeChild(ta);
                              }} className="text-[#3d4a5f] hover:text-[#FF6B35] transition-colors cursor-pointer">
                                <Copy className="w-2.5 h-2.5" />
                              </button>
                            </div>
                            <p className="text-white text-[0.8125rem] font-[400]">{s.subjectLine}</p>
                          </div>
                          <div>
                            <p className="text-[#5a6478] text-[0.6875rem] font-[500] mb-0.5">Opening</p>
                            <p className="text-[#8892a5] text-[0.8125rem] font-[300] leading-relaxed">{s.hook}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {analysis.outreachSuggestions.length > 3 && (
                <button onClick={() => setShowAllSuggestions(!showAllSuggestions)} className="mt-3 text-[#FF6B35] text-[0.8125rem] font-[500] hover:underline cursor-pointer flex items-center gap-1">
                  {showAllSuggestions ? "Show less" : `Show ${analysis.outreachSuggestions.length - 3} more`}
                  {showAllSuggestions ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => { setAnalysis(null); setStep("loaded"); }}
              className="flex-1 py-3 rounded-xl border border-[#1a2744] text-[#8892a5] text-[0.875rem] font-[500] hover:border-[#FF6B35]/40 hover:text-white transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" /> Re-analyze
            </button>
            <button
              onClick={handleSend}
              disabled={selectedEmails.size === 0}
              className="flex-1 py-3 rounded-xl bg-[#FF6B35] text-white text-[0.875rem] font-[600] hover:shadow-[0_0_20px_rgba(255,107,53,0.4)] transition-all cursor-pointer disabled:opacity-40 flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4" />
              Send {selectedEmails.size} Email{selectedEmails.size !== 1 ? "s" : ""} via Gmail
            </button>
          </div>

          {!settings.scriptUrl && (
            <p className="text-[#3d4a5f] text-[0.75rem] font-[300] text-center flex items-center justify-center gap-1.5">
              <AlertTriangle className="w-3 h-3" />
              No Apps Script connected — go to Settings to connect, or emails will be simulated
            </p>
          )}
        </div>
      )}

      {/* STEP: Sending */}
      {step === "sending" && (
        <div className="rounded-xl bg-[#0A1628] border border-[#1a2744] p-6 flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#FF6B35]/15 flex items-center justify-center">
            <Loader2 className="w-6 h-6 text-[#FF6B35] animate-spin" />
          </div>
          <div className="text-center">
            <p className="text-white text-[0.9375rem] font-[600]">Sending emails via Gmail...</p>
            <p className="text-[#5a6478] text-[0.8125rem] font-[300] mt-1">
              {selectedEmails.size} personalized email{selectedEmails.size !== 1 ? "s" : ""} in queue
            </p>
          </div>
        </div>
      )}

      {/* STEP: Sent — results */}
      {step === "sent" && sendResult && (
        <div className="flex flex-col gap-4">
          <div className="rounded-xl bg-[#0A1628] border border-[#1a2744] p-5 text-center">
            <div className="w-14 h-14 rounded-full bg-emerald-500/15 flex items-center justify-center mx-auto mb-3">
              <CheckCircle2 className="w-7 h-7 text-emerald-400" />
            </div>
            <h4 className="text-white text-[1.0625rem] font-[600] mb-1">Outreach Complete</h4>
            <p className="text-[#8892a5] text-[0.8125rem] font-[300]">
              {sendResult.sent} sent successfully · {sendResult.failed} failed
            </p>
          </div>

          {/* Daily limit warning */}
          {dailyLimitInfo && dailyLimitInfo.capped > 0 && (
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-amber-400 text-[0.8125rem] font-[500]">
                  Daily limit reached ({dailyLimitInfo.sentToday + sendResult.sent}/{dailyLimitInfo.dailyLimit})
                </p>
                <p className="text-amber-400/70 text-[0.75rem] font-[300] mt-0.5">
                  {dailyLimitInfo.capped} email{dailyLimitInfo.capped !== 1 ? "s were" : " was"} not sent due to your daily limit. Adjust the limit in the Frequency tab.
                </p>
              </div>
            </div>
          )}

          {/* Scheduled follow-ups info */}
          {scheduledCount > 0 && (
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20">
              <Clock className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-blue-400 text-[0.8125rem] font-[500]">
                  {scheduledCount} follow-up{scheduledCount !== 1 ? "s" : ""} scheduled
                </p>
                <p className="text-blue-400/70 text-[0.75rem] font-[300] mt-0.5">
                  3 follow-up emails per contact will be sent automatically based on your Frequency settings. Follow-ups are skipped if the contact replies.
                </p>
              </div>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-[#1a2744]">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-[#1a2744] bg-[#0A1628]">
                  <th className="px-4 py-2.5 text-[#5a6478] text-[0.75rem] font-[500]">Email</th>
                  <th className="px-4 py-2.5 text-[#5a6478] text-[0.75rem] font-[500]">Status</th>
                </tr>
              </thead>
              <tbody>
                {sendResult.results.map((r, i) => (
                  <tr key={i} className="border-b border-[#1a2744]/60 last:border-0">
                    <td className="px-4 py-2.5 text-[#8892a5] text-[0.8125rem] font-[300]">{r.email}</td>
                    <td className="px-4 py-2.5">
                      {r.status === "sent" ? (
                        <span className="flex items-center gap-1.5 text-emerald-400 text-[0.75rem] font-[500]">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Sent
                        </span>
                      ) : (
                        <span className="flex items-center gap-1.5 text-red-400 text-[0.75rem] font-[500]">
                          <XCircle className="w-3.5 h-3.5" /> Failed
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button onClick={reset} className="flex-1 py-3 rounded-xl border border-[#1a2744] text-[#8892a5] text-[0.875rem] font-[500] hover:border-[#FF6B35]/40 hover:text-white transition-all cursor-pointer">
              Start New Campaign
            </button>
            <button
              onClick={() => { setStep("analyzed"); setSendResult(null); }}
              className="flex-1 py-3 rounded-xl bg-[#FF6B35] text-white text-[0.875rem] font-[600] hover:shadow-[0_0_20px_rgba(255,107,53,0.4)] transition-all cursor-pointer"
            >
              Back to Drafts
            </button>
          </div>
        </div>
      )}
    </div>
  );
}