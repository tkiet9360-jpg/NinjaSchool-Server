const assert = require("node:assert/strict");
const P = require("./protocol.js");

assert.deepEqual(Array.from(P.frame(-27, [1, 0x7a])), [229, 0, 2, 1, 122]);
const utf = P.writeUTF("Kiệt\0忍");
const decoded = P.readUTF(Uint8Array.from(utf), 0);
assert.equal(decoded.value, "Kiệt\0忍");
assert.equal(decoded.nextOffset, utf.length);

const plain = new P.Codec();
const packet = P.frame(P.CMD.GET_SESSION_ID, [1, 0x35]);
assert.equal(plain.push(packet)[0].command, P.CMD.GET_SESSION_ID);

const client = new P.Codec();
const server = new P.Codec();
client.setKey([0x35]); server.setKey([0x35]);
const outbound = client.encode(P.CMD.NOT_LOGIN, [P.CMD.LOGIN, ...P.writeUTF("player")]);
const messages = server.push(outbound);
assert.equal(messages.length, 1);
assert.equal(messages[0].command, P.CMD.NOT_LOGIN);
assert.equal(messages[0].payload[0], P.CMD.LOGIN & 255);
assert.equal(P.readUTF(messages[0].payload, 1).value, "player");

// Fragmented WebSocket chunks must not consume the rolling XOR cursor early.
const c2 = new P.Codec(), s2 = new P.Codec();
c2.setKey([0x5a]); s2.setKey([0x5a]);
const wire = c2.encode(P.CMD.NOT_LOGIN, [P.CMD.CLIENT_INFO, 1, 2, 3]);
assert.equal(s2.push(wire.slice(0, 2)).length, 0);
const result = s2.push(wire.slice(2));
assert.equal(result.length, 1);
assert.equal(result[0].payload[0], P.CMD.CLIENT_INFO & 255);

const ci = P.buildClientInfo({ width: 390, height: 844 });
const login = P.buildLogin("tester", "abc123");
const outer = new P.Codec();
const ciMessage = outer.push(ci)[0];
const loginMessage = outer.push(login)[0];
assert.equal(ciMessage.command, P.CMD.NOT_LOGIN);
assert.equal(ciMessage.payload[0], P.CMD.CLIENT_INFO & 255);
assert.equal(loginMessage.payload[0], P.CMD.LOGIN & 255);
assert.equal(P.readUTF(loginMessage.payload, 1).value, "tester");


const charPayload = P.payloadWriter().byte(P.CMD.SELECT_PLAYER).byte(1)
  .byte(0).utf("Hanzo").utf("Chưa vào môn phái").byte(1)
  .short(10).short(20).short(30).short(40).bytes();
const parsed = P.parseCharacterList(charPayload);
assert.equal(parsed.characters.length, 1);
assert.equal(parsed.characters[0].name, "Hanzo");
assert.equal(parsed.characters[0].weapon, 40);
const ready = new P.Codec();
ready.setKey([0x22]);
const readyPacket = ready.encode(P.CMD.NOT_MAP, P.buildClientOk().slice(3));
const readyServer = new P.Codec();
readyServer.setKey([0x22]);
const readyDecoded = readyServer.push(readyPacket)[0];
assert.equal(readyDecoded.command, P.CMD.NOT_MAP);
assert.equal(readyDecoded.payload[0], P.CMD.CLIENT_OK & 255);

console.log("protocol tests passed");

const move = P.buildPlayerMove(321, 144);
assert.deepEqual(Array.from(move), [1, 65, 0, 144]);

const chatFrame = P.buildChatMap("Xin chào ninja");
const chatDecoded = new P.Codec().push(chatFrame)[0];
assert.equal(chatDecoded.command, P.CMD.CHAT_MAP);
assert.equal(P.readUTF(chatDecoded.payload, 0).value, "Xin chào ninja");
const chatReply = P.payloadWriter().int(42).utf("Chào bạn!").bytes();
assert.deepEqual(P.parseChatMap(chatReply), { playerId: 42, message: "Chào bạn!" });
assert.throws(() => P.parseChatMap([0, 0, 0, 1]), /Truncated/);

const skillFrame = P.buildSkillSelect(321);
const skillPacket = new P.Codec().push(skillFrame)[0];
assert.equal(skillPacket.command, P.CMD.SKILL_SELECT);
assert.equal(new DataView(skillPacket.payload.buffer).getInt16(0), 321);
assert.throws(() => P.buildSkillSelect(40000), /signed 16-bit/);

const npcAttack = P.buildAttackNpc([0, 2, 255]);
const npcAttackPacket = new P.Codec().push(npcAttack)[0];
assert.equal(npcAttackPacket.command, P.CMD.PLAYER_ATTACK_NPC);
assert.deepEqual(Array.from(npcAttackPacket.payload), [0, 2, 255]);
assert.throws(() => P.buildAttackNpc([]), /1–20/);
assert.throws(() => P.buildAttackNpc([256]), /unsigned byte/);
assert.throws(() => P.buildAttackNpc([1, 1]), /Duplicate/);

const playerAttack = P.buildAttackPlayer([123456, -9]);
const playerAttackPacket = new P.Codec().push(playerAttack)[0];
assert.equal(playerAttackPacket.command, P.CMD.PLAYER_ATTACK_PLAYER);
assert.deepEqual(Array.from(playerAttackPacket.payload), [0, 1, 226, 64, 255, 255, 255, 247]);
assert.throws(() => P.buildAttackPlayer([]), /1–20/);
assert.throws(() => P.buildAttackPlayer([2147483648]), /signed 32-bit/);

 // Server-to-browser large frames use the six-byte -32 header. Verify encrypted,
 // fragmented delivery because TREE_MAP can contain many original PNG assets.
 const largePayload = new Uint8Array(65001);
 largePayload[0] = 117; largePayload[65000] = 93;
 const largeHeader = Uint8Array.from([224, P.CMD.TREE_MAP & 255,
   (largePayload.length >>> 24) & 255, (largePayload.length >>> 16) & 255,
   (largePayload.length >>> 8) & 255, largePayload.length & 255]);
 const largeWirePlain = new Uint8Array(largeHeader.length + largePayload.length);
 largeWirePlain.set(largeHeader); largeWirePlain.set(largePayload, largeHeader.length);
 const largeSender = new P.Codec(), largeReceiver = new P.Codec();
 largeSender.setKey([0x35, 0x12, 0x7a]); largeReceiver.setKey([0x35, 0x12, 0x7a]);
 const largeWire = largeSender.xorWrite(largeWirePlain);
 assert.equal(largeReceiver.push(largeWire.slice(0, 4)).length, 0);
 assert.equal(largeReceiver.push(largeWire.slice(4, 50000)).length, 0);
 const largeResult = largeReceiver.push(largeWire.slice(50000));
 assert.equal(largeResult.length, 1);
 assert.equal(largeResult[0].command, P.CMD.TREE_MAP);
 assert.equal(largeResult[0].payload.length, 65001);
 assert.equal(largeResult[0].payload[0], 117);
 assert.equal(largeResult[0].payload[65000], 93);

 const plainLargeReceiver = new P.Codec();
 const plainLargeResult = plainLargeReceiver.push(largeWirePlain);
 assert.equal(plainLargeResult[0].command, P.CMD.TREE_MAP);
 assert.equal(plainLargeResult[0].payload.length, 65001);
