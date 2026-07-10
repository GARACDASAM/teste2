export type AppRole = "menu" | "broadcaster" | "viewer";

export interface SignalMessage {
  type: "signal";
  senderId?: string;
  targetId?: string;
  signal: any;
}

export interface WebRTCStreamState {
  status: "idle" | "capturing" | "ready" | "streaming" | "error";
  code?: string;
  errorMsg?: string;
  activeViewersCount: number;
}

export interface WebRTCViewerState {
  status: "idle" | "joining" | "connecting" | "watching" | "disconnected" | "error";
  errorMsg?: string;
}
