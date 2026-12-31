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
assert.equal(messages[0].payload[0], P.CMD.LOGIN);
assert.equal(P.readUTF(messages[0].payload, 1).value, "player");

// Fragmented WebSocket chunks must not consume the rolling XOR cursor early.
const c2 = new P.Codec(), s2 = new P.Codec();
c2.setKey([0x5a]); s2.setKey([0x5a]);
const wire = c2.encode(P.CMD.NOT_LOGIN, [P.CMD.CLIENT_INFO, 1, 2, 3]);
assert.equal(s2.push(wire.slice(0, 2)).length, 0);
const result = s2.push(wire.slice(2));
assert.equal(result.length, 1);
assert.equal(result[0].payload[0], P.CMD.CLIENT_INFO);

const ci = P.buildClientInfo({ width: 390, height: 844 });\nconst login = P.buildLogin("tester", "abc123");\nconst outer = new P.Codec();\nconst ciMessage = outer.push(ci)[0];\nconst loginMessage = outer.push(login)[0];\nassert.equal(ciMessage.command, P.CMD.NOT_LOGIN);\nassert.equal(ciMessage.payload[0], P.CMD.CLIENT_INFO);\nassert.equal(loginMessage.payload[0], P.CMD.LOGIN);\nassert.equal(P.readUTF(loginMessage.payload, 1).value, "tester");\n\nconsole.log("protocol tests passed");
