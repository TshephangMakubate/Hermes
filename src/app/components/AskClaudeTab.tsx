import { useState } from "react";
import { Send, ChevronDown, Sparkles } from "lucide-react";

const emailOptions = [
  "Email 1 — Introduction & Value Prop",
  "Email 2 — Case Study Follow-Up",
  "Email 3 — Quick Question",
  "Email 4 — Final Check-In + Offer",
];

const initialMessages = [
  { role: "ai" as const, text: "I'm ready to help you refine your email. Select an email above and tell me what you'd like to change — tone, length, CTA, personalization, or anything else." },
  { role: "user" as const, text: "Can you make email 1 feel less salesy and more like a warm intro from a peer?" },
  { role: "ai" as const, text: "Absolutely. I've softened the opening, removed the hard pitch, and reframed it as a genuine observation about their growth. The CTA is now a low-pressure question rather than a meeting request. Want me to show you the updated version?" },
];

export function AskClaudeTab() {
  const [selectedEmail, setSelectedEmail] = useState(emailOptions[0]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState("");

  const handleSend = () => {
    if (!input.trim()) return;
    setMessages([...messages, { role: "user", text: input }]);
    setInput("");
    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        { role: "ai", text: "Got it — I'll work on that adjustment. Give me a moment to revise the copy with your feedback in mind." },
      ]);
    }, 800);
  };

  return (
    <div className="bg-[#0f1d35] border border-[#1a2744] rounded-[12px] flex flex-col h-[520px]">
      {/* Dropdown */}
      <div className="p-4 border-b border-[#1a2744] relative">
        <button
          onClick={() => setDropdownOpen(!dropdownOpen)}
          className="w-full flex items-center justify-between bg-[#0A1628] border border-[#1a2744] rounded-lg px-4 py-2.5 text-white text-[0.875rem] font-[400] hover:border-[#FF6B35]/40 transition-colors cursor-pointer"
        >
          {selectedEmail}
          <ChevronDown className={`w-4 h-4 text-[#5a6478] transition-transform ${dropdownOpen ? "rotate-180" : ""}`} />
        </button>
        {dropdownOpen && (
          <div className="absolute left-4 right-4 top-full mt-1 bg-[#0f1d35] border border-[#1a2744] rounded-lg shadow-xl z-10 overflow-hidden">
            {emailOptions.map((opt) => (
              <button
                key={opt}
                onClick={() => { setSelectedEmail(opt); setDropdownOpen(false); }}
                className={`w-full text-left px-4 py-2.5 text-[0.875rem] font-[400] hover:bg-[#FF6B35]/10 transition-colors cursor-pointer ${opt === selectedEmail ? "text-[#FF6B35]" : "text-[#8892a5]"}`}
              >
                {opt}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[80%] px-4 py-3 rounded-2xl text-[0.875rem] font-[300] leading-relaxed ${
                m.role === "ai"
                  ? "bg-[#0A1628] border border-[#1a2744] text-[#c8cdd6]"
                  : "bg-[#FF6B35] text-white"
              }`}
            >
              {m.role === "ai" && (
                <div className="flex items-center gap-1.5 mb-1.5">
                  <Sparkles className="w-3 h-3 text-[#FF6B35]" />
                  <span className="text-[#FF6B35] text-[0.6875rem] font-[600]">Claude</span>
                </div>
              )}
              {m.text}
            </div>
          </div>
        ))}
      </div>

      {/* Input */}
      <div className="p-4 border-t border-[#1a2744]">
        <div className="flex items-center gap-2 bg-[#0A1628] border border-[#1a2744] rounded-xl px-4 py-2 focus-within:border-[#FF6B35]/50 focus-within:shadow-[0_0_12px_rgba(255,107,53,0.15)] transition-all">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSend()}
            placeholder="e.g. make it shorter and more casual..."
            className="flex-1 bg-transparent text-white text-[0.875rem] font-[300] placeholder:text-[#3d4a5f] outline-none"
          />
          <button
            onClick={handleSend}
            className="w-8 h-8 rounded-lg bg-[#FF6B35] flex items-center justify-center hover:shadow-[0_0_16px_rgba(255,107,53,0.4)] transition-all cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4 text-white" />
          </button>
        </div>
      </div>
    </div>
  );
}
