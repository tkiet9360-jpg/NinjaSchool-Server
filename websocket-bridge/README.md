# Ninja School WebSocket-to-TCP bridge

This Node.js service proxies **binary WebSocket frames** to the Java game's raw TCP socket. It does not implement game logic, authentication, accounts, or matchmaking.

## Configuration

Required:
- `TCP_HOST`: reachable private hostname/IP of the Java game server.
- `ALLOWED_ORIGINS`: comma-separated exact browser origins. The bridge refuses to start if this is empty, to avoid exposing an unrestricted TCP relay.

Optional:
- `TCP_PORT`: Java game TCP port (default `14444`).
- `PORT`: HTTP/WebSocket listener port (default `8080`).
- `WS_PATH`: WebSocket path (default `/game`).
- `MAX_CONNECTIONS`: concurrent WebSocket limit (default `100`).
- `MAX_BUFFER_BYTES`: backpressure threshold (default `1048576`).

## Endpoints

- `GET /health`: process health only; it does **not** prove the Java game server is reachable.
- `wss://<host>/game`: binary game transport. Deploy behind a TLS-terminating host/proxy.

## Important deployment requirements

1. Run the Java game server and this bridge on a network where the bridge can reach the Java TCP listener.
2. Keep the Java TCP port private; do not expose it directly to the public internet.
3. Configure `ALLOWED_ORIGINS` to the exact H5 origin. Origin filtering is not user authentication.
4. Add an authentication/rate-limiting layer before allowing public users. The bridge now requires an explicit origin allowlist and gives up if the Java TCP connection does not open within 8 seconds. The game protocol credentials are sent through the encrypted game-protocol handshake, but the bridge itself is only a byte proxy.
5. The bridge forwards TCP byte chunks as binary WebSocket frames. The browser protocol codec must reassemble fragmented game packets.
6. The bridge sends no synthetic "ready" payload. The browser starts the session handshake on WebSocket open and waits for the Java server's `GET_SESSION_ID` response.

## Local run

```sh
npm install
TCP_HOST=127.0.0.1 TCP_PORT=14444 ALLOWED_ORIGINS=https://your-h5-site.example npm start
```

A successful `/health` response means only that this bridge process is running. End-to-end login requires a reachable, correctly configured Java server and a compatible client build.
