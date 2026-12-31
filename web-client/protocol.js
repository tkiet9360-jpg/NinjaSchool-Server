/* Ninja School H5 protocol primitives.
 * Ported from Message.java, Session.java and ServerController.java.
 * This file handles framing/encoding only; it does not implement the full game state.
 */
(function (root) {
  "use strict";

  const CMD = Object.freeze({
    LOGIN: -127, CLIENT_INFO: -125, CREATE_PLAYER: -125, SELECT_PLAYER: -126, UPDATE_VERSION: -123, UPDATE_DATA: -122, UPDATE_MAP: -121, UPDATE_SKILL: -120, UPDATE_ITEM: -119, UPDATE_VERSION_OK: -118, CLIENT_OK: -101,
    NOT_LOGIN: -29, NOT_MAP: -28, GET_SESSION_ID: -27, REQUEST_MOB_TEMPLATE: -108, REQUEST_NPCTEMPLATE: -108,
    PLAYER_MOVE: 1, SKILL_SELECT: 41, PLAYER_ATTACK_NPC: 60, PLAYER_ATTACK_PLAYER: 61, CHAT_MAP: -23, SERVER_DIALOG: -26, SERVER_ALERT: -25, SERVER_MESSAGE: -24, SUB_COMMAND: -30, TELEPORT_TRAIN: 119, MAP_INFO: -18, TREE_MAP: 117, ME_LOAD_ALL: -127
  });

  function u8(n) { return n & 255; }
  function signed(n) { return (n & 128) ? n - 256 : n; }

  // java.io.DataOutputStream.writeUTF: modified UTF-8 over UTF-16 code units.
  function writeUTF(value) {
    const s = String(value);
    const bytes = [];
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c >= 1 && c <= 0x7f) bytes.push(c);
      else if (c <= 0x7ff) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    if (bytes.length > 65535) throw new RangeError("Java UTF field exceeds 65535 bytes");
    return [bytes.length >> 8, bytes.length & 255, ...bytes];
  }

  function readUTF(bytes, offset) {
    const len = (bytes[offset] << 8) | bytes[offset + 1];
    const end = offset + 2 + len;
    if (end > bytes.length) throw new RangeError("Truncated Java UTF field");
    let out = "";
    for (let i = offset + 2; i < end;) {
      const a = bytes[i++];
      if ((a & 0x80) === 0) out += String.fromCharCode(a);
      else if ((a & 0xe0) === 0xc0) {
        if (i >= end) throw new RangeError("Invalid modified UTF-8");
        out += String.fromCharCode(((a & 0x1f) << 6) | (bytes[i++] & 0x3f));
      } else if ((a & 0xf0) === 0xe0) {
        if (i + 1 >= end) throw new RangeError("Invalid modified UTF-8");
        out += String.fromCharCode(((a & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f));
      } else throw new Error("Invalid modified UTF-8 lead byte");
    }
    return { value: out, nextOffset: end };
  }

  function payloadWriter() {
    const a = [];
    return {
      byte(v) { a.push(u8(v)); return this; },
      bool(v) { a.push(v ? 1 : 0); return this; },
      short(v) { a.push((v >>> 8) & 255, v & 255); return this; },
      int(v) { a.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); return this; },
      long(v) { let n = BigInt(v); for (let i = 7; i >= 0; i--) { a.push(Number((n >> BigInt(i * 8)) & 255n)); } return this; },
      utf(v) { a.push(...writeUTF(v)); return this; },
      raw(v) { a.push(...v); return this; },
      bytes() { return Uint8Array.from(a); }
    };
  }

  function frame(command, payload) {
    const p = payload instanceof Uint8Array ? payload : Uint8Array.from(payload || []);
    if (p.length > 65000) {
      // Session.readMessage() on this server does not implement the writer's -32 format.
      throw new RangeError("Server reader cannot accept payloads larger than 65000 bytes");
    }
    const out = new Uint8Array(3 + p.length);
    out[0] = u8(command); out[1] = (p.length >>> 8) & 255; out[2] = p.length & 255;
    out.set(p, 3);
    return out;
  }

  class Codec {
    constructor() { this.key = null; this.readCursor = 0; this.writeCursor = 0; this.buffer = new Uint8Array(0); }
    setKey(keyBytes) {
      this.key = Uint8Array.from(keyBytes);
      if (!this.key.length) throw new Error("Empty session key");
      this.readCursor = 0; this.writeCursor = 0;
    }
    xorRead(bytes) {
      if (!this.key) return Uint8Array.from(bytes);
      const out = new Uint8Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) {
        out[i] = bytes[i] ^ this.key[this.readCursor];
        this.readCursor = (this.readCursor + 1) % this.key.length;
      }
      return out;
    }
    xorWrite(bytes) {
      if (!this.key) return Uint8Array.from(bytes);
      const out = new Uint8Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) {
        out[i] = bytes[i] ^ this.key[this.writeCursor];
        this.writeCursor = (this.writeCursor + 1) % this.key.length;
      }
      return out;
    }
    push(chunk) {
      const incoming = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
      const joined = new Uint8Array(this.buffer.length + incoming.length);
      joined.set(this.buffer); joined.set(incoming, this.buffer.length); this.buffer = joined;
      const messages = [];
      while (this.buffer.length) {
        const keyed = !!this.key;
        if (this.buffer.length < 1) break;
        // The server uses -32 + command + int32 length for outbound payloads > 65000.
        // Peek without consuming the rolling XOR cursor until the whole frame arrives.
        const saved = this.readCursor;
        const first = keyed ? this.xorRead(this.buffer.subarray(0, 1))[0] : this.buffer[0];
        this.readCursor = saved;
        const large = signed(first) === -32;
        const header = large ? 6 : 3;
        if (this.buffer.length < header) break;
        let command, size;
        if (keyed) {
          const h = this.xorRead(this.buffer.subarray(0, header));
          this.readCursor = saved;
          if (large) {
            command = signed(h[1]);
            size = h[2] * 0x1000000 + h[3] * 0x10000 + h[4] * 0x100 + h[5];
          } else {
            command = signed(h[0]);
            size = (h[1] << 8) | h[2];
          }
        } else if (large) {
          command = signed(this.buffer[1]);
          size = this.buffer[2] * 0x1000000 + this.buffer[3] * 0x10000 + this.buffer[4] * 0x100 + this.buffer[5];
        } else {
          command = signed(this.buffer[0]);
          size = (this.buffer[1] << 8) | this.buffer[2];
        }
        if (!Number.isSafeInteger(size) || size < 0 || size > 67108864) {
          throw new RangeError("Invalid server packet length: " + size);
        }
        if (this.buffer.length < header + size) break;
        const packet = this.buffer.subarray(0, header + size);
        this.buffer = this.buffer.slice(header + size);
        const decoded = keyed ? this.xorRead(packet) : Uint8Array.from(packet);
        messages.push({ command: large ? signed(decoded[1]) : signed(decoded[0]), payload: decoded.slice(header) });
      }
      return messages;
    }
    encode(command, payload) { return this.xorWrite(frame(command, payload)); }
  }

  function buildClientInfo(options) {
    const o = options || {};
    const p = payloadWriter()
      .byte(o.clientType == null ? 3 : o.clientType) // GameServer.CLIENT_IPHONE
      .byte(o.typeHD == null ? 1 : o.typeHD)
      .bool(!!o.isGPRS)
      .int(o.width || 960).int(o.height || 540)
      .bool(!!o.isQwerty).bool(o.isTouch !== false)
      .utf(o.deviceName || "iPhone Safari H5")
      .byte(o.versionIp || 0).int(o.versionIphone || 1)
      .byte(o.language || 0).int(o.provider || 0)
      .utf(o.agentCode || "0").bytes();
    return wrapNotLogin(CMD.CLIENT_INFO, p);
  }

  function buildLogin(username, password, options) {
    const o = options || {};
    const p = payloadWriter().utf(username).utf(password).utf(o.version || "2.20")
      .utf(o.imei || "H5-" + (o.deviceId || "browser"))
      .utf(o.packageName || "ninja.school.h5")
      .utf(o.clientNumber || "h5").byte(o.serverId || 0).bytes();
    return wrapNotLogin(CMD.LOGIN, p);
  }

  function wrapNotLogin(subCommand, payload) {
    const p = payload instanceof Uint8Array ? payload : Uint8Array.from(payload || []);
    const body = new Uint8Array(1 + p.length); body[0] = u8(subCommand); body.set(p, 1);
    return frame(CMD.NOT_LOGIN, body);
  }

  function buildNotMap(subCommand, payload) {
    const p = payload instanceof Uint8Array ? payload : Uint8Array.from(payload || []);
    const body = new Uint8Array(1 + p.length); body[0] = u8(subCommand); body.set(p, 1);
    return frame(CMD.NOT_MAP, body);
  }

  function buildSelectPlayer(playerName) { return buildNotMap(CMD.SELECT_PLAYER, payloadWriter().utf(playerName).bytes()); }
  function buildCreatePlayer(name, gender, head) { return buildNotMap(CMD.CREATE_PLAYER, payloadWriter().utf(name).byte(gender).byte(head).bytes()); }
  function buildClientOk() { return buildNotMap(CMD.CLIENT_OK, []); }
  // Server Player.doMove reads exactly two signed shorts (x, y).
  function buildPlayerMove(x, y) { return payloadWriter().short(x).short(y).bytes(); }
  // Player.doSkillSelect reads a single signed short skill id.
  function buildSkillSelect(skillId) { if (!Number.isInteger(skillId) || skillId < -32768 || skillId > 32767) throw new RangeError("Skill ID must be a signed 16-bit integer"); return frame(CMD.SKILL_SELECT, payloadWriter().short(skillId).bytes()); }
  // ServerController routes CHAT_MAP to Player.doChatPlayer, which reads one UTF string.
  function buildChatMap(message) { return frame(CMD.CHAT_MAP, payloadWriter().utf(String(message).trim()).bytes()); }
  function parseChatMap(payload) {
    const b = payload instanceof Uint8Array ? payload : Uint8Array.from(payload || []);
    if (b.length <  6) throw new RangeError("Truncated CHAT_MAP response");
    const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const playerId = view.getInt32(0);
    const text = readUTF(b, 4);
    if (text.nextOffset !== b.length) throw new Error("Unexpected trailing CHAT_MAP bytes");
    return { playerId, message: text.value };
  }

  // Player.doAttackNpc reads one unsigned byte per target until packet end.
  function buildAttackNpc(indices) {
    if (!Array.isArray(indices) || indices.length < 1 || indices.length > 20) throw new RangeError("Select 1–20 monsters");
    const seen = new Set();
    const p = payloadWriter();
    for (const id of indices) {
      if (!Number.isInteger(id) || id < 0 || id > 255) throw new RangeError("Monster index must be an unsigned byte");
      if (seen.has(id)) throw new Error("Duplicate monster index");
      seen.add(id); p.byte(id);
    }
    return frame(CMD.PLAYER_ATTACK_NPC, p.bytes());
  }
  // Player.doAttackPlayer reads a sequence of 32-bit player IDs until packet end.
  function buildAttackPlayer(playerIds) {
    if (!Array.isArray(playerIds) || playerIds.length < 1 || playerIds.length > 20) throw new RangeError("Select 1–20 players");
    const seen = new Set();
    const p = payloadWriter();
    for (const id of playerIds) {
      if (!Number.isInteger(id) || id < -2147483648 || id > 2147483647) throw new RangeError("Player ID must be a signed 32-bit integer");
      if (seen.has(id)) throw new Error("Duplicate player ID");
      seen.add(id); p.int(id);
    }
    return frame(CMD.PLAYER_ATTACK_PLAYER, p.bytes());
  }

  function parseCharacterList(payload) {
    const b = payload instanceof Uint8Array ? payload : Uint8Array.from(payload || []);
    let p = 0;
    const need = n => { if (p + n > b.length) throw new RangeError("Truncated character list"); };
    const byte = () => { need(1); return b[p++]; };
    const short = () => { need(2); const v = (b[p] << 8) | b[p + 1]; p += 2; return v > 32767 ? v - 65536 : v; };
    const utf = () => { const r = readUTF(b, p); p = r.nextOffset; return r.value; };
    const sub = signed(byte());
    if (sub !== CMD.SELECT_PLAYER) throw new Error("Not a SELECT_PLAYER response");
    const count = byte(), characters = [];
    for (let i = 0; i < count; i++) {
      characters.push({ gender: byte(), name: utf(), className: utf(), level: byte(), head: short(), body: short(), leg: short(), weapon: short() });
    }
    return { characters, bytesRead: p, trailingBytes: b.length - p };
  }

  const api = { CMD, Codec, frame, payloadWriter, writeUTF, readUTF, wrapNotLogin, buildClientInfo, buildLogin, buildNotMap, buildSelectPlayer, buildCreatePlayer, buildClientOk, buildPlayerMove, buildSkillSelect, buildChatMap, parseChatMap, buildAttackNpc, buildAttackPlayer, parseCharacterList };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.NinjaSchoolProtocol = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
