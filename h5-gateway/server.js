const http = require("node:http");
const net = require("node:net");
const { WebSocketServer, WebSocket } = require("ws");

const PORT = Number(process.env.PORT || 8080);
const GAME_HOST = process.env.GAME_HOST;
const GAME_PORT = Number(process.env.GAME_PORT || 14444);
const MAX_CLIENTS = Number(process.env.MAX_CLIENTS || 80);
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "")
  .split(",").map(v => v.trim()).filter(Boolean);

if (!GAME_HOST) {
  console.error("Missing GAME_HOST. Set it to the reachable Ninja School TCP server hostname.");
  process.exit(1);
}
if (!Number.isInteger(GAME_PORT) || GAME_PORT < 1 || GAME_PORT > 65535) {
  console.error("GAME_PORT must be a valid TCP port.");
  process.exit(1);
}

let active = 0;
const server = http.createServer((req, res) => {
  if (req.url === "/health" || req.url === "/") {
    res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    return res.end(JSON.stringify({ ok: true, service: "ninja-school-h5-gateway", active, max: MAX_CLIENTS }));
  }
  res.writeHead(404); res.end("Not found");
});

const wss = new WebSocketServer({
  noServer: true,
  maxPayload: 64 * 1024,
  perMessageDeflate: false
});

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname !== "/ws") {
    socket.write("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
    return socket.destroy();
  }
  const origin = req.headers.origin;
  if (ALLOWED_ORIGINS.length && (!origin || !ALLOWED_ORIGINS.includes(origin))) {
    socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
    return socket.destroy();
  }
  if (active >= MAX_CLIENTS) {
    socket.write("HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n");
    return socket.destroy();
  }
  wss.handleUpgrade(req, socket, head, ws => wss.emit("connection", ws, req));
});

wss.on("connection", ws => {
  active++;
  let closed = false;
  const tcp = net.createConnection({ host: GAME_HOST, port: GAME_PORT });
  const finish = () => {
    if (closed) return;
    closed = true;
    active = Math.max(0, active - 1);
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) ws.close();
    if (!tcp.destroyed) tcp.destroy();
  };

  tcp.setNoDelay(true);
  tcp.setTimeout(120000);
  tcp.on("connect", () => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "transport-ready" }));
    }
  });
  tcp.on("data", chunk => {
    if (ws.readyState === WebSocket.OPEN) ws.send(chunk, { binary: true });
  });
  tcp.on("timeout", () => finish());
  tcp.on("error", err => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "gateway-error", message: "Không thể kết nối máy chủ game TCP." }));
    }
    finish();
  });
  ws.on("message", (data, isBinary) => {
    if (!isBinary) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "gateway-error", message: "Gateway chỉ nhận dữ liệu nhị phân của giao thức game." }));
      }
      return finish();
    }
    if (!tcp.destroyed && tcp.writable) tcp.write(data);
  });
  ws.on("close", finish);
  ws.on("error", finish);
  tcp.on("close", finish);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`H5 gateway listening on ${PORT}; upstream ${GAME_HOST}:${GAME_PORT}`);
});
