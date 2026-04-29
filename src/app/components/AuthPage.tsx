import { useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import bgImage from "../../imports/pexels-jplenio-1103970.jpg";

interface Props {
  onEnter: () => void;
}

export function AuthPage({ onEnter }: Props) {
  const [entering, setEntering] = useState(false);

  const handleEnter = () => {
    setEntering(true);
    setTimeout(() => onEnter(), 600);
  };

  return (
    <div className="h-screen font-['Roboto_Condensed',sans-serif] relative overflow-hidden">
      <div
        className="absolute inset-0 bg-cover bg-center scale-110"
        style={{
          backgroundImage: `url(${bgImage})`,
          transform: entering ? "scale(1.18)" : "scale(1.1)",
          transition: "transform 1.2s ease-out",
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#1e293b]/55 via-[#1e293b]/45 to-[#0f172a]/65" />
      <div className="absolute top-[-20%] left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-[#0EA5E9]/20 rounded-full blur-[120px] pointer-events-none" />

      {/* Bottom-left anchored content */}
      <div className="absolute z-10 left-[10%] top-1/2 -translate-y-1/2 right-[10%] sm:right-auto max-w-[640px] flex flex-col">
        <h1 className="text-white text-[4.5rem] sm:text-[6.5rem] font-[800] tracking-[-0.05em] leading-[0.9]">
          Hermes
        </h1>
        <p className="text-white/65 text-[0.6875rem] sm:text-[0.75rem] font-[400] tracking-[0.32em] uppercase mt-3">
          Automated Email Outreach Machine
        </p>
        <p className="text-white/70 text-[0.9375rem] font-[300] mt-4 max-w-[420px] leading-relaxed">
          AI-powered investor outreach, personalized at scale.
        </p>

        <button
          onClick={handleEnter}
          disabled={entering}
          className="mt-6 self-start group flex items-center gap-3 pl-4 pr-5 py-2.5 border-l-2 border-[#0EA5E9] bg-white/[0.04] hover:bg-white/[0.08] backdrop-blur-md text-white text-[0.875rem] font-[500] tracking-[0.02em] transition-all cursor-pointer disabled:opacity-50 relative z-20"
        >
          {entering ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading
            </>
          ) : (
            <>
              Get Started
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </>
          )}
        </button>
      </div>

      {/* Bottom-right footer credit */}
      <p className="absolute bottom-5 right-8 sm:right-12 z-10 text-white/45 text-[0.6875rem] font-[400] tracking-[0.04em]">
        Developed by <span className="text-white/65 font-[500]">Tshephang Makubate</span>
      </p>
    </div>
  );
}
