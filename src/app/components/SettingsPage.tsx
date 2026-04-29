import { useSettings } from "./settings-context";
import { APPS_SCRIPT_CODE } from "./GoogleAppsScriptCode";
import { useAuth } from "./auth-context";
import { useState } from "react";
import {
  ArrowLeft,
  Check,
  Link2,
  CheckCircle2,
  XCircle,
  Loader2,
  Copy,
  ExternalLink,
  Sparkles,
  AlertTriangle,
  Wifi,
  WifiOff,
  FileText,
  Key,
  RefreshCw,
  Users,
} from "lucide-react";

interface Props {
  onBack: () => void;
}

const SECTIONS = [
  { id: "deploy", num: 1, label: "Deploy Script" },
  { id: "connect", num: 2, label: "Connect URL" },
  { id: "claude", num: 3, label: "Claude API Key" },
  { id: "limit", num: 4, label: "Contact Limit" },
] as const;

export function SettingsPage({ onBack }: Props) {
  const { settings, update, isConnected, connectionHealth } = useSettings();
  const { apiFetch } = useAuth();
  const [scriptInput, setScriptInput] = useState(settings.scriptUrl);
  const [claudeKeyInput, setClaudeKeyInput] = useState(settings.claudeApiKey);
  const [keyTesting, setKeyTesting] = useState(false);
  const [keyTestResult, setKeyTestResult] = useState<"valid" | "invalid" | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<"success" | "fail" | null>(null);
  const [copied, setCopied] = useState(false);
  const [showScript, setShowScript] = useState(false);
  const [contactLimitInput, setContactLimitInput] = useState(settings.contactLimit.toString());

  const testConnection = async () => {
    if (!scriptInput.trim()) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await apiFetch("/proxy/apps-script", {
        method: "POST",
        body: JSON.stringify({ scriptUrl: scriptInput.trim(), action: "ping" }),
      });
      const data = await res.json();
      if (data.status === "ok") {
        setTestResult("success");
        update({ scriptUrl: scriptInput.trim(), connectedAt: new Date().toISOString() });
      } else {
        setTestResult("fail");
      }
    } catch {
      setTestResult("fail");
    }
    setTesting(false);
  };

  const testClaudeKey = async () => {
    if (!claudeKeyInput.trim()) return;
    setKeyTesting(true);
    setKeyTestResult(null);
    try {
      const res = await apiFetch("/validate-claude-key", {
        method: "POST",
        body: JSON.stringify({ claudeApiKey: claudeKeyInput.trim() }),
      });
      const data = await res.json();
      if (data.valid) {
        setKeyTestResult("valid");
        update({ claudeApiKey: claudeKeyInput.trim() });
      } else {
        setKeyTestResult("invalid");
      }
    } catch {
      setKeyTestResult("invalid");
    }
    setKeyTesting(false);
  };

  const disconnect = () => {
    update({ scriptUrl: "", connectedAt: null });
    setScriptInput("");
    setTestResult(null);
  };

  const copyScript = () => {
    const textarea = document.createElement("textarea");
    textarea.value = APPS_SCRIPT_CODE;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    document.body.removeChild(textarea);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const inputCls =
    "w-full bg-[#0B1220] border border-[rgba(255,255,255,0.12)] rounded-lg pl-9 pr-3 py-2.5 text-white text-[0.8125rem] font-[300] placeholder:text-[rgba(255,255,255,0.4)] outline-none focus:border-[#0EA5E9]/50 focus:shadow-[0_0_12px_rgba(14,165,233,0.1)] transition-all";

  const completion: Record<(typeof SECTIONS)[number]["id"], boolean> = {
    deploy: isConnected,
    connect: isConnected,
    claude: !!settings.claudeApiKey?.trim(),
    limit: !!settings.contactLimit && settings.contactLimit > 0,
  };

  const StepNumber = ({ n, done }: { n: number; done: boolean }) => (
    <div
      className={`w-7 h-7 rounded-full flex items-center justify-center text-white text-[0.75rem] font-[700] shrink-0 transition-colors ${
        done ? "bg-emerald-500" : "bg-[#0EA5E9]"
      }`}
    >
      {done ? <Check className="w-3.5 h-3.5" strokeWidth={3} /> : n}
    </div>
  );

  const statusTone =
    connectionHealth === "checking"
      ? { icon: <RefreshCw className="w-4 h-4 text-amber-400 animate-spin" />, text: "text-amber-400", title: "Checking…" }
      : isConnected
      ? { icon: <Wifi className="w-4 h-4 text-emerald-400" />, text: "text-emerald-400", title: "Connected" }
      : connectionHealth === "unhealthy"
      ? { icon: <XCircle className="w-4 h-4 text-red-400" />, text: "text-red-400", title: "Connection Lost" }
      : { icon: <WifiOff className="w-4 h-4 text-white/65" />, text: "text-white", title: "Not Connected" };

  return (
    <div className="min-h-screen font-['Roboto_Condensed',sans-serif] relative">
      {/* Minimal top bar */}
      <div className="border-b border-white/[0.08] px-5 py-3 flex items-center gap-3">
        <button
          onClick={onBack}
          className="text-white/65 hover:text-white transition-colors cursor-pointer flex items-center gap-1.5 text-[0.8125rem] font-[500]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <span className="text-white/30">/</span>
        <h1 className="text-white text-[0.9375rem] font-[600] tracking-[-0.01em]">Settings</h1>
      </div>

      <div className="max-w-[1080px] mx-auto px-6 sm:px-10 py-10 grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-10">
        {/* Left column — sticky status + index */}
        <aside className="lg:sticky lg:top-6 self-start flex flex-col gap-6">
          {/* Status indicator */}
          <div className="flex flex-col gap-2">
            <span className="text-white/55 text-[0.625rem] font-[600] tracking-[0.12em] uppercase">Status</span>
            <div className="flex items-center gap-2.5">
              {statusTone.icon}
              <div className="flex-1">
                <div className={`text-[0.875rem] font-[600] ${statusTone.text}`}>{statusTone.title}</div>
                <p className="text-white/55 text-[0.6875rem] font-[400] leading-snug mt-0.5">
                  {connectionHealth === "checking"
                    ? "Verifying Apps Script…"
                    : isConnected
                    ? `Last verified ${new Date(settings.connectedAt!).toLocaleString()}`
                    : connectionHealth === "unhealthy"
                    ? "Apps Script unreachable. Verify deployment."
                    : "Apps Script not linked. Demo mode active."}
                </p>
              </div>
            </div>
            {isConnected && (
              <button
                onClick={disconnect}
                className="text-white/55 text-[0.75rem] font-[400] hover:text-red-400 transition-colors cursor-pointer text-left mt-1"
              >
                Disconnect
              </button>
            )}
          </div>

          <hr className="border-white/[0.08]" />

          {/* Section index */}
          <nav className="flex flex-col gap-1">
            <span className="text-white/55 text-[0.625rem] font-[600] tracking-[0.12em] uppercase mb-2">Sections</span>
            {SECTIONS.map((s) => {
              const done = completion[s.id];
              return (
                <a
                  key={s.id}
                  href={`#section-${s.id}`}
                  className="flex items-center gap-2.5 py-1.5 text-white/65 text-[0.8125rem] font-[400] hover:text-white transition-colors"
                >
                  <span className="w-6 flex justify-end">
                    {done ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" strokeWidth={3} />
                    ) : (
                      <span className="text-white/45 text-[0.6875rem] font-[600] tabular-nums">
                        {String(s.num).padStart(2, "0")}
                      </span>
                    )}
                  </span>
                  <span className={done ? "text-white/80" : ""}>{s.label}</span>
                </a>
              );
            })}
          </nav>
        </aside>

        {/* Right column — open sections */}
        <div className="flex flex-col">
          {/* Section 1: Deploy */}
          <section id="section-deploy" className="py-7">
            <div className="flex items-start gap-4">
              <StepNumber n={1} done={completion.deploy} />
              <div className="flex-1 min-w-0">
                <h3 className="text-white text-[1.0625rem] font-[600] tracking-[-0.01em]">Deploy the Apps Script</h3>
                <p className="text-white/65 text-[0.8125rem] font-[300] mt-1.5 leading-relaxed">
                  Copy the script and deploy it as a Web App in Google Apps Script. This lets Hermes read your sheets and send emails through your Gmail.
                </p>

                <ol className="mt-4 flex flex-col gap-1.5">
                  {[
                    { step: "Go to script.google.com and create a new project", link: "https://script.google.com" },
                    { step: "Delete any existing code and paste the Hermes script" },
                    { step: 'Click Deploy → New Deployment → Web App' },
                    { step: 'Set "Execute as: Me" and "Who has access: Anyone"' },
                    { step: "Click Deploy and copy the Web App URL" },
                  ].map((s, i) => (
                    <li key={i} className="flex items-start gap-2 text-[0.8125rem] font-[300]">
                      <span className="text-white/45 w-4 shrink-0 mt-0.5">{i + 1}.</span>
                      <p className="text-white/70">
                        {s.step}
                        {s.link && (
                          <a
                            href={s.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#0EA5E9] ml-1 hover:underline"
                          >
                            Open <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </p>
                    </li>
                  ))}
                </ol>

                {/* Inline text-level controls */}
                <div className="flex items-center gap-5 mt-4 text-[0.8125rem]">
                  <button
                    onClick={() => setShowScript(!showScript)}
                    className="flex items-center gap-1.5 text-[#0EA5E9] font-[500] cursor-pointer hover:underline"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {showScript ? "Hide script" : "View script"}
                  </button>
                  <button
                    onClick={copyScript}
                    className="flex items-center gap-1.5 text-white/65 font-[400] cursor-pointer hover:text-white transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copied ? "Copied!" : "Copy to clipboard"}
                  </button>
                </div>

                {showScript && (
                  <div className="relative max-h-[300px] overflow-y-auto rounded-lg bg-[#0B1220] border border-white/[0.08] p-4 mt-3">
                    <pre className="text-white/70 text-[0.6875rem] font-[300] leading-relaxed whitespace-pre-wrap font-mono">
                      {APPS_SCRIPT_CODE}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          </section>

          <hr className="border-white/[0.08]" />

          {/* Section 2: Connect */}
          <section id="section-connect" className="py-7">
            <div className="flex items-start gap-4">
              <StepNumber n={2} done={completion.connect} />
              <div className="flex-1 min-w-0">
                <h3 className="text-white text-[1.0625rem] font-[600] tracking-[-0.01em]">Connect Your Web App URL</h3>
                <p className="text-white/65 text-[0.8125rem] font-[300] mt-1.5">
                  Paste the deployed Web App URL and test the connection.
                </p>

                <div className="flex flex-col sm:flex-row gap-2 mt-4">
                  <div className="flex-1 relative">
                    <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <input
                      value={scriptInput}
                      onChange={(e) => { setScriptInput(e.target.value); setTestResult(null); }}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className={inputCls}
                    />
                  </div>
                  <button
                    onClick={testConnection}
                    disabled={!scriptInput.trim() || testing}
                    className="px-5 py-2.5 rounded-lg bg-[#0EA5E9] text-white text-[0.8125rem] font-[600] hover:shadow-[0_0_16px_rgba(14,165,233,0.3)] transition-all cursor-pointer disabled:opacity-40 flex items-center gap-2 shrink-0"
                  >
                    {testing ? (<><Loader2 className="w-4 h-4 animate-spin" /> Testing…</>) : "Test Connection"}
                  </button>
                </div>

                {testResult === "success" && (
                  <div className="flex items-center gap-2 mt-3 text-emerald-400 text-[0.8125rem] font-[500]">
                    <CheckCircle2 className="w-4 h-4" />
                    Connected successfully! URL saved.
                  </div>
                )}
                {testResult === "fail" && (
                  <div className="flex items-start gap-2 mt-3">
                    <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-red-400 text-[0.8125rem] font-[500]">Connection failed</p>
                      <p className="text-white/65 text-[0.75rem] font-[300] mt-0.5">
                        Check that the URL is correct, the script is deployed as "Anyone" access, and you've authorized the script.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          <hr className="border-white/[0.08]" />

          {/* Section 3: Claude key */}
          <section id="section-claude" className="py-7">
            <div className="flex items-start gap-4">
              <StepNumber n={3} done={completion.claude} />
              <div className="flex-1 min-w-0">
                <h3 className="text-white text-[1.0625rem] font-[600] tracking-[-0.01em]">Configure Claude API Key</h3>
                <p className="text-white/65 text-[0.8125rem] font-[300] mt-1.5">
                  Enter your Claude API key to enable Claude-powered email generation.
                </p>

                <div className="flex flex-col sm:flex-row gap-2 mt-4">
                  <div className="flex-1 relative">
                    <Key className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <input
                      value={claudeKeyInput}
                      onChange={(e) => { setClaudeKeyInput(e.target.value); setKeyTestResult(null); }}
                      placeholder="Your Claude API Key"
                      className={inputCls}
                    />
                  </div>
                  <button
                    onClick={testClaudeKey}
                    disabled={!claudeKeyInput.trim() || keyTesting}
                    className="px-5 py-2.5 rounded-lg bg-[#0EA5E9] text-white text-[0.8125rem] font-[600] hover:shadow-[0_0_16px_rgba(14,165,233,0.3)] transition-all cursor-pointer disabled:opacity-40 flex items-center gap-2 shrink-0"
                  >
                    {keyTesting ? (<><Loader2 className="w-4 h-4 animate-spin" /> Testing…</>) : "Test Key"}
                  </button>
                </div>

                {keyTestResult === "valid" && (
                  <div className="flex items-center gap-2 mt-3 text-emerald-400 text-[0.8125rem] font-[500]">
                    <CheckCircle2 className="w-4 h-4" />
                    Key is valid! API key saved.
                  </div>
                )}
                {keyTestResult === "invalid" && (
                  <div className="flex items-start gap-2 mt-3">
                    <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-red-400 text-[0.8125rem] font-[500]">Key is invalid</p>
                      <p className="text-white/65 text-[0.75rem] font-[300] mt-0.5">
                        Check that the key is correct and has the necessary permissions.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          <hr className="border-white/[0.08]" />

          {/* Section 4: Contact limit */}
          <section id="section-limit" className="py-7">
            <div className="flex items-start gap-4">
              <StepNumber n={4} done={completion.limit} />
              <div className="flex-1 min-w-0">
                <h3 className="text-white text-[1.0625rem] font-[600] tracking-[-0.01em]">Configure Contact Limit</h3>
                <p className="text-white/65 text-[0.8125rem] font-[300] mt-1.5">
                  Set the maximum number of contacts processed per campaign. Default is 50.
                </p>

                <div className="flex flex-col sm:flex-row gap-2 mt-4">
                  <div className="flex-1 relative">
                    <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <input
                      value={contactLimitInput}
                      onChange={(e) => setContactLimitInput(e.target.value)}
                      placeholder="50"
                      type="number"
                      min="1"
                      className={inputCls}
                    />
                  </div>
                  <button
                    onClick={() => update({ contactLimit: Math.max(1, parseInt(contactLimitInput.trim(), 10) || 50) })}
                    disabled={!contactLimitInput.trim() || isNaN(parseInt(contactLimitInput.trim(), 10))}
                    className="px-5 py-2.5 rounded-lg bg-[#0EA5E9] text-white text-[0.8125rem] font-[600] hover:shadow-[0_0_16px_rgba(14,165,233,0.3)] transition-all cursor-pointer disabled:opacity-40 flex items-center gap-2 shrink-0"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>
          </section>

          <hr className="border-white/[0.08]" />

          {/* Demo mode note — open, no card */}
          <section className="py-7 flex items-start gap-4">
            <Sparkles className="w-5 h-5 text-[#0EA5E9] shrink-0 mt-0.5" />
            <div>
              <p className="text-white text-[0.875rem] font-[600] mb-1">Demo Mode</p>
              <p className="text-white/65 text-[0.8125rem] font-[300] leading-relaxed">
                Without a connected Apps Script, Hermes runs in demo mode — it loads sample investor contacts and simulates email sending. Everything else (Claude-powered email generation, tone selection, campaign tracking) works fully.
              </p>
            </div>
          </section>

          {isConnected && (
            <>
              <hr className="border-white/[0.08]" />
              <section className="py-7 flex items-start gap-4">
                <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-red-400 text-[0.875rem] font-[600] mb-1">Danger Zone</p>
                  <p className="text-white/65 text-[0.8125rem] font-[300] mb-3">
                    Disconnect your Apps Script. This won't delete the script itself — just removes the link from Hermes.
                  </p>
                  <button
                    onClick={disconnect}
                    className="text-red-400 text-[0.8125rem] font-[500] hover:underline cursor-pointer"
                  >
                    Disconnect Apps Script
                  </button>
                </div>
              </section>
            </>
          )}
        </div>
      </div>

      <footer className="text-center py-6 border-t border-white/[0.04] mt-4">
        <p className="text-white/55 text-[0.6875rem] font-[400] tracking-[0.04em]">
          Developed by <span className="text-white/65 font-[500]">Tshephang Makubate</span>
        </p>
      </footer>
    </div>
  );
}
