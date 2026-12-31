# Ninja School H5 client (prototype)

This is an early browser-playable canvas prototype intended for mobile Safari in landscape orientation.

## Run
Open `index.html` from a static web host. Controls: hold ◀ / ▶ to move, NHẢY to jump, ĐÁNH to test the attack pose. Keyboard arrows, Space, Z/X also work.

## Current status
- Canvas scene and touch controls are implemented.
- This is not yet the original Ninja School client and does not connect to the Java game server.
- Multiplayer, login, maps, inventory, skills, NPCs, original sprites and server protocol integration are not implemented yet.

## Server integration notes
The Java server currently accepts player gameplay over a raw TCP socket (default port 14444), not browser WebSocket. The admin socket (default 19999) is not the player protocol. A WebSocket gateway or a server transport adaptation is required before a browser client can connect. The existing packet framing, encryption handshake, login flow and command handlers must be ported and tested before enabling real accounts.

## New transport work
A binary WebSocket-to-TCP bridge skeleton is now in [`websocket-bridge/`](../tree/h5-client/websocket-bridge). Verified protocol notes are in [`docs/h5-protocol-porting.md`](../blob/h5-client/docs/h5-protocol-porting.md). The bridge is not deployed and the browser client does not yet send the game's login sequence.

## Protocol port progress
- Added `protocol.js`: Java-compatible modified UTF-8 fields, standard packet framing, nested NOT_LOGIN packet helper, and rolling XOR codec.
- Added `protocol.test.js` with regression checks for framing, modified UTF-8, encryption, and fragmented WebSocket chunks. Run with Node.js: `node protocol.test.js`.
- Confirmed from the Java source: the first request is GET_SESSION_ID; the server returns a one-byte session key in an unencrypted GET_SESSION_ID response. Subsequent packets use the rolling XOR key. CLIENT_INFO and LOGIN are subcommands inside NOT_LOGIN (-29).
- Confirmed CLIENT_INFO field order: clientType byte, typeHD byte, GPRS boolean, width int, height int, qwerty boolean, touch boolean, deviceName UTF, versionIp byte, versionIphone int, language byte, provider int, agentCode UTF.
- LOGIN begins with username UTF, password UTF, and version UTF, followed by optional IMEI UTF, package-name UTF, client-number UTF, and server-id byte.
- Important limitation: the server's large-packet reader has a special legacy branch that does not straightforwardly match the writer's 4-byte large-length format. Large packet support is intentionally not claimed as complete.
- The codec is loaded by the page but is not yet wired to a live login UI or server endpoint. No live server connection has been made or tested.

## Browser transport progress
- Added `transport.js`, a browser WebSocket transport that requests the session key, applies the rolling XOR codec, sends CLIENT_INFO and LOGIN, and surfaces server packets/messages to the page.
- It expects a separately deployed **WSS** bridge URL. No bridge URL is bundled, and the transport has not been tested against a running game server.
- The first server response after login is `UPDATE_VERSION`, containing version and appearance-part data. The client currently reports this packet but does not parse it or finish the client-ready/update-data sequence.
- Character protocol details verified from the Java handlers: SELECT_PLAYER carries a Java UTF character name; CREATE_PLAYER carries UTF name, gender byte, and head-id byte. Character list response is SELECT_PLAYER with count then gender/name/class/level and four part IDs per character.
- Do not use a real account until the bridge is secured and the protocol has been tested end-to-end. The bridge must not be exposed as an unauthenticated public TCP proxy.

- The browser transport now recognizes the server's `NOT_MAP` envelope and its `UPDATE_VERSION` / `SELECT_PLAYER` subcommands. Character-list decoding is implemented for the verified server response layout. `CLIENT_OK` is also wrapped inside `NOT_MAP`, matching the Java dispatcher.
- The client still does not decode the large version/data/map/item/skill payloads or render the real character/map assets. Do not treat the prototype as a playable complete client yet.
