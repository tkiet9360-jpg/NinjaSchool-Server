/* Verified decoders for NOT_MAP UPDATE_DATA / ITEM / MAP / SKILL payloads.
 * Payload arguments include the NOT_MAP subcommand as byte zero.
 */
(function (root) {
  "use strict";
  const P = root.NinjaSchoolProtocol;
  if (!P) throw new Error("Load protocol.js before data.js");

  class Reader {
    constructor(bytes) { this.b = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes || []); this.p = 0; }
    need(n) { if (!Number.isSafeInteger(n) || n < 0 || this.p + n > this.b.length) throw new RangeError("Truncated or invalid server data packet at byte " + this.p); }
    u8() { this.need(1); return this.b[this.p++]; }
    i8() { const n = this.u8(); return n > 127 ? n - 256 : n; }
    bool() { const n = this.u8(); if (n !== 0 && n !== 1) throw new Error("Invalid Java boolean"); return n === 1; }
    i16() { this.need(2); const n = (this.b[this.p] << 8) | this.b[this.p + 1]; this.p += 2; return n > 32767 ? n - 65536 : n; }
    u16() { this.need(2); const n = (this.b[this.p] << 8) | this.b[this.p + 1]; this.p += 2; return n; }
    i32() { this.need(4); const d = new DataView(this.b.buffer, this.b.byteOffset + this.p, 4); const n = d.getInt32(0); this.p += 4; return n; }
    i64() { this.need(8); const d = new DataView(this.b.buffer, this.b.byteOffset + this.p, 8); const n = d.getBigInt64(0); this.p += 8; return n; }
    utf() { const x = P.readUTF(this.b, this.p); this.p = x.nextOffset; return x.value; }
    blob() { const n = this.i32(); if (n < 0 || n > 16777216) throw new RangeError("Invalid binary blob length: " + n); this.need(n); const v = this.b.slice(this.p, this.p + n); this.p += n; return v; }
    count8(label) { return this.u8(); }
    done() { return { bytesRead: this.p, trailingBytes: this.b.length - this.p }; }
  }
  function begin(payload, command) {
    const r = new Reader(payload), sub = r.i8();
    if (sub !== command) throw new Error("Unexpected NOT_MAP subcommand " + sub + "; expected " + command);
    return r;
  }
  function intTable(r, name) { const n = r.count8(name); const values = []; for (let i=0;i<n;i++) values.push(r.i32()); return values; }

  function parseData(payload) {
    const r = begin(payload, P.CMD.UPDATE_DATA);
    const version = r.u8();
    const assets = { arrow:r.blob(), effect:r.blob(), image:r.blob(), part:r.blob(), skill:r.blob() };
    const taskCount = r.count8("task");
    const tasks = [];
    for (let i=0;i<taskCount;i++) { const n=r.count8("task entry"); const entries=[]; for(let j=0;j<n;j++) entries.push({id:r.u8(),mapId:r.u8()}); tasks.push(entries); }
    const expCount = r.count8("experience"); const experience=[]; for(let i=0;i<expCount;i++) experience.push(r.i64());
    const upgrades = {
      crystals:intTable(r,"crystals"), upClothe:intTable(r,"upClothe"), upAdorn:intTable(r,"upAdorn"),
      upWeapon:intTable(r,"upWeapon"), coinUpCrystals:intTable(r,"coinUpCrystals"),
      coinUpClothes:intTable(r,"coinUpClothes"), coinUpAdorns:intTable(r,"coinUpAdorns"),
      coinUpWeapons:intTable(r,"coinUpWeapons"), goldUps:intTable(r,"goldUps"),
      maxPercents:intTable(r,"maxPercents")
    };
    const effectCount=r.count8("effect template"), effects=[];
    for(let i=0;i<effectCount;i++) effects.push({id:r.u8(),type:r.u8(),name:r.utf(),iconId:r.i16()});
    return {version,assets,tasks,experience,upgrades,effects,...r.done()};
  }

  function parseItem(payload) {
    const r=begin(payload,P.CMD.UPDATE_ITEM), version=r.u8();
    const optionCount=r.count8("item option"), options=[];
    for(let i=0;i<optionCount;i++) options.push({name:r.utf(),type:r.u8()});
    const n=r.u16(); if(n>20000) throw new RangeError("Unreasonable item template count");
    const items=[];
    for(let i=0;i<n;i++) items.push({type:r.u8(),gender:r.u8(),name:r.utf(),description:r.utf(),level:r.u8(),iconId:r.i16(),part:r.i16(),isUpToUp:r.bool()});
    return {version,options,items,...r.done()};
  }

  function parseMap(payload) {
    const r=begin(payload,P.CMD.UPDATE_MAP), version=r.u8();
    const mapCount=r.count8("map"), maps=[]; for(let i=0;i<mapCount;i++) maps.push(r.utf());
    const playerCount=r.count8("player template"), players=[];
    for(let i=0;i<playerCount;i++) {
      const player={name:r.utf(),headId:r.i16(),bodyId:r.i16(),legId:r.i16(),menus:[]};
      const groups=r.count8("menu group");
      for(let j=0;j<groups;j++){const count=r.count8("menu item"),menu=[];for(let k=0;k<count;k++)menu.push(r.utf());player.menus.push(menu);}
      players.push(player);
    }
    const npcCount=r.count8("NPC"),npcs=[];
    for(let i=0;i<npcCount;i++) npcs.push({type:r.u8(),name:r.utf(),hp:r.i32(),rangeMove:r.u8(),speed:r.u8()});
    return {version,maps,players,npcs,...r.done()};
  }

  function parseSkill(payload) {
    const r=begin(payload,P.CMD.UPDATE_SKILL),version=r.u8();
    const optionCount=r.count8("skill option"),options=[];for(let i=0;i<optionCount;i++)options.push(r.utf());
    const classCount=r.count8("class"),classes=[];
    for(let i=0;i<classCount;i++) {
      const cls={name:r.utf(),templates:[]},templateCount=r.count8("skill template");
      for(let j=0;j<templateCount;j++) {
        const t={id:r.u8(),name:r.utf(),maxPoint:r.u8(),type:r.u8(),iconId:r.i16(),description:r.utf(),levels:[]};
        const levelCount=r.count8("skill level");
        for(let k=0;k<levelCount;k++) {
          const s={skillId:r.i16(),point:r.u8(),level:r.u8(),manaUse:r.i16(),timeReplay:r.i32(),dx:r.i16(),dy:r.i16(),maxFight:r.u8(),options:[]};
          const optionN=r.count8("skill parameter");
          for(let z=0;z<optionN;z++)s.options.push({param:r.i16(),templateId:r.u8()});
          t.levels.push(s);
        }
        cls.templates.push(t);
      }
      classes.push(cls);
    }
    return {version,options,classes,...r.done()};
  }


  // TREE_MAP: image id + int-length-prefixed image bytes, then three placement layers.
  function parseTreeMap(payload) {
    const r = new Reader(payload);
    const imageCount = r.u8(), images = [], seen = new Set();
    for (let i = 0; i < imageCount; i++) {
      const id = r.u16();
      if (seen.has(id)) throw new Error("Duplicate TREE_MAP image id " + id);
      seen.add(id);
      const bytes = r.blob();
      if (!bytes.length) throw new Error("Empty TREE_MAP image " + id);
      images.push({ id, bytes });
    }
    const readLayer = () => {
      const count = r.u8(), items = [];
      for (let i = 0; i < count; i++) items.push({ id: r.u8(), x: r.u8(), y: r.u8() });
      return items;
    };
    const behind = readLayer(), middle = readLayer(), top = readLayer();
    const end = r.done();
    if (end.trailingBytes) throw new Error("Unexpected trailing TREE_MAP bytes");
    return { images, behind, middle, top, ...end };
  }

  // Response to REQUEST_NPCTEMPLATE (-108): original image blobs and frame atlas data.
  function parseMobTemplate(payload) {
    const r = new Reader(payload);
    const templateId = r.i16();
    if (templateId < 0 || templateId > 255) throw new RangeError("Invalid mob template id");
    const typeFly = r.i8();
    const imageCount = r.u8();
    if (imageCount > 16) throw new RangeError("Unreasonable mob image count");
    const images = [];
    // Original client special-cases templates 98/99: one shared image is
    // assigned to three frame slots even though the packet count is larger.
    const imageBlobCount=(templateId===98||templateId===99)?Math.min(imageCount,1):imageCount;
    for (let i=0;i<imageBlobCount;i++) images.push(r.blob());
    if((templateId===98||templateId===99)&&images.length===1) images.push(images[0],images[0]);
    const hasBossSequences = r.bool();
    const bossMove = [], bossAttack = [];
    if (hasBossSequences) {
      const moveCount = r.u8();
      if (moveCount > 128) throw new RangeError("Unreasonable boss move sequence");
      for(let i=0;i<moveCount;i++) bossMove.push(r.i8());
      const attackCount = r.u8();
      if (attackCount > 64) throw new RangeError("Unreasonable boss attack sequence count");
      for(let i=0;i<attackCount;i++) {
        const n=r.u8();
        if(n>128) throw new RangeError("Unreasonable boss attack sequence length");
        const seq=[]; for(let j=0;j<n;j++) seq.push(r.i8());
        bossAttack.push(seq);
      }
    }
    const metadataLength = r.i32();
    if (metadataLength < 0 || metadataLength > 16777216) throw new RangeError("Invalid mob metadata length");
    const result = {templateId,typeFly,images,hasBossSequences,bossMove,bossAttack,metadataLength,
      imageInfo:[],frames:[],sequence:[],frameChar:[[],[],[],[]],indexSplash:[]};
    if (metadataLength > 0) {
      const infoCount=r.u8();
      for(let i=0;i<infoCount;i++) result.imageInfo.push({
        id:r.i8(),x:r.u8(),y:r.u8(),width:r.u8(),height:r.u8()
      });
      const frameCount=r.u16();
      if(frameCount>2048) throw new RangeError("Unreasonable mob frame count");
      for(let i=0;i<frameCount;i++) {
        const n=r.u8(),parts=[];
        if(n>128) throw new RangeError("Unreasonable mob frame component count");
        for(let j=0;j<n;j++) {
          const part={dx:r.i16(),dy:r.i16(),imageInfoId:r.i8()};
          if(templateId>=236){part.flip=r.i8();part.onTop=r.i8();}
          parts.push(part);
        }
        result.frames.push(parts);
      }
      if(templateId<236) {
        const discardCount=r.u16();
        if(discardCount>4096) throw new RangeError("Unreasonable legacy mob tail");
        for(let i=0;i<discardCount;i++) r.i16();
      } else {
        const sequenceCount=r.u8();
        for(let i=0;i<sequenceCount;i++) result.sequence.push(r.i16());
        r.i8();
        for(let m=0;m<4;m++) {
          if(m===2) continue;
          const n=r.u8(),frames=[];
          if(n>128) throw new RangeError("Unreasonable character animation frame count");
          for(let i=0;i<n;i++) frames.push(r.i8());
          result.frameChar[m]=frames;
        }
        result.indexSplash=[r.i8(),r.i8(),r.i8(),0];
        result.indexSplash[3]=result.indexSplash[2];
        result.auxImageInfoCount=r.u8();
      }
    }
    return {...result,...r.done()};
  }

  function parsePlayerLoad(payload) {
    const r = new Reader(payload);
    const player = { playerId:r.i32(), clanName:r.utf() };
    if(player.clanName) player.clanType=r.u8();
    player.taskFinish=r.u8(); player.gender=r.u8(); player.headPart=r.i16();
    player.speed=r.u8(); player.name=r.utf(); player.pk=r.u8(); player.pkType=r.u8();
    player.hpFull=r.i32(); player.hp=r.i32(); player.mpFull=r.i32(); player.mp=r.i32();
    player.exp=r.i64(); player.expDown=r.i64(); player.hpBuff=r.i16(); player.mpBuff=r.i16();
    player.classId=r.u8(); player.potentialPoints=r.i16(); player.strength=r.i16(); player.agility=r.i16();
    player.hpPotential=r.i32(); player.mpPotential=r.i32(); player.skillPoints=r.i16();
    const skillCount=r.u8(); player.skillIds=[];
    for(let i=0;i<skillCount;i++) player.skillIds.push(r.i16());
    player.xu=r.i32(); player.yen=r.i32(); player.luong=r.i32(); player.bagCapacity=r.u8();
    return {...player,remaining:r.b.slice(r.p),...r.done()};
  }

  function parsePlayerAppearance(payload) {
    const r = new Reader(payload);
    const p = { playerId:r.i32(), clanName:r.utf() };
    if (p.clanName) p.clanType = r.u8();
    p.invisible = r.bool(); p.pkType = r.u8(); p.classId = r.u8(); p.gender = r.u8();
    p.headPart = r.i16(); p.name = r.utf(); p.hp = r.i32(); p.hpFull = r.i32(); p.level = r.u8();
    p.weaponPart = r.i16(); p.bodyPart = r.i16(); p.legPart = r.i16(); p.petNpcId = r.i8();
    p.x = r.i16(); p.y = r.i16(); p.hpBuff = r.i16(); p.mpBuff = r.i16();
    const effectCount = r.u8(); p.effects = [];
    if (effectCount > 64) throw new RangeError('Unreasonable player effect count');
    for (let i=0;i<effectCount;i++) p.effects.push({id:r.u8(),timeRemain:r.i32(),timeLength:r.i32(),param:r.i16()});
    p.isMainchar = r.bool(); p.isClone = r.bool();
    return {...p, remaining:r.b.slice(r.p), ...r.done()};
  }

  // Broadcast format verified in Player.doAttackNpc(): int playerId, byte skillTemplateId, then target mob indexes.
  function parsePlayerAttackNpc(payload) {
    const r=new Reader(payload),playerId=r.i32(),skillId=r.u8(),mobIndexes=[];
    while(r.p<r.b.length)mobIndexes.push(r.u8());
    if(!mobIndexes.length||mobIndexes.length>20)throw new RangeError("Invalid PLAYER_ATTACK_NPC target list");
    return {playerId,skillId,mobIndexes,...r.done()};
  }

  // Broadcast format verified in Player.sendShowAtt(): int playerId, byte skillTemplateId, then int player IDs.
  function parsePlayerAttackPlayer(payload) {
    const r=new Reader(payload),playerId=r.i32(),skillId=r.u8(),targetPlayerIds=[];
    if((r.b.length-r.p)%4!==0)throw new RangeError("Invalid PLAYER_ATTACK_PLAYER target list");
    while(r.p<r.b.length)targetPlayerIds.push(r.i32());
    if(!targetPlayerIds.length||targetPlayerIds.length>20)throw new RangeError("Invalid PLAYER_ATTACK_PLAYER target list");
    return {playerId,skillId,targetPlayerIds,...r.done()};
  }

  function parseMapInfo(payload) {
    const r = new Reader(payload);
    const map = {
      mapId:r.u8(), tileId:r.u8(), backgroundId:r.u8(), mapType:r.u8(),
      name:r.utf(), zoneId:r.u8(), playerX:r.i16(), playerY:r.i16(), links:[]
    };
    const linkCount=r.u8();
    for(let i=0;i<linkCount;i++) map.links.push({minX:r.i16(),minY:r.i16(),maxX:r.i16(),maxY:r.i16()});
    const mobCount=r.u8(); map.mobs=[];
    for(let i=0;i<mobCount;i++) map.mobs.push({
      disabled:r.bool(),dontMove:r.bool(),onFire:r.bool(),frozen:r.bool(),winded:r.bool(),
      templateId:r.u8(),system:r.u8(),hp:r.i32(),level:r.u8(),maxHp:r.i32(),
      x:r.i16(),y:r.i16(),dir:1,status:r.u8(),bossLevel:r.u8(),isBoss:r.bool()
    });
    const dummyCount=r.u8(); map.dummies=[];
    for(let i=0;i<dummyCount;i++) map.dummies.push({name:r.utf(),x:r.i16(),y:r.i16()});
    const npcCount=r.u8(); map.npcs=[];
    for(let i=0;i<npcCount;i++) map.npcs.push({status:r.u8(),x:r.i16(),y:r.i16(),templateId:r.u8()});
    const itemCount=r.u8(); map.items=[];
    for(let i=0;i<itemCount;i++) map.items.push({id:r.i16(),templateId:r.i16(),x:r.i16(),y:r.i16()});
    map.displayName=r.utf();
    const standCount=r.u8(); map.standIndexes=[];
    for(let i=0;i<standCount;i++) map.standIndexes.push(r.u8());
    return {...map,...r.done()};
  }

  root.NinjaSchoolData = Object.freeze({Reader,parseData,parseItem,parseMap,parseMapInfo,parsePlayerLoad,parsePlayerAppearance,parseSkill,parseTreeMap,parseMobTemplate,parsePlayerAttackNpc,parsePlayerAttackPlayer});
  if(typeof module!=="undefined"&&module.exports)module.exports=root.NinjaSchoolData;
})(typeof globalThis!=="undefined"?globalThis:this);
