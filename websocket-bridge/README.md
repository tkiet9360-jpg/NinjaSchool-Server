# Ninja School WebSocket bridge

This service is a **transport bridge only**. It accepts binary WebSocket frames at `/game` and forwards their bytes to the Java server's raw TCP gameplay port; bytes received from TCP are sent back as binary WebSocket messages. It does not decode, modify, or reimplement the game protocol.

## Environment

| Variable | Required | Default | Meaning |
|---|---:|---:|---|
| `TCP_HOST` | yes | — | Private hostname/IP of the Java game server |
| `TCP_PORT` | no | `14444` | Java gameplay TCP port |
| `PORT` | no | `8080` | HTTP/WebSocket listener |
| `WS_PATH` | no | `/game` | WebSocket endpoint path |
| `ALLOWED_ORIGINS` | recommended | empty | Comma-separated exact browser origins |
| `MAX_CONNECTIONS` | no | `100` | Concurrent WebSocket cap |
| `MAX_BUFFER_BYTES` | no | `1048576` | Backpressure cutoff |

Health check: `GET /health`.

## Important network requirement

The Java server must be running and reachable from this bridge over a private network. Do not set `TCP_HOST` to the bridge itself. Do not expose the Java gameplay port or admin port publicly just to make the bridge work. Deploy the bridge in the same private network as the Java server where possible.

## Browser integration

Connect to `wss://YOUR-BRIDGE-HOST/game`. Send the original game packet bytes as binary WebSocket messages. Reassemble incoming binary data as a byte stream and parse the original Ninja School packet framing; WebSocket message boundaries are not guaranteed to equal game packet boundaries.

The bridge emits one JSON control message `{"type":"transport-ready"}` after its TCP socket connects. This is not the game's login success signal.

## Protocol work still required

The Java server starts a session with `GET_SESSION_ID`, creates a one-byte XOR key, and then applies the key to subsequent packet bytes. The H5 client still needs a verified implementation of the complete handshake, client-info/login payloads, server response parsing, version/data loading, character selection, map and player commands. This bridge alone does not make the current canvas prototype a compatible Ninja School client.

## Security

The Java server must remain the authority for account authentication. Use exact allowed origins and deploy only behind TLS. Origin checks are browser-side defense-in-depth, not authentication; non-browser clients can forge Origin. Add an authenticated edge or rate limiting before exposing this bridge publicly.