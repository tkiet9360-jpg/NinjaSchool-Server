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
      if (!/^wss:\/\//i.test(this.url) && !/^ws:\/\//i.test(this.url)) {
        throw new Error("Bridge URL must start with wss:// or ws://");
      }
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
      ws.onopen = () => {
        this.setState("waiting-session-key");
        ws.send(P.frame(P.CMD.GET_SESSION_ID, []));
      };
      ws.onmessage = event => {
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
        this.setState("disconnected", { code: event.code, reason: event.reason });
      };
    }
    send(bytes) {
      if (!this.socket || this.socket.readyState !== WebSocket.OPEN) throw new Error("WebSocket is not connected");
      this.socket.send(bytes);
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
        this.send(this.codec.encode(P.CMD.NOT_LOGIN, P.buildLogin(this.credentials.username, this.credentials.password, this.clientOptions).slice(3)));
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
    createCharacter(name, gender, head) {
      this.send(this.codec.encode(P.CMD.NOT_MAP, P.buildCreatePlayer(name, gender, head).slice(3)));
    }
    close() {
      this.closedByUser = true;
      if (this.socket) this.socket.close(1000, "client close");
      this.setState("closing");
    }
  }

  root.NinjaSchoolTransport = NinjaSchoolTransport;
  if (typeof module !== "undefined" && module.exports) module.exports = NinjaSchoolTransport;
})(typeof globalThis !== "undefined" ? globalThis : this);
