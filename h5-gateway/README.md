# Ninja School H5 TCP ↔ WebSocket Gateway

This service is a **transport bridge only**. It accepts WebSocket connections from an HTTPS browser and forwards binary bytes to one fixed Ninja School TCP server. It does not implement the game's packet protocol, login, encryption handshake, character selection, or gameplay logic.

## Environment variables

- `GAME_HOST` — publicly reachable hostname/IP of the existing Java game server.
- `GAME_PORT` — TCP port, defaults to `14444`.
- `PORT` — HTTP/WebSocket listener port, supplied by most hosts.
- `ALLOWED_ORIGINS` — optional comma-separated exact browser origins, e.g. `https://your-site.pages.dev`.
- `MAX_CLIENTS` — simultaneous connection cap, defaults to `80`.

Never put database passwords or server admin passwords in this service or in browser code.

## Routes

- `GET /health` — health/status JSON.
- `GET /ws` (WebSocket upgrade) — binary transport bridge.

## Run locally

```sh
npm install
GAME_HOST=127.0.0.1 GAME_PORT=14444 npm start
```

The browser must use `wss://` when the H5 page is served over HTTPS. The gateway host must be able to reach the game server's TCP port. A static host such as GitHub Pages or Cloudflare Pages cannot run this Node service.

## Protocol work still required

The original server's `Message` framing and `Session` encryption/key handshake must be implemented by the H5 client before real login/gameplay works. Do not send JSON movement messages to the game TCP socket. The bridge intentionally passes raw binary data unchanged.


## Two-player test mode

Open the service root URL in two browser sessions. Enter the same room code and different display names, then tap **Vào phòng 2 người**. The `/test` WebSocket room relays player positions and is capped at two players per room. This is a network synchronization test only; it is not yet connected to the Java game's login or world state. The free Render instance may sleep when idle and take time to wake.


Latest H5 test client served from the gateway root; deploy includes the current h5-client files.
