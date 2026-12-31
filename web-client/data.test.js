const assert=require("node:assert/strict");
const P=require("./protocol.js");
const D=require("./data.js");
const w=P.payloadWriter;
const data=w().byte(P.CMD.UPDATE_DATA).byte(7);
for(const blob of [[1,2],[3],[4,5,6],[7],[8,9]]) data.int(blob.length).raw(blob);
data.byte(1).byte(2).byte(10).byte(20).byte(30).byte(40).byte(2).long(100n).long(200n);
for(let i=0;i<10;i++)data.byte(2).int(i+1).int(i+2);
data.byte(1).byte(4).byte(2).utf("Spark").short(99);
const pd=D.parseData(data.bytes());
assert.equal(pd.version,7);assert.deepEqual(Array.from(pd.assets.arrow),[1,2]);assert.deepEqual(Array.from(pd.assets.effect),[3]);assert.deepEqual(Array.from(pd.assets.image),[4,5,6]);assert.deepEqual(Array.from(pd.assets.part),[7]);assert.deepEqual(Array.from(pd.assets.skill),[8,9]);
assert.equal(pd.tasks[0][1].mapId,40);assert.equal(pd.experience[1],200n);assert.equal(pd.upgrades.maxPercents[0],10);assert.equal(pd.effects[0].name,"Spark");assert.equal(pd.trailingBytes,0);

const item=w().byte(P.CMD.UPDATE_ITEM).byte(1).byte(1).utf("HP").byte(2).short(1)
 .byte(3).byte(1).utf("Áo").utf("Mô tả").byte(5).short(12).short(13).bool(true).bytes();
const pi=D.parseItem(item);assert.equal(pi.items[0].name,"Áo");assert.equal(pi.items[0].isUpToUp,true);

const map=w().byte(P.CMD.UPDATE_MAP).byte(2).byte(1).utf("Làng").byte(1)
 .utf("Ninja").short(1).short(2).short(3).byte(1).byte(2).utf("Nói chuyện").utf("Mua")
 .byte(1).byte(4).utf("NPC").int(500).byte(6).byte(7).bytes();
const pm=D.parseMap(map);assert.equal(pm.maps[0],"Làng");assert.equal(pm.players[0].menus[0][1],"Mua");assert.equal(pm.npcs[0].hp,500);

const skill=w().byte(P.CMD.UPDATE_SKILL).byte(3).byte(1).utf("Sát thương").byte(1)
 .utf("Đạo sĩ").byte(1).byte(9).utf("Hỏa cầu").byte(5).byte(2).short(44).utf("Bắn lửa").byte(1)
 .short(100).byte(1).byte(2).short(8).int(900).short(4).short(5).byte(6).byte(1).short(700).byte(37).bytes();
const ps=D.parseSkill(skill);assert.equal(ps.classes[0].templates[0].levels[0].options[0].templateId,37);
assert.equal(ps.trailingBytes,0);
assert.throws(()=>D.parseItem([P.CMD.UPDATE_ITEM]),/Truncated/);

const appearance=w().int(321).utf("").bool(false).byte(1).byte(2).byte(0).short(17).utf("NinjaParts")
 .int(900).int(1200).byte(25).short(41).short(52).short(63).byte(-1)
 .short(700).short(800).short(0).short(0).byte(0).bool(false).bool(false).bytes();
const pa=D.parsePlayerAppearance(appearance);
assert.equal(pa.playerId,321);
assert.equal(pa.name,"NinjaParts");
assert.equal(pa.level,25);
assert.equal(pa.headPart,17);
assert.equal(pa.weaponPart,41);
assert.equal(pa.bodyPart,52);
assert.equal(pa.legPart,63);
assert.equal(pa.x,700);
assert.equal(pa.y,800);
assert.equal(pa.isMainchar,false);
assert.equal(pa.trailingBytes,0);

const oldMobPacket = w().short(12).byte(2).byte(1).int(3).raw([1,2,3])
 .bool(true).byte(2).byte(4).byte(5).byte(1).byte(2).byte(2).byte(3)
 .int(1).byte(1).byte(0).byte(10).byte(20).byte(30).byte(40)
 .short(1).byte(1).short(-3).short(5).byte(0).short(1).short(99).bytes();
const oldMob = D.parseMobTemplate(oldMobPacket);
assert.equal(oldMob.templateId,12);
assert.equal(oldMob.typeFly,2);
assert.deepEqual(Array.from(oldMob.images[0]),[1,2,3]);
assert.deepEqual(oldMob.bossMove,[4,5]);
assert.deepEqual(oldMob.bossAttack,[[2,3]]);
assert.deepEqual(oldMob.imageInfo,[{id:0,x:10,y:20,width:30,height:40}]);
assert.deepEqual(oldMob.frames,[[{dx:-3,dy:5,imageInfoId:0}]]);
assert.equal(oldMob.trailingBytes,0);

