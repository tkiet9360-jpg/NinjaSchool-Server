"use strict";

const http = require("node:http");
const net = require("node:net");
const { WebSocketServer, WebSocket } = require("ws");

const PORT = Number(process.env.PORT || 8080);
const TCP_HOST = process.env.TCP_HOST;
const TCP_PORT = Number(process.env.TCP_PORT || 14444);
const PATH = process.env.WS_PATH || "/game";
const MAX_CONNECTIONS = Number(process.env.MAX_CONNECTIONS || 100);
const MAX_BUFFER = Number(process.env.MAX_BUFFER_BYTES || 1024 * 1024);
const allowedOrigins = new Set(
  (process.env.ALLOWED_ORIGINS || "")
    .split(",").map(v => v.trim()).filter(Boolean)
);

if (!TCP_HOST) {
  console.error("Missing TCP_HOST. Set it to the private address of the Java game server.");
  process.exit(1);
}
if (!allowedOrigins.size) {
  console.error("Missing ALLOWED_ORIGINS. Refusing to run an unauthenticated public WebSocket-to-TCP relay.");
  process.exit(1);
}
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error("PORT must be a valid TCP port.");
  process.exit(1);
}
if (!Number.isInteger(MAX_CONNECTIONS) || MAX_CONNECTIONS < 1 || !Number.isInteger(MAX_BUFFER) || MAX_BUFFER < 1024) {
  console.error("MAX_CONNECTIONS and MAX_BUFFER_BYTES must be positive safe limits.");
  process.exit(1);
}
if (!Number.isInteger(TCP_PORT) || TCP_PORT < 1 || TCP_PORT > 65535) {
  console.error("TCP_PORT must be a valid TCP port.");
  process.exit(1);
}

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, service: "ninja-school-ws-bridge" }));
    return;
  }
  res.writeHead(404);
  res.end("Not found");
});

const wss = new WebSocketServer({
  noServer: true,
  clientTracking: true,
  maxPayload: 64 * 1024,
  perMessageDeflate: false
});

server.on("upgrade", (req, socket, head) => {
  let pathname;
  try { pathname = new URL(req.url, "http://localhost").pathname; }
  catch { socket.destroy(); return; }

  if (pathname !== PATH) {
    socket.write("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
    socket.destroy();
    return;
  }

  const origin = req.headers.origin;
  if (allowedOrigins.size && (!origin || !allowedOrigins.has(origin))) {
    socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
    socket.destroy();
    return;
  }

  if (wss.clients.size >= MAX_CONNECTIONS) {
    socket.write("HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n");
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, ws => wss.emit("connection", ws, req));
});

wss.on("connection", (ws) => {
  const tcp = net.createConnection({ host: TCP_HOST, port: TCP_PORT });
  let closed = false;
  let tcpConnected = false;
  const connectTimer = setTimeout(() => {
    if (!tcpConnected && ws.readyState === WebSocket.OPEN) ws.close(1011, "Game server connection timed out");
    tcp.destroy();
  }, 8000);

  const finish = () => {
    if (closed) return;
    closed = true;
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
      ws.close(1011, "Game server connection closed");
    }
    tcp.destroy();
  };

  tcp.setNoDelay(true);
  tcp.setKeepAlive(true, 30000);
  // Do not send an application-level "ready" frame here. The browser
  // transport expects every binary frame to be a Java game-protocol packet;
  // readiness is established by the server's GET_SESSION_ID response.
  // TCP is a byte stream: each chunk is forwarded as binary data. The browser
  // must reassemble the game's own packet framing across WebSocket messages.
  tcp.on("connect", () => { tcpConnected = true; clearTimeout(connectTimer); });
  tcp.on("data", chunk => {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > MAX_BUFFER) {
      finish();
      return;
    }
    ws.send(chunk, { binary: true }, err => { if (err) finish(); });
  });

  ws.on("message", (data, isBinary) => {
    if (!isBinary) {
      // Only a tiny JSON ping is accepted as a control message.
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === "ping" && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "pong" }));
        }
      } catch {}
      return;
    }
    if (!tcp.destroyed && tcp.writable) {
      if (tcp.writableLength > MAX_BUFFER) {
        finish();
        return;
      }
      tcp.write(data, err => { if (err) finish(); });
    }
  });

  ws.on("close", () => tcp.end());
  ws.on("error", finish);
  tcp.on("error", () => {
    clearTimeout(connectTimer);
    if (ws.readyState === WebSocket.OPEN) ws.close(1011, "Cannot reach game server");
  });
  tcp.on("close", () => { clearTimeout(connectTimer); finish(); });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Ninja School WS bridge listening on :${PORT}`);
  console.log(`WebSocket path: ${PATH}; TCP target: ${TCP_HOST}:${TCP_PORT}`);
});

function shutdown() {
  for (const ws of wss.clients) ws.close(1001, "Server shutting down");
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);