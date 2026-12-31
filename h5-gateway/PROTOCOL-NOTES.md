# H5 packet protocol progress

Verified source:
- `Message.toByteArray()`: command byte + 2-byte big-endian payload length + payload for ordinary packets.
- `Session.readMessage()`: reads command/length/payload; after key setup each byte is XOR-decoded with a rolling key index.
- `ServerController.doEncrypt()`: handles command `GET_SESSION_ID = -27`, responds with a one-byte key length and the key bytes, then installs that key for subsequent traffic.
- In this source version the key array length is one byte, so the XOR mask repeats for every byte; read and write counters are separate.

H5 helper:
- `protocol.js` sends the initial unencrypted GET_SESSION_ID request.
- It parses framed responses, extracts the one-byte session key, and encodes/decodes ordinary packets.
- It deliberately rejects packets larger than 65,000 bytes. FULL_SIZE handling and the KEY_WINPHONE special framing are not yet implemented or verified.

Important:
- This is only a transport/framing milestone. It does not yet send CLIENT_INFO, authenticate a user, select a character, or load maps.
- Never test login using real account credentials until the client protocol has been audited end-to-end and the server is a test instance.
