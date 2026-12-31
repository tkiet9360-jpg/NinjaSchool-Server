"use strict";
const assert=require("node:assert/strict");
const S=require("./sprite-data.js");
function u16(v){return [(v>>8)&255,v&255];}
function i8(v){return v&255;}
const imageBytes=[...u16(2),0,...u16(12),...u16(34),...u16(56),...u16(78),3,...u16(90),...u16(120),...u16(24),...u16(32)];
const images=S.parseNinjaImageTable(Uint8Array.from(imageBytes));
assert.equal(images.length,2);
assert.deepEqual(images[0],{atlas:0,x:12,y:34,width:56,height:78});
assert.deepEqual(images[1],{atlas:3,x:90,y:120,width:24,height:32});
assert.throws(()=>S.parseNinjaImageTable(Uint8Array.from([0,1,0])),/cắt/);
assert.throws(()=>S.parseNinjaImageTable(Uint8Array.from([0,1,0,0,0,0,0,0,0,0])),/thừa/);
const partBytes=[...u16(2),2,...u16(22),i8(-4),i8(5),...Array.from({length:9},(_,i)=>[...u16(i+30),i8(i-4),i8(4-i)]).flat(),0,...Array.from({length:8},(_,i)=>[...u16(i+50),i8(i),i8(-i)]).flat()];
const parts=S.parseNinjaPartTable(Uint8Array.from(partBytes));
assert.equal(parts.length,2);
assert.equal(parts[0].type,2);
assert.equal(parts[0].frames.length,10);
assert.deepEqual(parts[0].frames[0],{imageId:22,dx:-4,dy:5});
assert.equal(parts[0].frames[9].imageId,39);
assert.equal(parts[1].type,0);
assert.equal(parts[1].frames.length,8);
assert.deepEqual(parts[1].frames[7],{imageId:57,dx:7,dy:-7});
assert.throws(()=>S.parseNinjaPartTable(Uint8Array.from([0,1,9])),/loại bộ phận/);
assert.throws(()=>S.parseNinjaPartTable(Uint8Array.from([0,1,0,0])),/cắt/);
console.log("Original nj_image and nj_part table tests passed");
