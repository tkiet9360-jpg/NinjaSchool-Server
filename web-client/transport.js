/* Browser transport for the Ninja School Java protocol.
 * Requires a separately deployed WSS WebSocket-to-TCP bridge.
 * Never put Java server/database credentials in this file.
 */
(function (root) {
  "use strict";
  const P = root.NinjaSchoolProtocol;
  if (!P) throw new Error("Load protocol.js before transport.js");

  class NinjaSchoolTransport extends EventTarget {
    constructor(options) {
      super();
      const o = options || {};
      this.url = o.url || "";
      this.socket = null;
      this.codec = new P.Codec();
      this.state = "idle";
      this.loginSent = false;
      this.clientOkSent = false;
      this.initialDataRequested = false;
      this.closedByUser = false;
      this.connectionTimer = null;
    }
    emit(type, detail) {
      this.dispatchEvent(new CustomEvent(type, { detail }));
    }
    setState(state, detail) {
      this.state = state;
      this.emit("state", { state, ...(detail || {}) });
    }
    connect(credentials, clientOptions) {
      if (!this.url) throw new Error("Missing WebSocket bridge URL");
      let endpoint;
      try { endpoint = new URL(this.url); } catch (_) { throw new Error("Địa chỉ cầu nối không hợp lệ."); }
      if (endpoint.protocol !== "wss:") throw new Error("Chỉ chấp nhận WSS bảo mật (wss://).");
      if (endpoint.username || endpoint.password || endpoint.hash) throw new Error("Địa chỉ WSS không được chứa thông tin đăng nhập hoặc fragment.");
      if (!endpoint.hostname || !endpoint.pathname.endsWith("/game")) throw new Error("Địa chỉ WSS phải trỏ đến đường dẫn /game.");
      if (this.socket && this.socket.readyState < 2) this.socket.close();
      this.codec = new P.Codec();
      this.loginSent = false;
      this.clientOkSent = false;
      this.initialDataRequested = false;
      this.closedByUser = false;
      this.credentials = { username: String(credentials.username || ""), password: String(credentials.password || "") };
      this.clientOptions = clientOptions || {};
      if (!this.credentials.username || !this.credentials.password) throw new Error("Enter username and password");
      this.setState("connecting");
      const ws = new WebSocket(this.url);
      this.socket = ws;
      ws.binaryType = "arraybuffer";
      const clearTimer = () => {
        if (this.connectionTimer !== null) clearTimeout(this.connectionTimer);
        this.connectionTimer = null;
      };
      const armTimer = (expectedState, message) => {
        clearTimer();
        this.connectionTimer = setTimeout(() => {
          if (this.socket !== ws || ws.readyState >= 2 || this.state !== expectedState) return;
          this.emit("error", { message });
          this.setState("timeout");
          ws.close(4000, "protocol timeout");
        }, 15000);
      };
      ws.onopen = () => {
        this.setState("waiting-session-key");
        armTimer("waiting-session-key", "Máy chủ không gửi khóa phiên sau 15 giây.");
        ws.send(P.frame(P.CMD.GET_SESSION_ID, []));
      };
      ws.onmessage = event => {
        if (this.state === "waiting-session-key" || this.state === "waiting-login") clearTimer();
        if (!(event.data instanceof ArrayBuffer)) {
          this.emit("error", { message: "Bridge must return binary WebSocket frames" });
          return;
        }
        try {
          const packets = this.codec.push(new Uint8Array(event.data));
          for (const packet of packets) this.handlePacket(packet);
        } catch (error) {
          this.emit("error", { message: error.message });
          this.setState("protocol-error");
          ws.close();
        }
      };
      ws.onerror = () => this.emit("error", { message: "WebSocket connection failed; check bridge URL, TLS and server logs" });
      ws.onclose = event => {
        clearTimer();
        this.credentials = null;
        this.setState("disconnected", { code: event.code, reason: event.reason });
      };
    }
    send(bytes) {
      if (!this.socket || this.socket.readyState !== WebSocket.OPEN) throw new Error("WebSocket is not connected");
      this.socket.send(bytes);
    }
    requestMobTemplate(templateId) {
      if (!Number.isInteger(templateId) || templateId < 0 || templateId > 255) throw new RangeError("Invalid mob template id");
      this.send(this.codec.encode(P.CMD.NOT_MAP, [P.CMD.REQUEST_MOB_TEMPLATE, templateId]));
    }
    handlePacket(packet) {
      if (packet.command === P.CMD.GET_SESSION_ID && this.state === "waiting-session-key") {
        if (packet.payload.length < 2) throw new Error("Invalid session-key response");
        const n = packet.payload[0];
        if (!n || packet.payload.length < n + 1) throw new Error("Invalid session-key length");
        this.codec.setKey(packet.payload.slice(1, 1 + n));
        this.setState("sending-client-info");
        this.send(this.codec.encode(P.CMD.NOT_LOGIN, P.buildClientInfo(this.clientOptions).slice(3)));
        this.setState("waiting-login");
        if (this.connectionTimer !== null) clearTimeout(this.connectionTimer);
        const loginSocket = this.socket;
        this.connectionTimer = setTimeout(() => {
          if (this.socket !== loginSocket || loginSocket.readyState >= 2 || this.state !== "waiting-login") return;
          this.emit("error", { message: "Máy chủ không phản hồi đăng nhập sau 15 giây." });
          this.setState("timeout");
          loginSocket.close(4000, "login timeout");
        }, 15000);
        const loginPacket = this.codec.encode(P.CMD.NOT_LOGIN, P.buildLogin(this.credentials.username, this.credentials.password, this.clientOptions).slice(3));
        this.send(loginPacket);
        // The password is no longer needed after the login frame is sent.
        this.credentials = null;
        this.loginSent = true;
        this.emit("login-sent", {});
        return;
      }
      if (packet.command === P.CMD.NOT_MAP && packet.payload.length > 0 && (packet.payload[0] & 255) === (P.CMD.UPDATE_VERSION & 255)) {
        this.setState("version-data-received");
        this.emit("packet", { command: packet.command, subCommand: P.CMD.UPDATE_VERSION, payload: packet.payload.slice(1), label: "UPDATE_VERSION", note: "Server version and appearance metadata received." });
        if (!this.clientOkSent) {
          this.send(this.codec.encode(P.CMD.NOT_MAP, P.buildClientOk().slice(3)));
          this.clientOkSent = true;
          this.setState("waiting-character-list");
          this.emit("client-ok-sent", {});
          this.requestInitialData();
        }
        return;
      }
      if (packet.command === P.CMD.NOT_MAP && packet.payload.length > 0 && root.NinjaSchoolData) {
        const sub = packet.payload[0] & 255;
        const decoders = new Map([
          [P.CMD.UPDATE_DATA & 255, ["data", root.NinjaSchoolData.parseData]],
          [P.CMD.UPDATE_ITEM & 255, ["items", root.NinjaSchoolData.parseItem]],
          [P.CMD.UPDATE_MAP & 255, ["maps", root.NinjaSchoolData.parseMap]],
          [P.CMD.UPDATE_SKILL & 255, ["skills", root.NinjaSchoolData.parseSkill]]
        ]);
        const entry = decoders.get(sub);
        if (entry) {
          try {
            const decoded = entry[1](packet.payload);
            this.emit(entry[0], decoded);
            this.emit("packet", { command: packet.command, subCommand: sub, label: "DECODED_" + entry[0].toUpperCase(), decoded });
          } catch (error) {
            this.emit("error", { message: "Could not decode server " + entry[0] + " data: " + error.message });
          }
          return;
        }
      }
      if (packet.command === P.CMD.SUB_COMMAND && packet.payload.length > 0) {
        const sub = packet.payload[0] & 255;
        if (sub === (P.CMD.ME_LOAD_ALL & 255)) {
          this.setState("in-game");
          try {
            const decoded = root.NinjaSchoolData ? root.NinjaSchoolData.parsePlayerLoad(packet.payload.slice(1)) : { payload: packet.payload.slice(1) };
            this.emit("player-loaded", decoded);
          } catch (error) {
            this.emit("error", { message: "Could not decode player data: " + error.message });
            this.emit("player-loaded", { payload: packet.payload.slice(1) });
          }
          return;
        }
        this.emit("map-subcommand", { subCommand: sub, payload: packet.payload.slice(1) });
        return;
      }
      if (packet.command === P.CMD.REQUEST_NPCTEMPLATE) {
        try {
          if (!root.NinjaSchoolData || !root.NinjaSchoolData.parseMobTemplate) throw new Error("Mob template decoder unavailable");
          this.emit("mob-template", root.NinjaSchoolData.parseMobTemplate(packet.payload));
        } catch (error) {
          this.emit("error", { message: "Could not decode mob template: " + error.message });
        }
        return;
      }
      if (packet.command === P.CMD.TELEPORT_TRAIN) {
        if (packet.payload.length < 1) {
          this.emit("error", { message: "Invalid TELEPORT_TRAIN packet" });
          return;
        }
        const view = new DataView(packet.payload.buffer, packet.payload.byteOffset, packet.payload.byteLength);
        const type = view.getInt8(0);
        if (packet.payload.length < (type >= 0 ? 9 : 5)) {
          this.emit("error", { message: "Truncated TELEPORT_TRAIN packet" });
          return;
        }
        const detail = type >= 0
          ? { type, playerId: view.getInt32(1), x: view.getInt16(5), y: view.getInt16(7) }
          : { type, range: view.getInt32(1) };
        this.emit("teleport", detail);
        return;
      }
      if (packet.command === P.CMD.CHAT_MAP) {
        try { this.emit("chat", P.parseChatMap(packet.payload)); }
        catch (error) { this.emit("error", { message: "Could not decode chat message: " + error.message }); }
        return;
      }
      if (packet.command === P.CMD.PLAYER_ATTACK_NPC) {
        try {
          if (!root.NinjaSchoolData?.parsePlayerAttackNpc) throw new Error("Player attack decoder unavailable");
          this.emit("player-attack-npc", root.NinjaSchoolData.parsePlayerAttackNpc(packet.payload));
        } catch (error) { this.emit("error", { message: "Could not decode player attack on monsters: " + error.message }); }
        return;
      }
      if (packet.command === P.CMD.PLAYER_ATTACK_PLAYER) {
        try {
          if (!root.NinjaSchoolData?.parsePlayerAttackPlayer) throw new Error("Player attack decoder unavailable");
          this.emit("player-attack-player", root.NinjaSchoolData.parsePlayerAttackPlayer(packet.payload));
        } catch (error) { this.emit("error", { message: "Could not decode player-vs-player attack: " + error.message }); }
        return;
      }
      if (packet.command === 3) {
        try {
          if (!root.NinjaSchoolData) throw new Error('Player decoder unavailable');
          this.emit('player-add', root.NinjaSchoolData.parsePlayerAppearance(packet.payload));
        } catch (error) { this.emit('error', { message: 'Could not decode arriving player: ' + error.message }); }
        return;
      }
      if (packet.command === 2) {
        if (packet.payload.length !== 4) { this.emit('error', { message: 'Invalid PLAYER_REMOVE packet' }); return; }
        const view = new DataView(packet.payload.buffer, packet.payload.byteOffset, packet.payload.byteLength);
        this.emit('player-remove', { playerId:view.getInt32(0) });
        return;
      }
      if (packet.command === P.CMD.PLAYER_MOVE) {
        if (packet.payload.length < 8) {
          this.emit("error", { message: "Invalid PLAYER_MOVE packet" });
          return;
        }
        const view = new DataView(packet.payload.buffer, packet.payload.byteOffset, packet.payload.byteLength);
        this.emit("player-move", { playerId: view.getInt32(0), x: view.getInt16(4), y: view.getInt16(6) });
        return;
      }
      if (packet.command === P.CMD.MAP_INFO) {
        try {
          const decoded = root.NinjaSchoolData ? root.NinjaSchoolData.parseMapInfo(packet.payload) : { payload: packet.payload };
          this.emit("map-info", decoded);
        } catch (error) {
          this.emit("error", { message: "Could not decode map info: " + error.message });
        }
        return;
      }
      if (packet.command === P.CMD.TREE_MAP) {
        try {
          if (!root.NinjaSchoolData || !root.NinjaSchoolData.parseTreeMap) throw new Error("TREE_MAP decoder is unavailable");
          this.emit("tree-map", root.NinjaSchoolData.parseTreeMap(packet.payload));
        } catch (error) {
          this.emit("error", { message: "Could not decode map artwork: " + error.message });
        }
        return;
      }
      if (packet.command === P.CMD.NOT_MAP && packet.payload.length > 0 && (packet.payload[0] & 255) === (P.CMD.SELECT_PLAYER & 255)) {
        try { this.emit("characters", P.parseCharacterList(packet.payload)); }
        catch (error) { this.emit("error", { message: "Could not parse character list: " + error.message }); }
        return;
      }
      if (packet.command === P.CMD.SERVER_DIALOG || packet.command === P.CMD.SERVER_MESSAGE || packet.command === P.CMD.SERVER_ALERT) {
        let message = "";
        try { message = P.readUTF(packet.payload, 0).value; } catch (_) { message = "Server message received (payload not decoded)"; }
        this.emit("message", { command: packet.command, message });
        return;
      }
      this.emit("packet", { command: packet.command, payload: packet.payload, label: "SERVER_PACKET" });
    }
    requestInitialData() {
      if (this.initialDataRequested) return;
      if (!this.clientOkSent) throw new Error("CLIENT_OK has not been sent");
      const requests = [
        ["data", P.CMD.UPDATE_DATA],
        ["map", P.CMD.UPDATE_MAP],
        ["skill", P.CMD.UPDATE_SKILL],
        ["item", P.CMD.UPDATE_ITEM]
      ];
      for (const [label, command] of requests) {
        this.send(this.codec.encode(P.CMD.NOT_MAP, P.buildNotMap(command, []).slice(3)));
        this.emit("data-request-sent", { label, command });
      }
      this.initialDataRequested = true;
    }
    sendClientOk() {
      if (!this.loginSent) throw new Error("Login has not been sent");
      this.send(this.codec.encode(P.CMD.NOT_MAP, P.buildClientOk().slice(3)));
    }
    selectCharacter(name) {
      this.send(this.codec.encode(P.CMD.NOT_MAP, P.buildSelectPlayer(name).slice(3)));
    }
    selectSkill(skillId) {
      if (!Number.isInteger(skillId) || skillId < -32768 || skillId > 32767) throw new RangeError("Skill ID must be a signed 16-bit integer");
      this.send(this.codec.encode(P.CMD.SKILL_SELECT, P.buildSkillSelect(skillId).slice(3)));
    }
    attackNpc(indices) {
      this.send(this.codec.encode(P.CMD.PLAYER_ATTACK_NPC, P.buildAttackNpc(indices).slice(3)));
    }
    attackPlayer(playerIds) {
      this.send(this.codec.encode(P.CMD.PLAYER_ATTACK_PLAYER, P.buildAttackPlayer(playerIds).slice(3)));
    }
    sendChatMap(message) {
      const text = String(message || "").trim();
      if (!text) return;
      if (text.length > 50) throw new RangeError("Tin nhắn tối đa 50 ký tự theo giới hạn máy chủ");
      this.send(this.codec.encode(P.CMD.CHAT_MAP, P.buildChatMap(text).slice(3)));
    }
    moveTo(x, y) {
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < -32768 || x > 32767 || y < -32768 || y > 32767) {
        throw new RangeError("Movement coordinates must be signed 16-bit integers");
      }
      this.send(this.codec.encode(P.CMD.PLAYER_MOVE, P.buildPlayerMove(x, y)));
    }
    createCharacter(name, gender, head) {
      this.send(this.codec.encode(P.CMD.NOT_MAP, P.buildCreatePlayer(name, gender, head).slice(3)));
    }
    close() {
      this.closedByUser = true;
      if (this.connectionTimer !== null) clearTimeout(this.connectionTimer);
      this.connectionTimer = null;
      this.credentials = null;
      if (this.socket) this.socket.close(1000, "client close");
      this.setState("closing");
    }
  }

  root.NinjaSchoolTransport = NinjaSchoolTransport;
  if (typeof module !== "undefined" && module.exports) module.exports = NinjaSchoolTransport;
})(typeof globalThis !== "undefined" ? globalThis : this);
