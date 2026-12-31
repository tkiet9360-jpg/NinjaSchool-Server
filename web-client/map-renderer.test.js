"use strict";
const assert = require("node:assert/strict");
const { parseMapBytes, applyPlayerAppearance, applyPlayerMove } = require("./map-renderer.js");

const parsed = parseMapBytes(Uint8Array.from([3, 2, 0, 1, 255, 4, 5, 6]));
assert.equal(parsed.width, 3);
assert.equal(parsed.height, 2);
assert.deepEqual(Array.from(parsed.tiles), [0, 1, 255, 4, 5, 6]);
assert.throws(() => parseMapBytes(Uint8Array.from([0, 2, 1, 2])), /Kích thước/);
assert.throws(() => parseMapBytes(Uint8Array.from([2, 2, 1, 2, 3])), /Kích thước/);
assert.throws(() => parseMapBytes(Uint8Array.from([2, 2, 1, 2, 3, 4, 5])), /Kích thước/);
assert.throws(() => parseMapBytes(Uint8Array.from([2, 2])), /không hợp lệ/);
console.log("Map binary parser tests passed");

assert.deepEqual(require("./map-renderer.js").assetScales(1), [1, 4, 3, 2]);
assert.deepEqual(require("./map-renderer.js").assetScales(2), [3, 4, 2, 1]);
assert.deepEqual(require("./map-renderer.js").assetScales(3), [4, 3, 2, 1]);
assert.deepEqual(require("./map-renderer.js").assetScales(0), [1, 4, 3, 2]);
const mobPlacement=require("./map-renderer.js").mobPlacement;
assert.deepEqual(mobPlacement({x:100,y:200,dir:1},40,30),{x:80,y:170,flip:false});
assert.deepEqual(mobPlacement({x:100,y:200,dir:-1},40,30),{x:80,y:170,flip:true});
assert.deepEqual(mobPlacement({x:100,y:200},40,30),{x:80,y:170,flip:false});
assert.equal(mobPlacement({x:100,y:200},0,30),null);
assert.equal(mobPlacement({x:NaN,y:200},40,30),null);



const state = { player:{x:0,y:0}, mainPlayerId:null, mainPlayerAppearance:null, players:new Map() };
assert.equal(applyPlayerAppearance(state, {
  playerId:101, isMainchar:true, x:120, y:240,
  headPart:7, weaponPart:3, bodyPart:12, legPart:14, level:25
}), true);
assert.equal(state.mainPlayerId,101);
assert.deepEqual(state.player,{x:120,y:240});
assert.equal(state.mainPlayerAppearance.headPart,7);
assert.equal(state.mainPlayerAppearance.headPart,7);
assert.equal(state.mainPlayerAppearance.weaponPart,3);
assert.equal(state.mainPlayerAppearance.bodyPart,12);
assert.equal(state.mainPlayerAppearance.legPart,14);
assert.equal(applyPlayerMove(state,{playerId:101,x:144,y:264}),true);
assert.equal(state.mainPlayerAppearance.facingRight,true);
assert.deepEqual(state.player,{x:144,y:264});
assert.equal(applyPlayerMove(state,{playerId:101,x:120,y:264}),true);
assert.equal(state.mainPlayerAppearance.facingRight,false);
assert.ok(state.mainPlayerAppearance.movingUntil>Date.now());
assert.equal(state.mainPlayerAppearance.x,120);

assert.equal(applyPlayerAppearance(state,{
  playerId:202, isMainchar:false, x:300, y:360, name:"Ninja",
  headPart:9, weaponPart:10, bodyPart:11, legPart:12
}),true);
assert.deepEqual(
  {head:state.players.get(202).headPart,weapon:state.players.get(202).weaponPart,
   body:state.players.get(202).bodyPart,leg:state.players.get(202).legPart},
  {head:9,weapon:10,body:11,leg:12}
);
assert.equal(applyPlayerMove(state,{playerId:202,x:324,y:384}),true);
assert.equal(state.players.get(202).facingRight,true);
assert.equal(applyPlayerMove(state,{playerId:202,x:300,y:384}),true);
assert.equal(state.players.get(202).facingRight,false);
assert.ok(state.players.get(202).movingUntil>Date.now());
assert.deepEqual(
  {x:state.players.get(202).x,y:state.players.get(202).y},
  {x:300,y:384}
);
assert.equal(applyPlayerMove(state,{playerId:999,x:1,y:2}),false);
assert.equal(applyPlayerAppearance(state,{playerId:NaN,isMainchar:true,x:0,y:0}),false);
console.log("Main and remote player state tests passed");
