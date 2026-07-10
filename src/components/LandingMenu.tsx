import React from "react";
import { motion } from "motion/react";
import { Monitor, Tv, ArrowRight } from "lucide-react";
import { AppRole } from "../types";

interface LandingMenuProps {
  onSelectRole: (role: AppRole) => void;
  onCodeChange: (code: string) => void;
  watchCode: string;
}

export default function LandingMenu({
  onSelectRole,
  onCodeChange,
  watchCode,
}: LandingMenuProps) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] px-4">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="text-center max-w-xl mb-12"
      >
        <div className="inline-flex items-center gap-2 px-3 py-1 mb-4 text-xs font-medium tracking-wide text-indigo-300 uppercase rounded-full bg-indigo-500/10 border border-indigo-500/20">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-ping" />
          WebRTC em Tempo Real
        </div>
        <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white mb-4">
          Compartilhamento Instantâneo
        </h1>
        <p className="text-slate-400 text-base sm:text-lg max-w-xl mx-auto leading-relaxed">
          Transmita sua tela em tempo real para qualquer pessoa no mundo com tecnologia WebRTC de latência zero.
        </p>
      </motion.div>

      <div className="grid md:grid-cols-2 gap-8 w-full max-w-4xl px-2">
        {/* Broadcaster Option */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="group relative flex flex-col"
        >
          {/* Neon Glow underlay */}
          <div className="absolute -inset-0.5 bg-gradient-to-r from-indigo-500 to-blue-500 rounded-3xl blur opacity-20 group-hover:opacity-40 transition duration-500"></div>
          
          <div className="relative h-full flex flex-col bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 hover:border-indigo-500/50 transition-all duration-300">
            <div className="w-14 h-14 bg-indigo-500/10 rounded-2xl flex items-center justify-center mb-6 text-indigo-400 border border-indigo-500/20 group-hover:bg-indigo-500 group-hover:text-white transition-all duration-300">
              <Monitor className="w-7 h-7" />
            </div>
            <h2 className="text-2xl font-bold text-white mb-3 tracking-tight font-display">
              Transmitir Tela
            </h2>
            <p className="text-slate-400 text-sm leading-relaxed mb-8 flex-grow">
              Inicie uma nova sessão. Vamos gerar um código único e seguro para você compartilhar com os seus espectadores.
            </p>
            
            <button
              id="btn-option-transmitir"
              onClick={() => onSelectRole("broadcaster")}
              className="w-full py-4 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl transition-all shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/35 hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
            >
              Gerar Código de Acesso
            </button>
          </div>
        </motion.div>

        {/* Watcher Option */}
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="group relative flex flex-col"
        >
          {/* Neon Glow underlay */}
          <div className="absolute -inset-0.5 bg-gradient-to-r from-purple-500 to-pink-500 rounded-3xl blur opacity-20 group-hover:opacity-40 transition duration-500"></div>

          <div className="relative h-full flex flex-col bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 hover:border-purple-500/50 transition-all duration-300">
            <div className="w-14 h-14 bg-purple-500/10 rounded-2xl flex items-center justify-center mb-6 text-purple-400 border border-purple-500/20 group-hover:bg-purple-500 group-hover:text-white transition-all duration-300">
              <Tv className="w-7 h-7" />
            </div>
            <h2 className="text-2xl font-bold text-white mb-3 tracking-tight font-display">
              Assistir Transmissão
            </h2>
            <p className="text-slate-400 text-sm leading-relaxed mb-6">
              Insira o código de 6 dígitos que você recebeu para entrar instantaneamente na sala de visualização.
            </p>

            <div className="space-y-4 w-full mt-auto">
              <div className="relative">
                <input
                  id="input-landing-code"
                  type="text"
                  placeholder="Ex: 582910"
                  value={watchCode}
                  onChange={(e) => onCodeChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-center text-xl font-mono tracking-[0.2em] focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition-all placeholder:text-slate-600 text-white"
                />
              </div>
              
              <button
                id="btn-option-assistir"
                disabled={watchCode.length !== 6}
                onClick={() => onSelectRole("viewer")}
                className={`w-full py-4 font-semibold rounded-xl transition-all border flex items-center justify-center gap-2 cursor-pointer ${
                  watchCode.length === 6
                    ? "bg-purple-600 hover:bg-purple-500 text-white border-purple-500/40 shadow-lg shadow-purple-500/20 hover:scale-[1.01] active:scale-[0.99]"
                    : "bg-white/5 text-slate-500 border-white/5 cursor-not-allowed"
                }`}
              >
                Entrar na Sala
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Footer Info / Badges */}
      <div className="mt-16 flex flex-wrap justify-center items-center gap-8 sm:gap-12 text-slate-400 text-xs sm:text-sm">
        <div className="flex items-center gap-2 bg-white/5 px-3 py-1.5 rounded-full border border-white/5">
          <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span>
          <span>WebRTC P2P Direto</span>
        </div>
        <div className="flex items-center gap-2 bg-white/5 px-3 py-1.5 rounded-full border border-white/5">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
          <span>Criptografia de Ponta a Ponta</span>
        </div>
        <div className="flex items-center gap-2 bg-white/5 px-3 py-1.5 rounded-full border border-white/5">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
          <span>Baixa Latência Real</span>
        </div>
      </div>
    </div>
  );
}

