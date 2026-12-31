# Ninja School H5 client (experimental)

This branch contains an experimental browser client and a protocol adapter for the Java server. It is **not yet a complete or verified playable H5 game**.

## Open the client

Serve the repository's `web-client/` directory from a static HTTPS host, then open its `index.html` in a modern browser. On iPhone, rotate to landscape. The canvas has touch controls and keyboard controls for local demonstration.

The connect panel requires a separately deployed WSS bridge URL, a running Java game server reachable by that bridge, and a valid game account. No public server endpoint is configured in this repository.

## Implemented in this branch

- Canvas prototype with mobile touch controls and keyboard input.
- Browser-side packet framing, modified UTF-8 fields, session-key XOR codec, and size checks.
- WSS transport that starts the session-key handshake, sends CLIENT_INFO and LOGIN, and handles selected server packet types.
- Character-list packet decoder and request builders for character selection/creation.
- Decoders for selected data, map, item, skill, map-info, and player-load packet layouts.
- Experimental map renderer that reads original binary map files and shows diagnostic tile cells plus server entities. It does not yet draw the authentic tile artwork or original animated character sprites.
- Unit tests for protocol framing, data decoders, and the browser transport handshake.

## Not implemented or not verified

- No live Java server or WSS bridge is deployed by this repository.
- No end-to-end account login or character creation/selection has been tested against a running server.
- The full original client presentation, authentic terrain/tile atlas rendering, character/NPC/mob animation, inventory/skills UI, chat, combat/skill actions, quests, shops, and complete multiplayer experience are not finished.
- Some server packet layouts are only partially decoded and must be verified with real server captures before relying on them.
- The local demo movement/attack controls are not proof that real server-side movement or combat works.

## Bridge and server

The Java game server accepts the player protocol over raw TCP (default port `14444`). Browsers cannot connect to that TCP socket directly, so this client requires the Node.js binary WebSocket-to-TCP bridge in `websocket-bridge/`.

The bridge must be able to reach the Java server over a private network. Keep the Java TCP port private, terminate TLS for WSS, configure the exact H5 origin, and add suitable authentication/rate limiting before public use. The bridge's `/health` endpoint checks only that the bridge process is alive; it does not test Java server connectivity.

## Tests

From the repository root, with Node.js 20 or later:

```sh
node web-client/protocol.test.js
node web-client/data.test.js
node web-client/transport.test.js
```

GitHub Actions runs these unit tests on pushes to `h5-client`. A green test run validates only the tested code paths; it does not mean that a live server, login, or full gameplay is working.

## Safety

Do not enter a valuable or reused password into an unverified bridge. Use a test account until TLS, bridge access controls, the Java server, and end-to-end protocol behavior have been checked.
