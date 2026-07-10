import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Monitor, 
  Tv, 
  Copy, 
  Check, 
  Users, 
  Radio, 
  AlertCircle, 
  X, 
  ArrowLeft,
  Share2,
  Maximize2
} from "lucide-react";

interface BroadcasterViewProps {
  onBackToMenu: () => void;
}

export default function BroadcasterView({ onBackToMenu }: BroadcasterViewProps) {
  const [status, setStatus] = useState<"idle" | "capturing" | "ready" | "streaming" | "error">("idle");
  const statusRef = useRef(status);
  statusRef.current = status;

  const [code, setCode] = useState<string>("");
  const [viewersCount, setViewersCount] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [copySuccess, setCopySuccess] = useState<boolean>(false);
  const [copyLinkSuccess, setCopyLinkSuccess] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());

  // Copy share code
  const copyToClipboard = () => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  // Copy direct sharing link
  const copyShareLink = () => {
    if (!code) return;
    const link = `${window.location.origin}/?code=${code}`;
    navigator.clipboard.writeText(link);
    setCopyLinkSuccess(true);
    setTimeout(() => setCopyLinkSuccess(false), 2000);
  };

  // Stop broadcasting cleanly
  const stopBroadcasting = (keepStatus = false) => {
    console.log("Stopping transmission...");
    
    // Close and clear all Peer Connections
    peerConnectionsRef.current.forEach((pc) => {
      pc.close();
    });
    peerConnectionsRef.current.clear();
    setViewersCount(0);

    // Stop all media tracks
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    // Close socket
    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }

    if (!keepStatus) {
      setStatus("idle");
      setCode("");
    }
  };

  // Safe cleanup on unmount
  useEffect(() => {
    return () => {
      // Close all peers and media on destroy
      peerConnectionsRef.current.forEach((pc) => pc.close());
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (socketRef.current) {
        socketRef.current.close();
      }
    };
  }, []);

  const startBroadcasting = async () => {
    setErrorMsg("");
    setStatus("capturing");

    try {
      // Request screen media (display capture)
      const mediaStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          displaySurface: "monitor",
        },
        audio: true, // option to capture system/mic audio if supported/granted
      });

      streamRef.current = mediaStream;

      // Mount stream preview
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }

      // Detect native stop sharing button click in browser
      mediaStream.getVideoTracks().forEach((track) => {
        track.onended = () => {
          console.log("Media track stopped natively by the browser.");
          stopBroadcasting();
        };
      });

      setStatus("ready");

      // Connect to WebSocket signaling server
      let wsUrl = "";
      const signalingUrl = (import.meta as any).env.VITE_APP_URL;
      
      if (signalingUrl && !window.location.host.includes("localhost") && !signalingUrl.includes(window.location.host)) {
        const wsProtocol = signalingUrl.startsWith("https:") ? "wss:" : "ws:";
        const cleanUrl = signalingUrl.replace(/^https?:\/\//, "");
        wsUrl = `${wsProtocol}//${cleanUrl}`;
        console.log("Using compiled Cloud Run signaling server fallback:", wsUrl);
      } else {
        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        wsUrl = `${protocol}//${window.location.host}`;
        console.log("Using standard signaling server:", wsUrl);
      }
      
      const socket = new WebSocket(wsUrl);
      socketRef.current = socket;

      socket.onopen = () => {
        console.log("WebSocket connected. Registering broadcaster...");
        socket.send(JSON.stringify({ type: "register-broadcaster" }));
      };

      socket.onmessage = async (event) => {
        try {
          const data = JSON.parse(event.data);
          console.log("[WS] Received event on broadcaster:", data.type);

          switch (data.type) {
            case "broadcaster-registered":
              setCode(data.code);
              setStatus("streaming");
              console.log("Broadcaster registered successfully! Room code:", data.code);
              break;

            case "viewer-connected": {
              const { viewerId } = data;
              console.log(`New viewer requested WebRTC connection: ${viewerId}`);
              
              // Establish WebRTC connection with this viewer
              await createPeerConnectionForViewer(viewerId);
              break;
            }

            case "viewer-disconnected": {
              const { viewerId } = data;
              console.log(`Viewer disconnected: ${viewerId}`);
              const pc = peerConnectionsRef.current.get(viewerId);
              if (pc) {
                pc.close();
                peerConnectionsRef.current.delete(viewerId);
              }
              setViewersCount(peerConnectionsRef.current.size);
              break;
            }

            case "signal": {
              const { senderId, signal } = data;
              const pc = peerConnectionsRef.current.get(senderId);
              
              if (pc) {
                if (signal.type === "answer") {
                  console.log(`Received Answer SDP from viewer ${senderId}`);
                  await pc.setRemoteDescription(new RTCSessionDescription(signal));
                } else if (signal.type === "candidate") {
                  console.log(`Received ICE Candidate from viewer ${senderId}`);
                  await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
                }
              }
              break;
            }

            case "error":
              setErrorMsg(data.message);
              stopBroadcasting(true);
              setStatus("error");
              break;
          }
        } catch (e) {
          console.error("Error processing websocket message:", e);
        }
      };

      socket.onerror = (err) => {
        console.error("WebSocket error:", err);
        setErrorMsg("Erro de conexão (WebSocket). Se você hospedou o app em uma plataforma estática (como Netlify ou Vercel), lembre-se que elas não executam o servidor backend Node.js necessário para a sinalização WebRTC!");
        stopBroadcasting(true);
        setStatus("error");
      };

      socket.onclose = () => {
        console.log("WebSocket disconnected.");
        if (statusRef.current === "streaming" || statusRef.current === "ready") {
          setErrorMsg("A conexão com o servidor de sinalização foi perdida.");
          stopBroadcasting(true);
          setStatus("error");
        }
      };

    } catch (err: any) {
      console.error("Error getting screen capture stream:", err);
      const isPolicyDisallowed = err.name === "SecurityError" || 
                                 err.message?.toLowerCase().includes("permission") || 
                                 err.message?.toLowerCase().includes("disallowed") || 
                                 err.message?.toLowerCase().includes("policy");
      if (isPolicyDisallowed) {
        setErrorMsg("O compartilhamento de tela foi bloqueado pela política de segurança do iframe. Por favor, abra o aplicativo em uma nova aba (clicando no ícone no topo superior direito) para conceder a permissão e transmitir!");
      } else if (err.name === "NotAllowedError") {
        setErrorMsg("Permissão de compartilhamento de tela negada.");
      } else {
        setErrorMsg(`Não foi possível iniciar o compartilhamento: ${err.message || err}`);
      }
      stopBroadcasting(true);
      setStatus("error");
    }
  };

  const createPeerConnectionForViewer = async (viewerId: string) => {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun2.l.google.com:19302" }
      ],
    });

    peerConnectionsRef.current.set(viewerId, pc);
    setViewersCount(peerConnectionsRef.current.size);

    // Track state changes
    pc.onconnectionstatechange = () => {
      console.log(`PeerConnection state for ${viewerId}:`, pc.connectionState);
      if (pc.connectionState === "disconnected" || pc.connectionState === "failed" || pc.connectionState === "closed") {
        pc.close();
        peerConnectionsRef.current.delete(viewerId);
        setViewersCount(peerConnectionsRef.current.size);
      }
    };

    // Forward ICE candidates to the specific viewer
    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current?.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({
          type: "signal",
          targetId: viewerId,
          signal: {
            type: "candidate",
            candidate: event.candidate,
          },
        }));
      }
    };

    // Add media tracks
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, streamRef.current!);
      });
      console.log(`Added tracks to PeerConnection for ${viewerId}`);
    }

    // Create SDP Offer
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      
      if (socketRef.current?.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({
          type: "signal",
          targetId: viewerId,
          signal: {
            type: "offer",
            sdp: offer.sdp,
          },
        }));
        console.log(`SDP Offer sent to viewer ${viewerId}`);
      }
    } catch (e) {
      console.error(`Failed to create/send offer for ${viewerId}:`, e);
    }
  };

  const handleBack = () => {
    stopBroadcasting();
    onBackToMenu();
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-6">
      {/* Back button */}
      <div className="mb-6">
        <button
          onClick={handleBack}
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-indigo-400" />
          Voltar ao início
        </button>
      </div>

      <div className="grid lg:grid-cols-3 gap-8">
        {/* Stream Preview Column */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          <div className="relative aspect-video rounded-3xl overflow-hidden bg-slate-950/40 backdrop-blur-md border border-white/10 flex items-center justify-center shadow-2xl">
            {/* Native Video Element */}
            <video
              id="broadcaster-video"
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-contain ${status === "streaming" || status === "ready" ? "block" : "hidden"}`}
            />

            {/* Overlay if not streaming */}
            {(status === "idle" || status === "capturing" || status === "error") && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-950/80 backdrop-blur-sm">
                <AnimatePresence mode="wait">
                  {status === "idle" && (
                    <motion.div
                      key="idle"
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className="flex flex-col items-center max-w-md"
                    >
                      <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center mb-6">
                        <Monitor className="w-8 h-8" />
                      </div>
                      <h3 className="font-display text-2xl font-bold text-white mb-2 tracking-tight">
                        Pronto para Compartilhar?
                      </h3>
                      <p className="text-slate-400 text-sm leading-relaxed mb-6">
                        Ao clicar no botão abaixo, o seu navegador solicitará permissão para compartilhar sua tela ou janela com baixíssima latência.
                      </p>
                      <button
                        id="btn-start-broadcasting"
                        onClick={startBroadcasting}
                        className="px-6 py-3.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl flex items-center gap-2 shadow-lg shadow-indigo-500/20 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                      >
                        <Radio className="w-5 h-5 animate-pulse" />
                        Selecionar e Transmitir Tela
                      </button>
                    </motion.div>
                  )}

                  {status === "capturing" && (
                    <motion.div
                      key="capturing"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="flex flex-col items-center"
                    >
                      <div className="relative w-16 h-16 mb-6">
                        <div className="absolute inset-0 rounded-full border-4 border-t-indigo-500 border-r-transparent border-b-transparent border-l-transparent animate-spin" />
                        <div className="absolute inset-2 rounded-full border-4 border-b-purple-400/30 border-t-transparent border-r-transparent border-l-transparent animate-spin-reverse" />
                      </div>
                      <h3 className="font-display text-lg font-bold text-white mb-2">
                        Aguardando seleção...
                      </h3>
                      <p className="text-slate-400 text-sm">
                        Escolha qual tela ou janela deseja transmitir na janela do navegador.
                      </p>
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
                      <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/20 text-red-400 flex items-center justify-center mb-6">
                        <AlertCircle className="w-8 h-8" />
                      </div>
                      <h3 className="font-display text-lg font-bold text-white mb-2">
                        Ocorreu um erro
                      </h3>
                      <p className="text-red-400/80 text-sm leading-relaxed mb-6">
                        {errorMsg}
                      </p>
                      <button
                        id="btn-retry-broadcasting"
                        onClick={startBroadcasting}
                        className="px-6 py-2.5 bg-white/10 hover:bg-white/15 border border-white/10 text-white rounded-xl font-medium transition-all cursor-pointer"
                      >
                        Tentar Novamente
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Quick Status Pill Overlay */}
            {status === "streaming" && (
              <div className="absolute top-4 left-4 flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950/85 backdrop-blur-md border border-white/10 text-xs font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 pulsate" />
                <span className="text-slate-200 tracking-wide uppercase">Ao Vivo</span>
              </div>
            )}
          </div>

          {/* Quick instructions / Help */}
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex gap-3 items-start backdrop-blur-sm">
            <AlertCircle className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-400 leading-relaxed">
              <span className="font-semibold text-slate-200 block mb-1">Dica de Latência:</span>
              O CastStream utiliza canais de sinalização WebSockets para sincronizar os metadados e WebRTC para transmitir a imagem diretamente da sua placa de vídeo para os visualizadores conectados de forma totalmente peer-to-peer.
            </div>
          </div>
        </div>

        {/* Info / Signaling Panel */}
        <div className="flex flex-col">
          <div className="p-6 rounded-3xl bg-white/5 border border-white/10 backdrop-blur-xl shadow-xl h-full flex flex-col justify-between">
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-xl font-bold text-white mb-1">
                  Painel de Controle
                </h2>
                <p className="text-xs text-slate-400">
                  Gerencie seu sinal e acompanhe a conexão.
                </p>
              </div>

              <div className="border-t border-white/5 my-4" />

              {/* Status details */}
              <div className="space-y-4">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-slate-400">Status do Canal:</span>
                  {status === "streaming" ? (
                    <span className="font-semibold text-emerald-400 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Ativo
                    </span>
                  ) : status === "ready" ? (
                    <span className="font-semibold text-indigo-400">Pronto</span>
                  ) : (
                    <span className="font-semibold text-slate-500">Inativo</span>
                  )}
                </div>

                <div className="flex justify-between items-center text-sm">
                  <span className="text-slate-400">Espectadores:</span>
                  <span className="font-mono font-medium text-white flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-slate-500" />
                    {viewersCount}
                  </span>
                </div>
              </div>

              {/* Code section */}
              {status === "streaming" && code && (
                <div className="space-y-4 pt-4">
                  {/* Digital Code container */}
                  <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-center">
                    <label className="text-[10px] uppercase font-bold tracking-widest text-slate-400 block mb-2">
                      Código de Compartilhamento
                    </label>
                    <div className="font-display text-3xl font-extrabold text-indigo-400 tracking-widest mb-3 select-all">
                      {code}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={copyToClipboard}
                        className="py-2 px-2 bg-white/5 hover:bg-white/10 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border border-white/10 transition-all cursor-pointer"
                      >
                        {copySuccess ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            Copiado!
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-slate-400" />
                            Copiar Código
                          </>
                        )}
                      </button>

                      <button
                        onClick={copyShareLink}
                        className="py-2 px-2 bg-white/5 hover:bg-white/10 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border border-white/10 transition-all cursor-pointer"
                      >
                        {copyLinkSuccess ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            Copiado!
                          </>
                        ) : (
                          <>
                            <Share2 className="w-3.5 h-3.5 text-slate-400" />
                            Copiar Link
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 leading-normal text-center">
                    Compartilhe o código acima ou envie o link direto para que outras pessoas assistam sua tela instantaneamente.
                  </p>
                </div>
              )}
            </div>

            {/* Bottom action buttons */}
            <div className="pt-6">
              {status === "streaming" || status === "ready" ? (
                <button
                  id="btn-stop-broadcasting"
                  onClick={stopBroadcasting}
                  className="w-full py-3.5 bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white border border-red-500/20 hover:border-red-500 font-bold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  Encerrar Transmissão
                </button>
              ) : (
                <button
                  id="btn-back-main"
                  onClick={handleBack}
                  className="w-full py-3.5 bg-white/5 hover:bg-white/10 text-slate-300 font-semibold rounded-xl border border-white/10 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  Cancelar
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
