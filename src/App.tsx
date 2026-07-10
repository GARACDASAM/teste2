import React, { useState, useEffect } from "react";
import { AppRole } from "./types";
import LandingMenu from "./components/LandingMenu";
import BroadcasterView from "./components/BroadcasterView";
import WatcherView from "./components/WatcherView";
import { Monitor, Shield } from "lucide-react";

export default function App() {
  const [role, setRole] = useState<AppRole>("menu");
  const [watchCode, setWatchCode] = useState<string>("");

  // Check URL parameters for direct join links on load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get("code");
    if (codeParam && codeParam.match(/^\d{6}$/)) {
      setWatchCode(codeParam);
      setRole("viewer");
    }
  }, []);

  const handleBackToMenu = () => {
    // Clear URL query parameters when going back to menu
    if (window.history.pushState) {
      const newurl = window.location.protocol + "//" + window.location.host + window.location.pathname;
      window.history.pushState({ path: newurl }, "", newurl);
    }
    setRole("menu");
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between relative overflow-hidden">
      {/* Background Mesh Gradients */}
      <div className="absolute top-[-100px] left-[-100px] w-[500px] h-[500px] bg-indigo-600/15 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-[-100px] right-[-100px] w-[600px] h-[600px] bg-purple-600/15 rounded-full blur-[120px] pointer-events-none"></div>

      {/* Elegant minimalist header */}
      <header className="border-b border-white/5 bg-slate-950/20 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between relative z-10">
          <button
            onClick={handleBackToMenu}
            className="flex items-center gap-2.5 text-left focus:outline-none cursor-pointer"
          >
            <div className="w-10 h-10 bg-indigo-500 rounded-lg flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Monitor className="w-5.5 h-5.5 text-white" />
            </div>
            <div>
              <span className="font-display font-bold text-white tracking-tight text-sm sm:text-lg block">
                Cast<span className="text-indigo-400">Stream</span>
              </span>
              <span className="text-[10px] text-slate-400 block leading-none">
                Low Latency WebRTC
              </span>
            </div>
          </button>

          <div className="flex items-center gap-6 text-sm font-medium text-slate-400">
            <span className="px-3 py-1 bg-white/5 border border-white/10 rounded-full text-xs text-indigo-300 hidden sm:inline-block">Low Latency v2.4</span>
            <div className="flex items-center gap-2 text-xs text-slate-400 border-l border-white/10 pl-4">
              <Shield className="w-3.5 h-3.5 text-indigo-400" />
              <span className="hidden md:inline">Criptografia P2P</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main viewport */}
      <main className="flex-grow py-12 flex items-center justify-center relative z-10">
        {role === "menu" && (
          <LandingMenu
            onSelectRole={(r) => setRole(r)}
            onCodeChange={(code) => setWatchCode(code)}
            watchCode={watchCode}
          />
        )}

        {role === "broadcaster" && (
          <BroadcasterView onBackToMenu={handleBackToMenu} />
        )}

        {role === "viewer" && (
          <WatcherView code={watchCode} onBackToMenu={handleBackToMenu} />
        )}
      </main>

      {/* Humble footer */}
      <footer className="border-t border-slate-950 py-6 bg-slate-950/20">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row justify-between items-center gap-4 text-[11px] text-gray-600">
          <div>
            &copy; {new Date().getFullYear()} Compartilhamento de Tela WebRTC. Todos os direitos reservados.
          </div>
          <div className="flex gap-4">
            <span>Privacidade P2P</span>
            <span>&middot;</span>
            <span>Sem Registro de Dados</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
