import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Tv, 
  Volume2, 
  VolumeX, 
  Maximize, 
  Minimize, 
  ArrowLeft, 
  AlertCircle, 
  Loader2, 
  Wifi, 
  Check, 
  Activity,
  Copy,
  Info
} from "lucide-react";

interface WatcherViewProps {
  code: string;
  onBackToMenu: () => void;
}

export default function WatcherView({ code, onBackToMenu }: WatcherViewProps) {
  const [status, setStatus] = useState<"idle" | "joining" | "connecting" | "watching" | "disconnected" | "error">("idle");
  const statusRef = useRef(status);
  statusRef.current = status;

  const [errorMsg, setErrorMsg] = useState<string>("");
  const [isMuted, setIsMuted] = useState<boolean>(true); // Start muted to bypass autoplay restrictions
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [streamStats, setStreamStats] = useState<{ resolution: string; fps: number }>({ resolution: "Carregando...", fps: 0 });
  const [copySuccess, setCopySuccess] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);

  useEffect(() => {
    if (code && code.length === 6) {
      connectToStream();
    } else {
      setErrorMsg("Código de transmissão inválido.");
      setStatus("error");
    }

    return () => {
      cleanup();
    };
  }, [code]);

  // Handle Fullscreen toggle
  const toggleFullscreen = () => {
    if (!containerRef.current) return;

    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch((err) => {
        console.error("Error enabling fullscreen:", err);
      });
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  // Keep fullscreen state in sync with native browser events
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  const cleanup = () => {
    console.log("Cleaning up viewer connections...");
    
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }

    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const connectToStream = () => {
    cleanup();
    setStatus("joining");
    setErrorMsg("");

    let wsUrl = "";
    const signalingUrl = (import.meta as any).env.VITE_APP_URL;
    
    if (signalingUrl && !window.location.host.includes("localhost") && !signalingUrl.includes(window.location.host)) {
      const wsProtocol = signalingUrl.startsWith("https:") ? "wss:" : "ws:";
      const cleanUrl = signalingUrl.replace(/^https?:\/\//, "");
      wsUrl = `${wsProtocol}//${cleanUrl}`;
      console.log("[Viewer] Using compiled Cloud Run signaling server fallback:", wsUrl);
    } else {
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      wsUrl = `${protocol}//${window.location.host}`;
      console.log("[Viewer] Using standard signaling server:", wsUrl);
    }

    const socket = new WebSocket(wsUrl);
    socketRef.current = socket;

    socket.onopen = () => {
      console.log("[Viewer] Connected to server. Joining room:", code);
      socket.send(JSON.stringify({
        type: "join-viewer",
        code: code,
      }));
    };

    socket.onmessage = async (event) => {
      try {
        const data = JSON.parse(event.data);
        console.log("[Viewer] WS Message:", data.type);

        switch (data.type) {
          case "viewer-joined-success": {
            const { broadcasterId } = data;
            console.log(`[Viewer] Joined room successfully! Broadcaster is: ${broadcasterId}`);
            setStatus("connecting");
            initializeWebRTC(broadcasterId);
            break;
          }

          case "signal": {
            const { senderId, signal } = data;
            const pc = pcRef.current;

            if (pc) {
              if (signal.type === "offer") {
                console.log("[Viewer] Received SDP Offer from broadcaster");
                await pc.setRemoteDescription(new RTCSessionDescription(signal));
                
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);

                socket.send(JSON.stringify({
                  type: "signal",
                  targetId: senderId,
                  signal: {
                    type: "answer",
                    sdp: answer.sdp,
                  },
                }));
                console.log("[Viewer] SDP Answer sent back to broadcaster");
              } else if (signal.type === "candidate") {
                console.log("[Viewer] Received ICE candidate from broadcaster");
                await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
              }
            }
            break;
          }

          case "broadcaster-disconnected":
            console.log("[Viewer] Broadcaster closed the stream");
            setStatus("disconnected");
            cleanup();
            break;

          case "error":
            setErrorMsg(data.message);
            setStatus("error");
            cleanup();
            break;
        }
      } catch (err) {
        console.error("[Viewer] Error processing WS message:", err);
      }
    };

    socket.onerror = (err) => {
      console.error("[Viewer] Socket error:", err);
      setErrorMsg("Falha na conexão com o servidor de sinalização (WebSocket). Plataformas estáticas como Netlify não suportam servidores backend de sinalização.");
      setStatus("error");
      cleanup();
    };

    socket.onclose = () => {
      console.log("[Viewer] Socket connection closed.");
      if (statusRef.current === "watching" || statusRef.current === "connecting" || statusRef.current === "joining") {
        setStatus("disconnected");
        cleanup();
      }
    };
  };

  const initializeWebRTC = (broadcasterId: string) => {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun2.l.google.com:19302" }
      ],
    });

    pcRef.current = pc;

    // Monitor Peer Connection State
    pc.onconnectionstatechange = () => {
      console.log("[Viewer] WebRTC State:", pc.connectionState);
      if (pc.connectionState === "connected") {
        setStatus("watching");
      } else if (pc.connectionState === "disconnected" || pc.connectionState === "failed") {
        setStatus("disconnected");
        cleanup();
      }
    };

    // Forward local ICE candidates to the broadcaster
    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current?.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({
          type: "signal",
          targetId: broadcasterId,
          signal: {
            type: "candidate",
            candidate: event.candidate,
          },
        }));
      }
    };

    // Play remote media track when it arrives
    pc.ontrack = (event) => {
      console.log("[Viewer] WebRTC Stream track arrived:", event.streams[0]);
      setStatus("watching");
      
      const remoteStream = event.streams[0];
      if (videoRef.current) {
        videoRef.current.srcObject = remoteStream;
      }

      // Try to estimate resolution and statistics from the video tracks
      const videoTrack = remoteStream.getVideoTracks()[0];
      if (videoTrack) {
        const settings = videoTrack.getSettings();
        const resStr = settings.width && settings.height 
          ? `${settings.width}x${settings.height}` 
          : "Auto HD";
        const fpsVal = settings.frameRate ? Math.round(settings.frameRate) : 30;
        setStreamStats({ resolution: resStr, fps: fpsVal });
      }
    };
  };

  // Copy code for quickly sharing with someone else while watching
  const copyCode = () => {
    navigator.clipboard.writeText(code);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-6">
      {/* Back Header */}
      <div className="mb-6 flex justify-between items-center">
        <button
          onClick={onBackToMenu}
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-purple-400" />
          Voltar ao início
        </button>

        {status === "watching" && (
          <div className="flex items-center gap-3">
            {/* Quick Room Code Display */}
            <button
              onClick={copyCode}
              className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 flex items-center gap-1.5 text-xs text-slate-300 hover:bg-white/10 transition-all cursor-pointer"
              title="Copiar código de transmissão"
            >
              <span className="font-semibold text-slate-500 font-mono">SALA:</span>
              <span className="font-mono text-purple-400 font-bold">{code}</span>
              {copySuccess ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-slate-500" />
              )}
            </button>
            
            {/* Low Latency Badge */}
            <div className="px-3 py-1.5 rounded-lg bg-purple-500/10 border border-purple-500/20 text-purple-400 text-xs font-semibold flex items-center gap-1.5 backdrop-blur-sm">
              <Activity className="w-3.5 h-3.5 animate-pulse" />
              WebRTC Ativo
            </div>
          </div>
        )}
      </div>

      {/* Main Video Container */}
      <div 
        ref={containerRef}
        className="relative aspect-video rounded-3xl overflow-hidden bg-slate-950/40 border border-white/10 shadow-2xl flex items-center justify-center group backdrop-blur-md"
      >
        {/* Native HTML5 Video Element */}
        <video
          id="watcher-video"
          ref={videoRef}
          autoPlay
          playsInline
          muted={isMuted}
          className={`w-full h-full object-contain ${status === "watching" ? "block" : "hidden"}`}
        />

        {/* Custom Video Controls overlay (Visible only when watching, on hover) */}
        {status === "watching" && (
          <div className="absolute bottom-0 inset-x-0 p-4 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-300 flex items-center justify-between z-10">
            {/* Left side: status / stats */}
            <div className="flex items-center gap-4 text-xs text-slate-300 font-medium">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span className="text-white">Assistindo</span>
              </div>
              <div className="text-slate-400 border-l border-white/10 pl-4 font-mono">
                {streamStats.resolution} @ {streamStats.fps} FPS
              </div>
            </div>

            {/* Right side: volume & fullscreen buttons */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsMuted(!isMuted)}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-white border border-white/10 transition-all cursor-pointer"
                title={isMuted ? "Ativar Áudio" : "Silenciar Áudio"}
              >
                {isMuted ? (
                  <VolumeX className="w-4 h-4 text-red-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                )}
              </button>

              <button
                onClick={toggleFullscreen}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-white border border-white/10 transition-all cursor-pointer"
                title={isFullscreen ? "Sair da Tela Cheia" : "Tela Cheia"}
              >
                {isFullscreen ? (
                  <Minimize className="w-4 h-4" />
                ) : (
                  <Maximize className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        )}

        {/* Autoplay un-mute callout overlay (floating inside video if muted and watching) */}
        {status === "watching" && isMuted && (
          <motion.button
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            onClick={() => setIsMuted(false)}
            className="absolute top-4 right-4 px-3 py-1.5 rounded-lg bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 text-xs font-semibold flex items-center gap-1.5 backdrop-blur-md hover:bg-yellow-500 hover:text-slate-950 transition-all shadow-md cursor-pointer"
          >
            <VolumeX className="w-3.5 h-3.5 animate-bounce" />
            Clique para Ativar Som
          </motion.button>
        )}

        {/* Status Screen Overlays */}
        {status !== "watching" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-950/80 backdrop-blur-sm">
            <AnimatePresence mode="wait">
              {status === "joining" && (
                <motion.div
                  key="joining"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center"
                >
                  <Loader2 className="w-10 h-10 text-purple-500 animate-spin mb-4" />
                  <h3 className="font-display text-lg font-bold text-white mb-1">
                    Conectando ao canal...
                  </h3>
                  <p className="text-slate-400 text-xs">
                    Entrando na sala de transmissão #{code}
                  </p>
                </motion.div>
              )}

              {status === "connecting" && (
                <motion.div
                  key="connecting"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center"
                >
                  <div className="relative w-12 h-12 mb-4 flex items-center justify-center">
                    <Wifi className="w-6 h-6 text-purple-400 animate-pulse" />
                    <span className="absolute inset-0 rounded-full border border-purple-500/30 animate-ping" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-white mb-1">
                    Negociando WebRTC...
                  </h3>
                  <p className="text-slate-400 text-xs max-w-xs leading-relaxed">
                    Estabelecendo conexão ponto a ponto de baixa latência diretamente com o transmissor.
                  </p>
                </motion.div>
              )}

              {status === "disconnected" && (
                <motion.div
                  key="disconnected"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="flex flex-col items-center max-w-sm"
                >
                  <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center justify-center mb-6">
                    <Tv className="w-8 h-8" />
                  </div>
                  <h3 className="font-display text-xl font-bold text-white mb-2">
                    Transmissão Encerrada
                  </h3>
                  <p className="text-slate-400 text-sm leading-relaxed mb-6">
                    O transmissor encerrou a transmissão ou a conexão de rede foi perdida.
                  </p>
                  <button
                    onClick={onBackToMenu}
                    className="px-6 py-2.5 bg-white/10 hover:bg-white/15 border border-white/10 text-white rounded-xl font-medium transition-all cursor-pointer"
                  >
                    Voltar ao Menu
                  </button>
                </motion.div>
              )}

              {status === "error" && (
                <motion.div
                  key="error"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="flex flex-col items-center max-w-sm"
                >
                  <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center justify-center mb-6">
                    <AlertCircle className="w-8 h-8" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-white mb-2">
                    Não foi possível conectar
                  </h3>
                  <p className="text-red-400/80 text-sm leading-relaxed mb-6">
                    {errorMsg || "Erro inesperado ao conectar ao servidor."}
                  </p>
                  <button
                    onClick={onBackToMenu}
                    className="px-6 py-2.5 bg-white/10 hover:bg-white/15 border border-white/10 text-white rounded-xl font-medium transition-all cursor-pointer"
                  >
                    Voltar e Tentar Outro Código
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Connection Info Panel */}
      {status === "watching" && (
        <div className="mt-6 p-4 rounded-2xl bg-white/5 border border-white/10 flex gap-4 items-start backdrop-blur-sm">
          <Info className="w-5 h-5 text-purple-400 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-400 space-y-1">
            <span className="font-semibold text-slate-200 block">Sincronização de Baixa Latência</span>
            <p>
              Graças à tecnologia de redes P2P (WebRTC), o atraso de transmissão que você vê é inferior a um piscar de olhos. Isso contorna buffering típico de plataformas de streaming padrão.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
