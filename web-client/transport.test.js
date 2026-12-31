const assert = require("node:assert/strict");
const P = require("./protocol.js");
require("./data.js"); // Match the browser script order so packet decoders are registered.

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
assert.throws(() => new Transport({ url: "ws://bridge.example/game" }).connect({ username: "tester", password: "secret" }), /WSS/);
assert.throws(() => new Transport({ url: "wss://bridge.example/other" }).connect({ username: "tester", password: "secret" }), /\\/game/);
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
assert.equal(client.credentials, null, "credentials must be cleared after login frame is sent");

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
assert.equal(ws.sent.length, 8);

const postLogin = serverReader.push(new Uint8Array(ws.sent.slice(3).flatMap(frame => Array.from(frame))));
assert.equal(postLogin.length, 5);
assert.equal(postLogin[0].command, P.CMD.NOT_MAP);
assert.equal(postLogin[0].payload[0], P.CMD.CLIENT_OK & 255);
assert.deepEqual(postLogin.slice(1).map(packet => packet.payload[0]), [
  P.CMD.UPDATE_DATA & 255, P.CMD.UPDATE_MAP & 255,
  P.CMD.UPDATE_SKILL & 255, P.CMD.UPDATE_ITEM & 255
]);
assert.ok(states.includes("waiting-character-list"));
console.log("transport handshake tests passed");

const moveClient = new Transport({ url: "wss://bridge.example/game" });
moveClient.socket = { readyState: FakeWebSocket.OPEN, send(data) { this.last = Uint8Array.from(data); } };
moveClient.codec.setKey([0x35]);
moveClient.moveTo(321, 144);
const moveDecoded = new P.Codec();
moveDecoded.setKey([0x35]);
const movePacket = moveDecoded.push(moveClient.socket.last)[0];
assert.equal(movePacket.command, P.CMD.PLAYER_MOVE);
assert.deepEqual(Array.from(movePacket.payload), [1, 65, 0, 144]);

const serverEvents = new Transport({ url: "wss://bridge.example/game" });
const seen = {};
for (const name of ["player-loaded", "teleport", "player-move"]) serverEvents.addEventListener(name, e => { seen[name] = e.detail; });
serverEvents.handlePacket({ command: P.CMD.SUB_COMMAND, payload: Uint8Array.from([P.CMD.ME_LOAD_ALL & 255, 9, 8]) });
assert.equal(serverEvents.state, "in-game");
assert.deepEqual(Array.from(seen["player-loaded"].payload), [9, 8]);
serverEvents.handlePacket({ command: P.CMD.TELEPORT_TRAIN, payload: Uint8Array.from([255, 0, 0, 0, 12]) });
assert.equal(seen.teleport.range, 12);
serverEvents.handlePacket({ command: P.CMD.PLAYER_MOVE, payload: Uint8Array.from([0, 0, 0, 7, 0, 40, 0, 80]) });
assert.deepEqual(seen["player-move"], { playerId: 7, x: 40, y: 80 });

const mapClient = new Transport({ url: "wss://bridge.example/game" });
let mapEvent;
mapClient.addEventListener("map-info", e => { mapEvent = e.detail; });
const mapInfoPacket = require("./protocol.js").payloadWriter()
 .byte(5).byte(2).byte(3).byte(1).utf("Làng Tre").byte(4).short(120).short(240)
 .byte(0).byte(0).byte(0).byte(0).byte(0).utf("Làng Tre").byte(0).bytes();
mapClient.handlePacket({ command: P.CMD.MAP_INFO, payload: mapInfoPacket });
assert.equal(mapEvent.mapId, 5);
assert.equal(mapEvent.playerX, 120);
assert.equal(mapEvent.displayName, "Làng Tre");

const playerClient = new Transport({ url: "wss://bridge.example/game" });
let loadedPlayer;
playerClient.addEventListener("player-loaded", e => { loadedPlayer = e.detail; });
const playerLoadPayload = require("./protocol.js").payloadWriter()
 .int(123).utf("").byte(4).byte(1).short(88).byte(9).utf("NinjaH5")
 .byte(0).byte(0).int(500).int(450).int(300).int(250).long(1000n).long(900n)
 .short(0).short(0).byte(1).short(10).short(20).short(30).int(40).int(50).short(2)
 .byte(1).short(77).int(100).int(200).int(30).byte(20).bytes();
playerClient.handlePacket({ command: P.CMD.SUB_COMMAND, payload: Uint8Array.from([P.CMD.ME_LOAD_ALL & 255,...playerLoadPayload]) });
assert.equal(loadedPlayer.name,"NinjaH5");
assert.equal(loadedPlayer.hp,450);
assert.equal(playerClient.state,"in-game");

