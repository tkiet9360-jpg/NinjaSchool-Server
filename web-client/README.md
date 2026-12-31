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
