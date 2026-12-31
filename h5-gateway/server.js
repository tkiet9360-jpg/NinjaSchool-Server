const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const net = require("node:net");
const { WebSocketServer, WebSocket } = require("ws");

const PORT = Number(process.env.PORT || 8080);
const GAME_HOST = process.env.GAME_HOST || "";
const GAME_PORT = Number(process.env.GAME_PORT || 14444);
const MAX_CLIENTS = Number(process.env.MAX_CLIENTS || 80);
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "")
  .split(",").map(v => v.trim()).filter(Boolean);

if (GAME_HOST && (!Number.isInteger(GAME_PORT) || GAME_PORT < 1 || GAME_PORT > 65535)) {
  console.error("GAME_PORT must be a valid TCP port.");
  process.exit(1);
}

let active = 0;
const rooms = new Map();
const TEST_ROOM_LIMIT = 2;
const CLIENT_DIR = path.resolve(__dirname, "../web-client");
const DATA_DIR = path.resolve(__dirname, "../data");

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    return res.end(JSON.stringify({
      ok: true, service: "ninja-school-h5-gateway",
      mode: GAME_HOST ? "game-and-two-player-test" : "two-player-test-only",
      gameConfigured: Boolean(GAME_HOST), active, max: MAX_CLIENTS,
      testRooms: rooms.size, testPlayers: [...rooms.values()].reduce((n, r) => n + r.size, 0)
    }));
  }
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (pathname.startsWith("/data/")) {
    const filePath = path.resolve(DATA_DIR, "." + pathname.slice(5));
    if (!filePath.startsWith(DATA_DIR + path.sep)) { res.writeHead(403); return res.end("Forbidden"); }
    const ext = path.extname(filePath).toLowerCase();
    const types = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".txt": "text/plain; charset=utf-8", ".json": "application/json", ".bin": "application/octet-stream" };
    const contentType = types[ext] || (ext ? null : "application/octet-stream");
    if (!contentType) { res.writeHead(404); return res.end("Not found"); }
    return fs.readFile(filePath, (err, data) => {
      if (err) { res.writeHead(404); return res.end("Asset not found"); }
      res.writeHead(200, { "content-type": contentType, "cache-control": "public, max-age=86400" });
      res.end(data);
    });
  }
  const clientPath = pathname === "/two-player-test" ? "/two-player-test.html" : pathname;
  const filePath = path.resolve(CLIENT_DIR, "." + (clientPath === "/" ? "/index.html" : clientPath));
  if (!filePath.startsWith(CLIENT_DIR + path.sep)) { res.writeHead(403); return res.end("Forbidden"); }
  const ext = path.extname(filePath).toLowerCase();
  const types = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon"
  };
  const contentType = types[ext];
  if (!contentType) { res.writeHead(404); return res.end("Not found"); }
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); return res.end("Client file not found"); }
    res.writeHead(200, { "content-type": contentType, "cache-control": ext === ".html" ? "no-cache" : "public, max-age=3600" });
    res.end(data);
  });
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024, perMessageDeflate: false });
const allowedOrigin = req => {
  const origin = req.headers.origin;
  return !ALLOWED_ORIGINS.length || (origin && ALLOWED_ORIGINS.includes(origin));
};

function roomSnapshot(room) {
  return [...room.values()].map(p => ({
    id: p.id, name: p.name, x: p.x, y: p.y, face: p.face, moving: p.moving
  }));
}
function sendJson(ws, value) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(value));
}
function broadcastRoom(room, value, except = null) {
  for (const player of room.values()) if (player.ws !== except) sendJson(player.ws, value);
}
function leaveTestRoom(player) {
  if (!player || !player.room) return;
  const room = rooms.get(player.room);
  if (!room) return;
  room.delete(player.id);
  broadcastRoom(room, { type: "players", players: roomSnapshot(room) });
  if (!room.size) rooms.delete(player.room);
  player.room = null;
}

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url, "http://localhost");
  if (!["/ws", "/test"].includes(url.pathname)) {
    socket.write("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
    return socket.destroy();
  }
  if (!allowedOrigin(req)) {
    socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
    return socket.destroy();
  }
  if (active >= MAX_CLIENTS) {
    socket.write("HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n");
    return socket.destroy();
  }
  if (url.pathname === "/ws" && !GAME_HOST) {
    socket.write("HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n");
    return socket.destroy();
  }
  wss.handleUpgrade(req, socket, head, ws => wss.emit("connection", ws, req, url.pathname));
});