const sharedImageMob = D.parseMobTemplate(w().short(98).byte(0).byte(5).int(2).raw([7,8]).bool(false).int(0).bytes());
assert.equal(sharedImageMob.images.length,3);
assert.equal(sharedImageMob.images[0],sharedImageMob.images[1]);
assert.equal(sharedImageMob.trailingBytes,0);

const newMobPacket = w().short(240).byte(1).byte(1).int(2).raw([8,9]).bool(false)
 .int(1).byte(1).byte(0).byte(11).byte(12).byte(13).byte(14)
 .short(1).byte(1).short(-4).short(6).byte(0).byte(1).byte(0)
 .byte(2).short(0).short(1).byte(0)
 .byte(2).byte(0).byte(1)
 .byte(1).byte(2)
 .byte(1).byte(3)
 .byte(4).byte(5).byte(6).byte(1).bytes();
const newMob = D.parseMobTemplate(newMobPacket);
assert.equal(newMob.templateId,240);
assert.equal(newMob.frames[0][0].flip,1);
assert.equal(newMob.frames[0][0].onTop,0);
assert.deepEqual(newMob.sequence,[0,1]);
assert.deepEqual(newMob.frameChar,[[0,1],[2],[],[3]]);
assert.deepEqual(newMob.indexSplash,[4,5,6,6]);
assert.equal(newMob.auxImageInfoCount,1);
assert.equal(newMob.trailingBytes,0);

const npcAttack = D.parsePlayerAttackNpc(w().int(1234).byte(7).byte(2).byte(5).bytes());
assert.equal(npcAttack.playerId,1234);
assert.equal(npcAttack.skillId,7);
assert.deepEqual(npcAttack.mobIndexes,[2,5]);
assert.equal(npcAttack.trailingBytes,0);
assert.throws(()=>D.parsePlayerAttackNpc(w().int(1).byte(2).bytes()),/target list/);
const playerAttack = D.parsePlayerAttackPlayer(w().int(1234).byte(9).int(-8).int(77).bytes());
assert.equal(playerAttack.playerId,1234);
assert.equal(playerAttack.skillId,9);
assert.deepEqual(playerAttack.targetPlayerIds,[-8,77]);
assert.equal(playerAttack.trailingBytes,0);
assert.throws(()=>D.parsePlayerAttackPlayer(w().int(1).byte(2).byte(3).bytes()),/target list/);

console.log("data packet tests passed");

const mapInfo = w().byte(5).byte(2).byte(3).byte(1).utf("Làng Tre").byte(4).short(120).short(240)
 .byte(1).short(10).short(20).short(30).short(40)
 .byte(1).bool(false).bool(true).bool(false).bool(false).bool(true)
 .byte(8).byte(2).int(900).byte(12).int(1000).short(300).short(400).byte(1).byte(0).bool(false)
 .byte(1).utf("Hình nộm").short(500).short(600)
 .byte(1).byte(2).short(700).short(800).byte(5)
 .byte(1).short(9).short(10).short(11).short(12)
 .utf("Làng Tre - Khu 4").byte(2).byte(3).byte(4).bytes();
const mi=D.parseMapInfo(mapInfo);
assert.equal(mi.name,"Làng Tre");assert.equal(mi.mobs[0].maxHp,1000);assert.equal(mi.mobs[0].dir,1);
assert.equal(mi.npcs[0].templateId,5);assert.equal(mi.items[0].templateId,10);
assert.deepEqual(mi.standIndexes,[3,4]);assert.equal(mi.trailingBytes,0);

const playerLoad=w().int(123).utf("Clan Lá").byte(2).byte(4).byte(1).short(88).byte(9).utf("NinjaTest")
 .byte(3).byte(1).int(5000).int(4200).int(3000).int(2500).long(987654321n).long(123456789n)
 .short(100).short(200).byte(2).short(30).short(40).short(50).int(600).int(700).short(8)
 .byte(2).short(11).short(12).int(1000).int(2000).int(300).byte(30).byte(99).bytes();
const pl=D.parsePlayerLoad(playerLoad);
assert.equal(pl.name,"NinjaTest");assert.equal(pl.clanType,2);assert.equal(pl.hp,4200);
assert.deepEqual(pl.skillIds,[11,12]);assert.equal(pl.bagCapacity,30);assert.equal(pl.remaining.length,1);

const treePacket = P.payloadWriter().byte(1).short(42).int(4).raw([137,80,78,71]).byte(1).byte(42).byte(2).byte(3).byte(0).byte(1).byte(42).byte(4).byte(5).bytes();
const treeDecoded = D.parseTreeMap(treePacket);
assert.equal(treeDecoded.images[0].id,42);
assert.deepEqual(Array.from(treeDecoded.images[0].bytes),[137,80,78,71]);
assert.deepEqual(treeDecoded.behind,[{id:42,x:2,y:3}]);
assert.deepEqual(treeDecoded.top,[{id:42,x:4,y:5}]);
