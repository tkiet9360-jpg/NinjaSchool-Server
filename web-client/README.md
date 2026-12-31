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
- Tracks the main character's decoded appearance parts and applies server-authoritative movement updates to both the local player and known remote players; rendering still uses temporary markers until the original player-part image composition format is verified.
- Experimental map renderer that reads original binary map files, loads individual `Small{id}.png` tile images from the original `data/x1`–`data/x4` assets, selects an image scale using device pixel ratio, draws server-provided map entities, and displays other players from decoded join/leave/movement packets using temporary labeled markers. NPCs and monsters load their original sequential `data/npcX1`–`data/npcX4/<templateId>/<frame>.png` images and cycle through the frames when available; missing frames stop the animation cleanly, and missing sprites fall back to a labeled marker. Missing tile images fall back to diagnostic colors. This is not yet the original client's complete atlas/layer renderer.
- Unit tests for protocol framing, data decoders, browser transport handshake, original binary map parsing, and device-pixel-ratio asset scale selection.

## Not implemented or not verified

- No live Java server or WSS bridge is deployed by this repository.
- No end-to-end account login or character creation/selection has been tested against a running server.
- Original animated player/NPC/mob sprites and animation (other players currently use temporary markers), complete original terrain/layer rendering, inventory, quests, shops, and the full multiplayer experience are not finished. The current HUD is populated from selected decoded player packets only.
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
node web-client/map-renderer.test.js
```

GitHub Actions runs these unit tests on pushes to `h5-client`. A green test run validates only the tested code paths; it does not mean that a live server, login, or full gameplay is working.

## Safety

Do not enter a valuable or reused password into an unverified bridge. Use a test account until TLS, bridge access controls, the Java server, and end-to-end protocol behavior have been checked.


Player appearance packets are decoded and tested for the original head, weapon, body, and leg part IDs. The binary `data/array/nj_part` table is retained as an original asset; its proprietary record layout and the exact part-image composition rules are not yet verified, so the client does not guess at player sprite assembly.