wss.on("connection", (ws, req, pathname) => {
  active++;
  let closed = false;
  let testPlayer = null;
  let tcp = null;
  const finish = () => {
    if (closed) return;
    closed = true;
    active = Math.max(0, active - 1);
    if (testPlayer) leaveTestRoom(testPlayer);
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) ws.close();
    if (tcp && !tcp.destroyed) tcp.destroy();
  };

  if (pathname === "/test") {
    ws.on("message", (data, isBinary) => {
      if (isBinary) {
        sendJson(ws, { type: "error", message: "Phòng thử chỉ nhận dữ liệu JSON." });
        return;
      }
      let msg;
      try { msg = JSON.parse(data.toString()); } catch { return sendJson(ws, { type: "error", message: "Dữ liệu không hợp lệ." }); }

      if (msg.type === "join") {
        if (testPlayer) return sendJson(ws, { type: "error", message: "Bạn đã ở trong phòng." });
        const roomCode = String(msg.room || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 16);
        const name = String(msg.name || "Ninja").trim().replace(/[<>]/g, "").slice(0, 18) || "Ninja";
        if (!roomCode) return sendJson(ws, { type: "error", message: "Nhập mã phòng." });
        let room = rooms.get(roomCode);
        if (!room) { room = new Map(); rooms.set(roomCode, room); }
        if (room.size >= TEST_ROOM_LIMIT) return sendJson(ws, { type: "error", message: "Phòng đã đủ 2 người." });
        const id = Math.random().toString(36).slice(2, 10);
        testPlayer = { id, name, room: roomCode, ws, x: room.size ? 0.72 : 0.28, y: 0, face: room.size ? -1 : 1, moving: false };
        room.set(id, testPlayer);
        sendJson(ws, { type: "joined", id, room: roomCode, players: roomSnapshot(room), capacity: TEST_ROOM_LIMIT });
        broadcastRoom(room, { type: "players", players: roomSnapshot(room) }, ws);
        return;
      }

      if (msg.type === "move" && testPlayer) {
        const room = rooms.get(testPlayer.room);
        if (!room) return;
        const x = Number(msg.x), y = Number(msg.y), face = Number(msg.face);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        testPlayer.x = Math.max(0.04, Math.min(0.96, x));
        testPlayer.y = Math.max(0, Math.min(0.6, y));
        testPlayer.face = face < 0 ? -1 : 1;
        testPlayer.moving = Boolean(msg.moving);
        broadcastRoom(room, { type: "move", player: {
          id: testPlayer.id, name: testPlayer.name, x: testPlayer.x,
          y: testPlayer.y, face: testPlayer.face, moving: testPlayer.moving
        } }, ws);
      }
    });
    ws.on("close", finish);
    ws.on("error", finish);
    ws.on("pong", () => {});
    return;
  }

  tcp = net.createConnection({ host: GAME_HOST, port: GAME_PORT });
  tcp.setNoDelay(true);
  tcp.setTimeout(120000);
  tcp.on("connect", () => sendJson(ws, { type: "transport-ready" }));
  tcp.on("data", chunk => { if (ws.readyState === WebSocket.OPEN) ws.send(chunk, { binary: true }); });
  tcp.on("timeout", finish);
  tcp.on("error", () => {
    sendJson(ws, { type: "gateway-error", message: "Không thể kết nối máy chủ game TCP." });
    finish();
  });
  ws.on("message", (data, isBinary) => {
    if (!isBinary) {
      sendJson(ws, { type: "gateway-error", message: "Gateway game chỉ nhận dữ liệu nhị phân." });
      return finish();
    }
    if (!tcp.destroyed && tcp.writable) tcp.write(data);
  });
  ws.on("close", finish);
  ws.on("error", finish);
  tcp.on("close", finish);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`H5 gateway listening on ${PORT}; game upstream: ${GAME_HOST ? GAME_HOST + ":" + GAME_PORT : "not configured (test-only)"}`);
});
