import { useState, useEffect } from "react";
import hermesIcon from "../imports/email-icon-in-trendy-flat-style-isolated-on-white-background-email-silhouette-symbol-for-your-website-design-logo-app-ui-illustration-eps10-free-vector.png";
import { SettingsProvider } from "./components/settings-context";
import { StatsProvider } from "./components/stats-context";
import { CampaignProvider, useCampaign } from "./components/campaign-context";
import { AuthProvider } from "./components/auth-context";
import { AuthPage } from "./components/AuthPage";
import { Sidebar } from "./components/Sidebar";
import { MobileTopBar, MobileBottomNav } from "./components/MobileChrome";
import { SettingsPage } from "./components/SettingsPage";
import { SetupScreen } from "./components/SetupScreen";
import { EmailPreviewScreen } from "./components/EmailPreviewScreen";
import { SendConfirmationScreen } from "./components/SendConfirmationScreen";
import { ParallaxBackground } from "./components/ParallaxBackground";

function Dashboard() {
  const [showSettings, setShowSettings] = useState(false);
  const { screen } = useCampaign();

  if (showSettings) {
    return (
      <>
        <ParallaxBackground />
        <SettingsPage onBack={() => setShowSettings(false)} />
      </>
    );
  }

  return (
    <div className="min-h-screen font-['Roboto_Condensed',sans-serif] flex relative">
      <ParallaxBackground />
      <Sidebar onSettingsClick={() => setShowSettings(true)} />

      <main className="flex-1 min-w-0 flex flex-col pb-14 lg:pb-0">
        <MobileTopBar />
        <div className="flex-1 px-4 sm:px-12 pt-6 lg:pt-10 pb-0 w-full flex flex-col">
          {screen === "setup" && <SetupScreen onOpenSettings={() => setShowSettings(true)} />}
          {screen === "preview" && <EmailPreviewScreen />}
          {screen === "confirmation" && <SendConfirmationScreen />}
        </div>
      </main>
      <MobileBottomNav onSettingsClick={() => setShowSettings(true)} />
    </div>
  );
}

export default function App() {
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement;
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.appendChild(link);
    }
    link.href = hermesIcon;
  }, []);

  if (!entered) {
    return <AuthPage onEnter={() => setEntered(true)} />;
  }

  return (
    <AuthProvider>
      <SettingsProvider>
        <StatsProvider>
          <CampaignProvider>
            <Dashboard />
          </CampaignProvider>
        </StatsProvider>
      </SettingsProvider>
    </AuthProvider>
  );
}
