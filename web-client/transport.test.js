const assert = require("node:assert/strict");
const P = require("./protocol.js");

class FakeWebSocket {
  static OPEN = 1;
  constructor(url) { this.url = url; this.readyState = 0; this.sent = []; FakeWebSocket.last = this; }
  send(data) { this.sent.push(Uint8Array.from(data)); }
  close(code = 1000, reason = "") { this.readyState = 3; this.onclose?.({ code, reason }); }
  open() { this.readyState = 1; this.onopen?.(); }
  receive(bytes) { this.onmessage?.({ data: Uint8Array.from(bytes).buffer }); }
}
global.WebSocket = FakeWebSocket;

const Transport = require("./transport.js");
const client = new Transport({ url: "wss://bridge.example/game" });
const states = [];
client.addEventListener("state", e => states.push(e.detail.state));
client.connect({ username: "tester", password: "secret" }, { clientType: 3, version: "2.20" });
const ws = FakeWebSocket.last;
ws.open();

const initial = new P.Codec().push(ws.sent[0])[0];
assert.equal(initial.command, P.CMD.GET_SESSION_ID);

ws.receive(P.frame(P.CMD.GET_SESSION_ID, [1, 0x35]));
assert.equal(client.state, "waiting-login");
assert.equal(ws.sent.length, 3);

const serverReader = new P.Codec();
serverReader.setKey([0x35]);
const loginPackets = serverReader.push(new Uint8Array([...ws.sent[1], ...ws.sent[2]]));
assert.equal(loginPackets.length, 2);
assert.equal(loginPackets[0].payload[0], P.CMD.CLIENT_INFO & 255);
assert.equal(loginPackets[1].payload[0], P.CMD.LOGIN & 255);

const serverWriter = new P.Codec();
serverWriter.setKey([0x35]);
const versionFrame = P.buildNotMap(P.CMD.UPDATE_VERSION, [1, 2, 3, 4]);
ws.receive(serverWriter.encode(P.CMD.NOT_MAP, versionFrame.slice(3)));
assert.equal(client.state, "waiting-character-list");
assert.equal(ws.sent.length, 4);

const ack = serverReader.push(ws.sent[3])[0];
assert.equal(ack.command, P.CMD.NOT_MAP);
assert.equal(ack.payload[0], P.CMD.CLIENT_OK & 255);
assert.ok(states.includes("waiting-character-list"));
console.log("transport handshake tests passed");
