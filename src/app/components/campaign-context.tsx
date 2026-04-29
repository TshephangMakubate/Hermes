import { createContext, useContext, useState, useCallback, type ReactNode } from "react";

export type InvestorStatus = "pending" | "approved" | "edited" | "sent" | "failed" | "skipped";

export interface Investor {
  id: string;
  name: string;
  email: string;
  firm: string;
  investmentFocus: string;
  knownPortfolio: string;
  whyGoodFit: string;
  status: InvestorStatus;
  subject: string;
  body: string;
  sentAt?: string;
  error?: string;
}

export type EmailTone = "warm" | "founder" | "formal" | "direct";

export const TONE_LABELS: Record<EmailTone, string> = {
  warm: "Warm & Concise",
  founder: "Founder-to-Founder",
  formal: "Formal",
  direct: "Direct & Data-Driven",
};

export interface CampaignSetup {
  sheetUrl: string;
  companyDescription: string;
  tone: EmailTone;
}

export type Screen = "setup" | "preview" | "confirmation";

interface CampaignContextValue {
  screen: Screen;
  setScreen: (s: Screen) => void;
  setup: CampaignSetup;
  setSetup: (s: CampaignSetup) => void;
  investors: Investor[];
  setInvestors: (inv: Investor[]) => void;
  updateInvestor: (id: string, partial: Partial<Investor>) => void;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  resetCampaign: () => void;
}

const defaultSetup: CampaignSetup = {
  sheetUrl: "",
  companyDescription: "",
  tone: "warm",
};

const CampaignContext = createContext<CampaignContextValue>({
  screen: "setup",
  setScreen: () => {},
  setup: defaultSetup,
  setSetup: () => {},
  investors: [],
  setInvestors: () => {},
  updateInvestor: () => {},
  selectedId: null,
  setSelectedId: () => {},
  resetCampaign: () => {},
});

export function CampaignProvider({ children }: { children: ReactNode }) {
  const [screen, setScreen] = useState<Screen>("setup");
  const [setup, setSetup] = useState<CampaignSetup>(defaultSetup);
  const [investors, setInvestors] = useState<Investor[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const updateInvestor = useCallback((id: string, partial: Partial<Investor>) => {
    setInvestors((prev) =>
      prev.map((inv) => (inv.id === id ? { ...inv, ...partial } : inv))
    );
  }, []);

  const resetCampaign = useCallback(() => {
    setScreen("setup");
    setSetup(defaultSetup);
    setInvestors([]);
    setSelectedId(null);
  }, []);

  return (
    <CampaignContext.Provider
      value={{
        screen,
        setScreen,
        setup,
        setSetup,
        investors,
        setInvestors,
        updateInvestor,
        selectedId,
        setSelectedId,
        resetCampaign,
      }}
    >
      {children}
    </CampaignContext.Provider>
  );
}

export function useCampaign() {
  return useContext(CampaignContext);
}
