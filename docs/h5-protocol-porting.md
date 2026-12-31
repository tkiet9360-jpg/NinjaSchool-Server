# H5 protocol porting notes

These notes are based on the current Java source in `main`. They are a source-reading checklist, not a complete client protocol specification.

## Transport

- Player gameplay uses the TCP socket configured by `server.port` (default source value: 14444).
- The separate `portWeb` (default source value: 19999) is the admin socket, not the player game transport.
- A browser cannot open a raw TCP socket. The `websocket-bridge` folder therefore forwards binary WebSocket bytes to/from the gameplay TCP socket.
- TCP is a byte stream. Browser code must buffer and parse packets; one TCP read or WebSocket message is not guaranteed to equal one game packet.

## Packet framing

The Java `Message.toByteArray()` format is:
- normal packet: 1-byte command, 2-byte payload length, then payload;
- large packet: marker byte `-32`, command byte, 4-byte length, then payload.

The server's `Session.readMessage()` reads command and length before creating a `Message`. After the session key is installed, command and payload bytes are XOR-decoded using a rotating key index. The size-header handling has a special `-31` branch and must be ported exactly from source rather than guessed.

## Session key handshake

- The server dispatches command `GET_SESSION_ID` (signed byte -27) to `ServerController.doEncrypt()`.
- The current implementation creates a one-byte random key, sends a key-response packet with the key length and key bytes, then calls `Session.setKey()`.
- The key is used in both directions with independent rotating read/write cursors.
- The H5 implementation must reproduce signed-byte behavior, packet framing and cursor reset semantics exactly. Do not replace this with a new encryption scheme if compatibility with this server is required.

## Login flow

- The server expects a session to have a valid key before most commands; otherwise it sends a version-failure dialog and disconnects.
- Login is carried as a subcommand under `NOT_LOGIN` (signed byte -29); the nested login command is signed byte -127.
- Login payload begins with UTF strings for username, password and client version, then optional device/package/client fields and a server id byte.
- The Java server checks client version ranges, account state, bans, active status and duplicate sessions. The current source has version ranges 148–220 for the listed client types.
- Never put database credentials or server command secrets in browser code.

## Next implementation tasks

1. Capture and document exact `CLIENT_INFO` payload field order and required device/client type values.
2. Port packet encoding/decoding and the XOR cursor behavior with automated byte-for-byte tests.
3. Document all responses after successful login, including update-version/data/map/skill/item synchronization.
4. Implement character list/create/select and map-entry sequence.
5. Only then connect the H5 rendering layer to authoritative player movement, combat, chat and map events.

## Current status

The canvas prototype and WebSocket-to-TCP transport bridge exist on the `h5-client` branch. The browser game is not yet authenticated or playable against the Java server.