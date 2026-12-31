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
assert.throws(()=>S.parseNinjaImageTable(Uint8Array.from([0,1,0,0,0,0,0,0,0,0,0,99])),/thừa/);
const partBytes=[...u16(2),2,...u16(22),i8(-4),i8(5),...Array.from({length:9},(_,i)=>[...u16(i+30),i8(i-4),i8(4-i)]).flat(),0,...Array.from({length:8},(_,i)=>[...u16(i+50),i8(i),i8(-i)]).flat()];
const parts=S.parseNinjaPartTable(Uint8Array.from(partBytes));
assert.equal(parts.length,2);
assert.equal(parts[0].type,2);
assert.equal(parts[0].frames.length,10);
assert.deepEqual(parts[0].frames[0],{imageId:22,dx:-4,dy:5});
assert.equal(parts[0].frames[9].imageId,38);
assert.equal(parts[1].type,0);
assert.equal(parts[1].frames.length,8);
const rightPose=S.resolveStandingPose(parts,{weaponPart:0,legPart:1,headPart:1,bodyPart:0},true);
assert.deepEqual(rightPose.map(p=>p.slot),["weapon","leg","head","body"]);
assert.deepEqual(rightPose.map(p=>[p.imageId,p.xOffset,p.yOffset,p.flipX]),[
  [30,-13,-41,false],[51,-6,-8,false],[50,-10,-32,false],[30,-15,-11,false]
]);
const leftPose=S.resolveStandingPose(parts,{weaponPart:0,legPart:1,headPart:1,bodyPart:0},false);
assert.deepEqual(leftPose.map(p=>p.xOffset),[13,6,10,15]);
assert.ok(leftPose.every(p=>p.flipX));
assert.equal(S.resolveStandingPose(parts,{weaponPart:-1,legPart:-1,headPart:-1,bodyPart:-1}).length,0);
assert.equal(S.CHAR_INFO.length,30);
const walkPose=S.resolvePlayerPose(parts,{weaponPart:0,legPart:1,headPart:1,bodyPart:0},2,true);
assert.deepEqual(walkPose.map(p=>p.slot),["weapon","leg","head","body"]);
assert.deepEqual(walkPose.map(p=>[p.imageId,p.xOffset,p.yOffset]),[
  [30,-16,-45],[52,-8,-13],[51,-9,-34],[31,-12,-13]
]);
assert.deepEqual(
  S.resolvePlayerPose(parts,{weaponPart:0,legPart:1,headPart:1,bodyPart:0},2,false).map(p=>p.xOffset),
  [16,8,9,12]
);
assert.deepEqual(parts[1].frames[7],{imageId:57,dx:7,dy:-7});
assert.throws(()=>S.parseNinjaPartTable(Uint8Array.from([0,1,9])),/loại bộ phận/);
assert.throws(()=>S.parseNinjaPartTable(Uint8Array.from([0,1,0,0])),/cắt/);
const fs=require("node:fs");
const path=require("node:path");
const realImages=S.parseNinjaImageTable(fs.readFileSync(path.join(__dirname,"../data/array/nj_image")));
const realParts=S.parseNinjaPartTable(fs.readFileSync(path.join(__dirname,"../data/array/nj_part")));
assert.equal(realImages.length,3191);
assert.equal(realParts.length,282);
const realTypeCounts=realParts.reduce((counts,part)=>{counts[part.type]=(counts[part.type]||0)+1;return counts;},{});
assert.deepEqual(realTypeCounts,{"0":102,"1":84,"2":87,"3":9});
assert.equal(realParts[0].frames.length,10);
assert.equal(realParts[1].frames.length,18);
const referencedImageIds=new Set();
for(const part of realParts)for(const frame of part.frames){
  if(frame.imageId>=0&&frame.imageId<realImages.length)referencedImageIds.add(frame.imageId);
}
for(const imageId of referencedImageIds){
  const found=[1,2,3,4].some(scale=>fs.existsSync(
    path.join(__dirname,"../data/x"+scale+"/Small"+imageId+".png")
  ));
  assert.ok(found,"Missing original extracted sprite Small"+imageId+".png at all scales");
}
assert.equal(referencedImageIds.size,1568);
console.log("Original nj_image and nj_part table tests passed");