const chatClient = new Transport({ url: "wss://bridge.example/game" });
chatClient.socket = { readyState: FakeWebSocket.OPEN, send(data) { this.last = Uint8Array.from(data); } };
chatClient.codec.setKey([0x35]);
chatClient.sendChatMap("Xin chào");
const chatReader = new P.Codec(); chatReader.setKey([0x35]);
const chatPacket = chatReader.push(chatClient.socket.last)[0];
assert.equal(chatPacket.command, P.CMD.CHAT_MAP);
assert.equal(P.readUTF(chatPacket.payload, 0).value, "Xin chào");
let receivedChat;
chatClient.addEventListener("chat", e => { receivedChat = e.detail; });
chatClient.handlePacket({ command: P.CMD.CHAT_MAP, payload: P.payloadWriter().int(9).utf("Hello").bytes() });
assert.deepEqual(receivedChat, { playerId: 9, message: "Hello" });
assert.throws(() => chatClient.sendChatMap("x".repeat(51)), /50/);
let receivedNpcAttack,receivedPlayerAttack;
chatClient.addEventListener("player-attack-npc",e=>{receivedNpcAttack=e.detail;});
chatClient.addEventListener("player-attack-player",e=>{receivedPlayerAttack=e.detail;});
chatClient.handlePacket({command:P.CMD.PLAYER_ATTACK_NPC,payload:P.payloadWriter().int(44).byte(6).byte(0).byte(2).bytes()});
assert.deepEqual(receivedNpcAttack,{playerId:44,skillId:6,mobIndexes:[0,2],bytesRead:7,trailingBytes:0});
chatClient.handlePacket({command:P.CMD.PLAYER_ATTACK_PLAYER,payload:P.payloadWriter().int(55).byte(8).int(44).bytes()});
assert.deepEqual(receivedPlayerAttack,{playerId:55,skillId:8,targetPlayerIds:[44],bytesRead:9,trailingBytes:0});


const skillClient = new Transport({ url: "wss://bridge.example/game" });
skillClient.socket = { readyState: FakeWebSocket.OPEN, send(data) { this.last = Uint8Array.from(data); } };
skillClient.codec.setKey([0x41]);
skillClient.selectSkill(123);
const skillReader = new P.Codec(); skillReader.setKey([0x41]);
const selectedSkill = skillReader.push(skillClient.socket.last)[0];
assert.equal(selectedSkill.command, P.CMD.SKILL_SELECT);
assert.equal(new DataView(selectedSkill.payload.buffer).getInt16(0), 123);
assert.throws(() => skillClient.selectSkill(40000), /signed 16-bit/);

const combatClient = new Transport({ url: "wss://bridge.example/game" });
combatClient.socket = { readyState: FakeWebSocket.OPEN, send(data) { this.last = Uint8Array.from(data); } };
combatClient.codec.setKey([0x2a]);
combatClient.attackNpc([1, 3]);
const combatReader = new P.Codec(); combatReader.setKey([0x2a]);
let combatPacket = combatReader.push(combatClient.socket.last)[0];
assert.equal(combatPacket.command, P.CMD.PLAYER_ATTACK_NPC);
assert.deepEqual(Array.from(combatPacket.payload), [1, 3]);
combatClient.attackPlayer([99]);
const playerCombatReader = new P.Codec(); playerCombatReader.setKey([0x2a]);
combatPacket = playerCombatReader.push(combatClient.socket.last)[0];
assert.equal(combatPacket.command, P.CMD.PLAYER_ATTACK_PLAYER);
assert.equal(new DataView(combatPacket.payload.buffer).getInt32(0), 99);

const treeTransport = new Transport({ url: "wss://bridge.example/game" });
let treeEvent;
treeTransport.addEventListener("tree-map", e => { treeEvent = e.detail; });
treeTransport.handlePacket({ command: P.CMD.TREE_MAP, payload: P.payloadWriter().byte(0).byte(0).byte(0).byte(0).bytes() });
assert.deepEqual(treeEvent.behind,[]);
assert.deepEqual(treeEvent.middle,[]);
assert.deepEqual(treeEvent.top,[]);

const mobRequestClient = new Transport({ url: "wss://bridge.example/game" });
mobRequestClient.socket = { readyState: FakeWebSocket.OPEN, send(data) { this.last = Uint8Array.from(data); } };
mobRequestClient.codec.setKey([0x22]);
mobRequestClient.requestMobTemplate(240);
const mobRequestReader = new P.Codec(); mobRequestReader.setKey([0x22]);
const mobRequestPacket = mobRequestReader.push(mobRequestClient.socket.last)[0];
assert.equal(mobRequestPacket.command, P.CMD.NOT_MAP);
assert.deepEqual(Array.from(mobRequestPacket.payload), [P.CMD.REQUEST_MOB_TEMPLATE & 255, 240]);
assert.throws(() => mobRequestClient.requestMobTemplate(256), /Invalid mob template/);

const mobResponseClient = new Transport({ url: "wss://bridge.example/game" });
let mobTemplateEvent;
mobResponseClient.addEventListener("mob-template", e => { mobTemplateEvent = e.detail; });
const mobResponse = P.payloadWriter().short(12).byte(0).byte(0).bool(false).int(0).bytes();
mobResponseClient.handlePacket({ command: P.CMD.REQUEST_MOB_TEMPLATE, payload: mobResponse });
assert.equal(mobTemplateEvent.templateId, 12);
assert.equal(mobTemplateEvent.trailingBytes, 0);
