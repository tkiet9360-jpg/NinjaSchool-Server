/* Ninja School packet transport helpers.
 * Verified against the public Java source Message.java and Session.java.
 * Does not implement login credentials, account registration, or game UI.
 */
(function (root) {
  "use strict";
  const CMD_GET_SESSION_ID = -27;
  let key = null;
  let readIndex = 0;
  let writeIndex = 0;
  let buffer = new Uint8Array(0);

  function xorByte(value, direction) {
    if (!key) return value & 255;
    const index = direction === "read" ? readIndex++ : writeIndex++;
    if (direction === "read") readIndex %= key.length;
    else writeIndex %= key.length;
    return (value ^ key[index % key.length]) & 255;
  }

  function encodeFrame(command, payload) {
    payload = payload || new Uint8Array(0);
    if (!(payload instanceof Uint8Array)) payload = new Uint8Array(payload);
    if (payload.length > 65000) {
      throw new RangeError("Large FULL_SIZE frames are not implemented in this verified client helper.");
    }
    const raw = new Uint8Array(3 + payload.length);
    raw[0] = command & 255;
    raw[1] = (payload.length >>> 8) & 255;
    raw[2] = payload.length & 255;
    raw.set(payload, 3);
    if (key) for (let i = 0; i < raw.length; i++) raw[i] = xorByte(raw[i], "write");
    return raw;
  }

  function requestSessionKey() {
    // First request is unencrypted: command -27, unsigned-short payload length 0.
    return encodeFrame(CMD_GET_SESSION_ID, new Uint8Array(0));
  }

  function append(chunk) {
    const next = new Uint8Array(buffer.length + chunk.length);
    next.set(buffer);
    next.set(chunk, buffer.length);
    buffer = next;
  }

  function readFrames(chunk) {
    append(chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk));
    const frames = [];
    while (buffer.length >= 3) {
      // Do not advance the stream cipher until a complete frame is buffered.
      const header = buffer.slice(0, 3);
      let command, size;
      if (!key) {
        command = header[0] > 127 ? header[0] - 256 : header[0];
        size = (header[1] << 8) | header[2];
      } else {
        const decoded = new Uint8Array(3);
        let ri = readIndex;
        for (let i = 0; i < 3; i++) {
          decoded[i] = header[i] ^ key[(ri + i) % key.length];
        }
        command = decoded[0] > 127 ? decoded[0] - 256 : decoded[0];
        if (command === -31) {
          size = (decoded[1] << 8) | decoded[2];
          if (size & 0x8000) size -= 0x10000;
        } else {
          size = (decoded[1] << 8) | decoded[2];
        }
      }
      if (size < 0 || size > 65000) throw new Error("Invalid/unsupported packet length: " + size);
      const total = 3 + size;
      if (buffer.length < total) break;
      const raw = buffer.slice(0, total);
      buffer = buffer.slice(total);
      let plain;
      if (key) {
        plain = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) plain[i] = xorByte(raw[i], "read");
      } else plain = raw;

      const cmd = plain[0] > 127 ? plain[0] - 256 : plain[0];
      const payload = plain.slice(3);
      if (cmd === CMD_GET_SESSION_ID && !key) {
        if (payload.length < 2 || payload[0] !== 1) {
          throw new Error("Unexpected session-key response format.");
        }
        key = new Uint8Array([payload[1]]);
        readIndex = 0;
        writeIndex = 0;
        frames.push({ command: cmd, payload, sessionKeyReceived: true });
      } else {
        frames.push({ command: cmd, payload, sessionKeyReceived: false });
      }
    }
    return frames;
  }

  function reset() {
    key = null; readIndex = 0; writeIndex = 0; buffer = new Uint8Array(0);
  }

  root.NinjaSchoolProtocol = Object.freeze({
    CMD_GET_SESSION_ID,
    requestSessionKey,
    encodeFrame,
    readFrames,
    reset,
    hasSessionKey: () => !!key
  });
})(window);
