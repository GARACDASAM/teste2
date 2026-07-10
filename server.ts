import express from "express";
import http from "http";
import { WebSocketServer, WebSocket } from "ws";
import path from "path";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  
  // WebSocket Server setup
  const wss = new WebSocketServer({ server });

  const rooms = new Map<string, {
    code: string;
    broadcasterId: string;
    broadcasterSocket: WebSocket;
    viewers: Map<string, WebSocket>;
  }>();

  const clients = new Map<string, {
    socket: WebSocket;
    role?: "broadcaster" | "viewer";
    roomCode?: string;
  }>();

  function generateUniqueCode(): string {
    let code = "";
    do {
      code = Math.floor(100000 + Math.random() * 900000).toString();
    } while (rooms.has(code));
    return code;
  }

  wss.on("connection", (socket) => {
    const connectionId = Math.random().toString(36).substring(2, 11);
    clients.set(connectionId, { socket });

    console.log(`[WS] Client connected: ${connectionId}`);

    socket.on("message", (rawMessage) => {
      try {
        const data = JSON.parse(rawMessage.toString());
        console.log(`[WS] Received message from ${connectionId}:`, data.type);

        switch (data.type) {
          case "register-broadcaster": {
            const code = generateUniqueCode();
            const room = {
              code,
              broadcasterId: connectionId,
              broadcasterSocket: socket,
              viewers: new Map<string, WebSocket>(),
            };
            rooms.set(code, room);
            
            const clientInfo = clients.get(connectionId);
            if (clientInfo) {
              clientInfo.role = "broadcaster";
              clientInfo.roomCode = code;
            }

            socket.send(JSON.stringify({
              type: "broadcaster-registered",
              code,
              id: connectionId,
            }));
            console.log(`[WS] Broadcaster registered under code ${code} for client ${connectionId}`);
            break;
          }

          case "join-viewer": {
            const code = data.code?.trim();
            const room = rooms.get(code);

            if (!room) {
              socket.send(JSON.stringify({
                type: "error",
                message: "Código de transmissão inválido ou transmissão inativa.",
              }));
              console.log(`[WS] Join failed: Room ${code} not found for client ${connectionId}`);
              break;
            }

            const clientInfo = clients.get(connectionId);
            if (clientInfo) {
              clientInfo.role = "viewer";
              clientInfo.roomCode = code;
            }

            room.viewers.set(connectionId, socket);

            // Confirm join to viewer
            socket.send(JSON.stringify({
              type: "viewer-joined-success",
              code,
              viewerId: connectionId,
              broadcasterId: room.broadcasterId,
            }));

            // Notify broadcaster that a viewer joined
            room.broadcasterSocket.send(JSON.stringify({
              type: "viewer-connected",
              viewerId: connectionId,
            }));

            console.log(`[WS] Viewer ${connectionId} joined room ${code}`);
            break;
          }

          case "signal": {
            const { targetId, signal } = data;
            if (!targetId) break;

            const targetClient = clients.get(targetId);
            if (targetClient) {
              targetClient.socket.send(JSON.stringify({
                type: "signal",
                senderId: connectionId,
                signal,
              }));
            }
            break;
          }

          default:
            console.log(`[WS] Unknown message type: ${data.type}`);
        }
      } catch (err) {
        console.error(`[WS] Error processing message from ${connectionId}:`, err);
      }
    });

    socket.on("close", () => {
      console.log(`[WS] Client disconnected: ${connectionId}`);
      const clientInfo = clients.get(connectionId);
      
      if (clientInfo) {
        const { role, roomCode } = clientInfo;
        
        if (role === "broadcaster" && roomCode) {
          const room = rooms.get(roomCode);
          if (room) {
            // Notify all viewers in this room that the stream ended
            room.viewers.forEach((viewerSocket) => {
              viewerSocket.send(JSON.stringify({
                type: "broadcaster-disconnected",
              }));
            });
            rooms.delete(roomCode);
            console.log(`[WS] Room ${roomCode} destroyed because broadcaster ${connectionId} disconnected`);
          }
        } else if (role === "viewer" && roomCode) {
          const room = rooms.get(roomCode);
          if (room) {
            room.viewers.delete(connectionId);
            // Notify broadcaster
            room.broadcasterSocket.send(JSON.stringify({
              type: "viewer-disconnected",
              viewerId: connectionId,
            }));
            console.log(`[WS] Viewer ${connectionId} left room ${roomCode}`);
          }
        }
      }

      clients.delete(connectionId);
    });
  });

  // REST API routes go here FIRST
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Vite integration
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const PORT = 3000;
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
