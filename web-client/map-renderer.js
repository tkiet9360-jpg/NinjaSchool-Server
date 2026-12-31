/* Server-driven map view. Map files use the original server format:
 * byte width, byte height, then one unsigned tile index per 24px cell.
 * Tile artwork atlas slicing is not implemented yet; terrain cells are clearly
 * rendered as a diagnostic layer while mobs/NPCs/items use live server coords.
 */
function parseNinjaSchoolMapBytes(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length < 3) throw new Error("Tệp bản đồ không hợp lệ");
  const width = bytes[0], height = bytes[1], expected = width * height;
  if (!width || !height || expected > 65536 || bytes.length !== expected + 2) {
    throw new Error("Kích thước hoặc dữ liệu bản đồ không khớp");
  }
  return { width, height, tiles: bytes.slice(2) };
}
function ninjaSchoolAssetScales(dpr) {
  const scale = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const preferred = scale >= 3 ? 4 : scale >= 2 ? 3 : scale >= 1.5 ? 2 : 1;
  return [preferred, 4, 3, 2, 1].filter((value, index, all) => all.indexOf(value) === index);
}
function ninjaSchoolMobPlacement(mob,width,height) {
  if(!mob||!Number.isFinite(mob.x)||!Number.isFinite(mob.y)||
     !Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return null;
  return {x:mob.x-width/2,y:mob.y-height,flip:Number.isFinite(mob.dir)&&mob.dir<=0};
}
function applyNinjaPlayerAppearance(state, player) {
  if (!state || !player || !Number.isFinite(player.playerId)) return false;
  if (player.isMainchar) {
    state.mainPlayerId = player.playerId;
    state.mainPlayerAppearance = { facingRight:true, movingUntil:0, ...(state.mainPlayerAppearance || {}), ...player };
    state.player = { x: player.x, y: player.y };
    return true;
  }
  const previous = state.players.get(player.playerId) || {};
  state.players.set(player.playerId, { facingRight:true, movingUntil:0, ...previous, ...player });
  return true;
}
function applyNinjaPlayerMove(state, move) {
  if (!state || !move || !Number.isFinite(move.x) || !Number.isFinite(move.y)) return false;
  if (move.playerId === state.mainPlayerId) {
    const previous=state.player||{x:move.x,y:move.y};
    const moved=move.x!==previous.x||move.y!==previous.y;
    const facingRight=move.x===previous.x?(state.mainPlayerAppearance?.facingRight!==false):move.x>previous.x;
    state.player = { x: move.x, y: move.y };
    if (state.mainPlayerAppearance) state.mainPlayerAppearance = { ...state.mainPlayerAppearance, x: move.x, y: move.y, facingRight, movingUntil:moved?Date.now()+450:(state.mainPlayerAppearance.movingUntil||0) };
    return true;
  }
  const player = state.players.get(move.playerId);
  if (!player) return false;
  const moved=move.x!==player.x||move.y!==player.y;
  const facingRight=move.x===player.x?(player.facingRight!==false):move.x>player.x;
  Object.assign(player, { x: move.x, y: move.y, facingRight, movingUntil:moved?Date.now()+450:(player.movingUntil||0) });
  return true;
}
if (typeof module !== "undefined" && module.exports) module.exports = {
  parseMapBytes: parseNinjaSchoolMapBytes,
  assetScales: ninjaSchoolAssetScales,
  mobPlacement: ninjaSchoolMobPlacement,
  applyPlayerAppearance: applyNinjaPlayerAppearance,
  applyPlayerMove: applyNinjaPlayerMove
};

(() => {
  "use strict";
  const canvas = typeof document !== "undefined" ? document.getElementById("game") : null;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const world = { map:null, grid:null, player:{x:0,y:0}, mainPlayerId:null, mainPlayerAppearance:null, client:null, lastSend:0, players:new Map(), npcImages:new Map(), mobTemplates:new Map(), animating:false, treeImages:new Map(), treeLayers:{behind:[],middle:[],top:[]} };
  const TILE=24;
  const palette=["#263b42","#36534a","#49604a","#6d6548","#5c5144","#3d4c5a","#777052","#435b63"];
  const tileImages=new Map();
  const tilePending=new Set();
  const spriteImages=new Map();
  const spritePending=new Set();
  const assetScales=ninjaSchoolAssetScales(typeof window !== "undefined" ? window.devicePixelRatio : 1);
  const assetRoots=assetScales.map(scale => "../data/x"+scale+"/Small");
  function requestSpriteImage(id){
    if(spriteImages.has(id)||spritePending.has(id))return;
    spritePending.add(id);
    let index=0;
    const tryScale=()=>{
      if(index>=assetScales.length){spritePending.delete(id);spriteImages.set(id,null);draw();return;}
      const scale=assetScales[index++],img=new Image();
      img.onload=()=>{spritePending.delete(id);img.__ninjaScale=scale;spriteImages.set(id,img);draw();};
      img.onerror=tryScale;
      img.src=assetRoots[index-1]+id+".png";
    };
    tryScale();
  }
  function requestTileImage(id){
    if(tileImages.has(id)||tilePending.has(id))return;
    tilePending.add(id);
    const tryRoot=index=>{
      if(index>=assetRoots.length){tilePending.delete(id);tileImages.set(id,null);return;}
      const img=new Image();
      img.onload=()=>{tilePending.delete(id);tileImages.set(id,img);};
      img.onerror=()=>tryRoot(index+1);
      img.src=assetRoots[index]+id+".png";
    };
    tryRoot(0);
  }
  const parseMapBytes = parseNinjaSchoolMapBytes;
  function loadMap(id) {
    const paths=["../data/map/"+id,"/data/map/"+id,"./data/map/"+id];
    const tryPath=async i=>{
      if(i>=paths.length) throw new Error("Không tải được dữ liệu địa hình data/map/"+id);
      try {
        const response=await fetch(paths[i],{cache:"force-cache"});
        if(!response.ok) throw new Error("HTTP "+response.status);
        const bytes=new Uint8Array(await response.arrayBuffer());
        return parseMapBytes(bytes);
      } catch(e) { if(i===paths.length-1) throw e; return tryPath(i+1); }
    };
    return tryPath(0);
  }
  function setTreeMap(data) {
    for (const entry of world.treeImages.values()) if (entry.url) URL.revokeObjectURL(entry.url);
    world.treeImages.clear();
    for (const item of data.images || []) {
      const blob = new Blob([item.bytes], { type: "image/png" });
      const url = URL.createObjectURL(blob), img = new Image();
      img.onload = () => { if (world.treeImages.get(item.id)?.url === url) draw(); };
      img.onerror = () => { URL.revokeObjectURL(url); world.treeImages.delete(item.id); };
      img.src = url;
      world.treeImages.set(item.id, { img, url });
    }
    world.treeLayers = { behind:data.behind||[], middle:data.middle||[], top:data.top||[] };
  }
  function drawTreeLayer(layer) {
    for (const item of layer || []) {
      const entry = world.treeImages.get(item.id);
      if (entry && entry.img.complete && entry.img.naturalWidth > 0) ctx.drawImage(entry.img, item.x*TILE, item.y*TILE);
    }
  }
  function setMobTemplate(template) {
    if(!template || !Number.isInteger(template.templateId))return false;
    const mobType=window.NinjaSchoolMobTypes && window.NinjaSchoolMobTypes[template.templateId] ? window.NinjaSchoolMobTypes[template.templateId].type : 0;
    const previous=world.mobTemplates.get(template.templateId);
    if(previous){
      const urls=new Set((previous.images||[]).map(image=>image.__objectUrl).filter(Boolean));
      urls.forEach(url=>URL.revokeObjectURL(url));
    }
    const entry={...template,type:mobType,images:[],loaded:0};
    const sharedImages=new Map();
    (template.images||[]).forEach(bytes=>{
      if(sharedImages.has(bytes)){entry.images.push(sharedImages.get(bytes));return;}
      const type=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71?"image/png":
        bytes[0]===255&&bytes[1]===216?"image/jpeg":"";
      const image=new Image();
      image.onload=()=>{entry.loaded++;draw();};
      image.onerror=()=>draw();
      image.__objectUrl=URL.createObjectURL(new Blob([bytes],type?{type}:undefined));
      image.src=image.__objectUrl;
      sharedImages.set(bytes,image);
      entry.images.push(image);
    });
    world.mobTemplates.set(template.templateId,entry);
    draw();
    return true;
  }
  function drawMobSprite(mob,index) {
    const template=world.mobTemplates.get(mob.templateId);
    if(!template||!template.images.length)return false;
    if(mob.isBoss&&template.frames&&template.frames.length&&template.imageInfo&&template.imageInfo.length) {
      const frameIndex=Math.floor(Date.now()/190)%template.frames.length;
      const frame=template.frames[frameIndex],atlas=template.images[0];
      if(!atlas||!atlas.complete||!atlas.naturalWidth)return false;
      let drawn=0;
      const orderedParts=template.templateId>=236 ? frame.slice().sort((a,b)=>(a.onTop||0)-(b.onTop||0)) : frame;
      for(const part of orderedParts) {
        const info=template.imageInfo[part.imageInfoId];
        if(!info||info.width<=0||info.height<=0)continue;
        const sx=info.x,sy=info.y,sw=info.width,sh=info.height;
        const facesLeft=template.templateId>=236 ? !!(world.mainPlayerAppearance && world.mainPlayerAppearance.facingRight===false) : (template.type!==0 && index%3===0);
        const flip=(part.flip===1) !== facesLeft;
        const dx=flip?mob.x-part.dx-sw:mob.x+part.dx;
        const dy=mob.y+part.dy-1;
        if(flip) {
          ctx.save();ctx.translate(dx+sw,dy);ctx.scale(-1,1);
          ctx.drawImage(atlas,sx,sy,sw,sh,0,0,sw,sh);ctx.restore();
        } else ctx.drawImage(atlas,sx,sy,sw,sh,dx,dy,sw,sh);
        drawn++;
      }
      return drawn>0;
    }
    const frameIndex=Math.floor(Date.now()/280)%template.images.length;
    const image=template.images[frameIndex];
    if(!image||!image.complete||!image.naturalWidth)return false;
    const w=image.naturalWidth,h=image.naturalHeight;
    // Original Mob.paint() draws ordinary mobs bottom-centered and flips
    // only when dir <= 0; Mob's constructor defaults dir to 1.
    const placement=ninjaSchoolMobPlacement(mob,w,h);
    if(!placement)return false;
    if(placement.flip) {
      ctx.save();ctx.translate(mob.x,mob.y-h);ctx.scale(-1,1);
      ctx.drawImage(image,-w/2,0,w,h);ctx.restore();
    } else ctx.drawImage(image,placement.x,placement.y,w,h);
    return true;
  }
  function setMap(info) {
    world.map=info;
    const spawn = world.mainPlayerAppearance;
    world.player = spawn && Number.isFinite(spawn.x) && Number.isFinite(spawn.y)
      ? { x:spawn.x, y:spawn.y }
      : { x:info.playerX||0, y:info.playerY||0 };
    world.grid=null;
    draw();
    loadMap(info.mapId).then(grid=>{
      if(world.map===info){world.grid=grid;draw();}
    }).catch(err=>{
      if(world.map===info)world.grid=null;
      console.warn("[NinjaSchoolWorld]",err.message);
      draw();
    });
  }
  function marker(x,y,color,label,r=7) {
    ctx.fillStyle="#101522";ctx.beginPath();ctx.arc(x,y,r+2,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    ctx.font="11px system-ui";ctx.textAlign="center";ctx.lineWidth=3;ctx.strokeStyle="#101522";
    ctx.strokeText(label,x,y-r-5);ctx.fillStyle="#fff";ctx.fillText(label,x,y-r-5);
  }
  function requestNpcImage(templateId){
    if(!Number.isInteger(templateId)||templateId<0||templateId>255)return null;
    if(world.npcImages.has(templateId))return world.npcImages.get(templateId);
    const entry={frames:[],loading:true,scaleIndex:0,frameIndex:1};
    const scales=ninjaSchoolAssetScales(window.devicePixelRatio||1);
    const loadFrame=()=>{
      const image=new Image();
      const tryScale=()=>{
        if(entry.scaleIndex>=scales.length){entry.loading=false;if(!entry.frames.length)world.npcImages.set(templateId,null);draw();return;}
        const scale=scales[entry.scaleIndex++];
        image.onload=()=>{image.__ninjaScale=scale;entry.frames.push(image);entry.scaleIndex=0;entry.frameIndex++;loadFrame();draw();};
        image.onerror=tryScale;
        image.src='../data/npcX'+scale+'/'+templateId+'/'+entry.frameIndex+'.png';
      };
      tryScale();
    };
    world.npcImages.set(templateId,entry);loadFrame();return entry;
  }
  function playerIsMoving(appearance){
    return !!appearance && Number.isFinite(appearance.movingUntil) && appearance.movingUntil>Date.now();
  }
  function playerPoseIndex(appearance){
    if(!playerIsMoving(appearance))return Math.floor(Date.now()/650)%2;
    return 2+Math.floor(Date.now()/110)%5;
  }
  function drawPlayerSprite(appearance,x,y,poseIndex){
    const tables=window.NinjaSchoolSpriteTables,decoder=window.NinjaSchoolSpriteData;
    if(!tables||!decoder||!appearance)return false;
    const layers=decoder.resolvePlayerPose(tables.parts,appearance,poseIndex,appearance.facingRight!==false);
    if(!layers.length)return false;
    let rendered=0;
    for(const layer of layers){
      // IDs beyond nj_image are server-requested dynamic icons, not bundled Small sprites.
      if(!Number.isInteger(layer.imageId)||layer.imageId<0||layer.imageId>=tables.images.length)continue;
      let img=spriteImages.get(layer.imageId);
      if(img===undefined){requestSpriteImage(layer.imageId);continue;}
      if(!img||!img.complete||!img.naturalWidth)continue;
      const factor=img.__ninjaScale||1,w=img.naturalWidth/factor,h=img.naturalHeight/factor;
      if(layer.flipX){
        // Original client uses the right-top anchor when mirrored.
        ctx.save();ctx.translate(x+layer.xOffset,y+layer.yOffset);ctx.scale(-1,1);
        ctx.drawImage(img,0,0,w,h);ctx.restore();
      }else ctx.drawImage(img,x+layer.xOffset,y+layer.yOffset,w,h);
      rendered++;
    }
    return rendered>0;
  }
  function drawPlayerLabel(label,x,y){
    ctx.font="bold 11px system-ui";ctx.textAlign="center";ctx.lineWidth=3;
    ctx.strokeStyle="#101522";ctx.strokeText(label,x,y-48);
    ctx.fillStyle="#fff";ctx.fillText(label,x,y-48);
  }
  function drawPlayerHp(player){
    if(!Number.isFinite(player.hp)||!Number.isFinite(player.hpFull)||player.hpFull<=0)return;
    const ratio=Math.max(0,Math.min(1,player.hp/player.hpFull));
    ctx.fillStyle="#111827";ctx.fillRect(player.x-13,player.y+11,26,4);
    ctx.fillStyle="#55cf87";ctx.fillRect(player.x-13,player.y+11,26*ratio,4);
  }
  function draw() {
    if(!world.map) return false;
    const m=world.map, g=world.grid, W=canvas.width,H=canvas.height;
    let hasAnimatedNpc=false,hasAnimatedMob=false,hasAnimatedPlayer=false;
    ctx.fillStyle="#17232a";ctx.fillRect(0,0,W,H);
    if(g) {
      const mapW=g.width*TILE,mapH=g.height*TILE;
      // Keep a useful close-up viewport instead of shrinking the entire world
      // to fit one screen. Small maps still fit; large maps scroll with the player.
      const desiredScale=1.35;
      const scale=Math.min(desiredScale,W/mapW,H/mapH);
      const viewW=W/scale,viewH=H/scale;
      const camX=Math.max(0,Math.min(mapW-viewW,world.player.x-viewW/2));
      const camY=Math.max(0,Math.min(mapH-viewH,world.player.y-viewH/2));
      ctx.save();ctx.translate((W-viewW*scale)/2,(H-viewH*scale)/2);ctx.scale(scale,scale);ctx.translate(-camX,-camY);
      for(let y=0;y<g.height;y++) for(let x=0;x<g.width;x++) {
        const id=g.tiles[y*g.width+x];
        const px=x*TILE, py=y*TILE;
        requestTileImage(id);
        const tile=tileImages.get(id);
        if(tile && tile.complete && tile.naturalWidth>0) {
          ctx.drawImage(tile,px,py,TILE,TILE);
        } else {
          ctx.fillStyle=palette[id%palette.length];ctx.fillRect(px,py,TILE,TILE);
          ctx.fillStyle="rgba(255,255,255,.055)";ctx.fillRect(px,py,TILE-1,TILE-1);
        }
      }
      drawTreeLayer(world.treeLayers.behind);
      (m.items||[]).forEach(o=>marker(o.x,o.y,"#f1c75b","◆",5));
      (m.npcs||[]).forEach(o=>{
        const entry=requestNpcImage(o.templateId);
        const frames=entry && entry.frames;
        if(frames && frames.length){
          const frame=frames[Math.floor(Date.now()/220)%frames.length];
          const factor=frame.__ninjaScale||1,h=(frame.naturalHeight||frame.height)/factor,w=(frame.naturalWidth||frame.width)/factor;
          ctx.drawImage(frame,o.x-w/2,o.y-h+5,w,h);
          if(frames.length>1)hasAnimatedNpc=true;
        } else marker(o.x,o.y,"#70c6f2","NPC "+o.templateId,7);
      });
      (m.mobs||[]).forEach((o,index)=>{
        if(o.disabled || o.hp<=0)return;
        const x=o.x,y=o.y;
        const rendered=drawMobSprite(o,index);
        if(!rendered)marker(x,y,o.isBoss?"#ff6d76":"#ed9a54",o.isBoss?"B":"Q",o.isBoss?10:7);
        const template=world.mobTemplates.get(o.templateId);
        if(template && ((o.isBoss && template.frames && template.frames.length>1)||(!o.isBoss && template.images.length>1)))hasAnimatedMob=true;
        const ratio=o.maxHp>0?Math.max(0,Math.min(1,o.hp/o.maxHp)):0;
        ctx.fillStyle="#111827";ctx.fillRect(x-15,y+12,30,4);
        ctx.fillStyle=ratio>.5?"#48d17c":ratio>.2?"#e8bd55":"#ee6262";
        ctx.fillRect(x-15,y+12,30*ratio,4);
      });
      (m.dummies||[]).forEach(o=>marker(o.x,o.y,"#c6a4ee","•",6));
      drawTreeLayer(world.treeLayers.middle);
      const mainAppearance=world.mainPlayerAppearance||{};
      const mainPose=playerPoseIndex(mainAppearance);
      if(playerIsMoving(mainAppearance))hasAnimatedPlayer=true;
      if(!drawPlayerSprite(mainAppearance,world.player.x,world.player.y,mainPose))marker(world.player.x,world.player.y,"#f7e3a2","Bạn",9);
      drawPlayerLabel("Bạn",world.player.x,world.player.y);
      for (const player of world.players.values()) {
        if (player.isMainchar) continue;
        const label=player.name || ("P"+player.playerId);
        const pose=playerPoseIndex(player);
        if(playerIsMoving(player))hasAnimatedPlayer=true;
        if(!drawPlayerSprite(player,player.x,player.y,pose))marker(player.x,player.y,"#8bd6ff",label,8);
        drawPlayerLabel(label,player.x,player.y);
        drawPlayerHp(player);
      }
      drawTreeLayer(world.treeLayers.top);
      ctx.restore();
    } else {
      ctx.fillStyle="#fff";ctx.font="bold 22px system-ui";ctx.textAlign="center";
      ctx.fillText("ĐANG TẢI ĐỊA HÌNH BẢN ĐỒ…",W/2,H/2);
    }
    ctx.textAlign="left";ctx.fillStyle="#fff";ctx.font="bold 16px system-ui";
    ctx.fillText((m.displayName||m.name||"Bản đồ")+" • Khu "+m.zoneId,W/2-130,28);
    ctx.font="12px system-ui";ctx.fillStyle="#d8e2ef";
    ctx.fillText("Bản đồ máy chủ • Q: "+(m.mobs||[]).length+" • NPC: "+(m.npcs||[]).length,W/2-130,48);
    if((hasAnimatedNpc||hasAnimatedMob||hasAnimatedPlayer)&&!world.animating){world.animating=true;requestAnimationFrame(()=>{world.animating=false;draw();});}
    return true;
  }
  function move(dx,dy) {
    if(!world.map) return false;
    const speed=4;
    const maxX=world.grid?world.grid.width*TILE:32767;
    const maxY=world.grid?world.grid.height*TILE:32767;
    world.player.x=Math.max(0,Math.min(maxX,world.player.x+dx*speed));
    world.player.y=Math.max(0,Math.min(maxY,world.player.y+dy*speed));
    if(world.mainPlayerAppearance){
      world.mainPlayerAppearance={...world.mainPlayerAppearance,
        facingRight:dx===0?(world.mainPlayerAppearance.facingRight!==false):dx>0,
        movingUntil:Date.now()+450};
    }
    draw();
    const now=Date.now();
    if(world.client && now-world.lastSend>90) {
      try { world.client.moveTo(Math.round(world.player.x),Math.round(world.player.y)); world.lastSend=now; } catch(e) {}
    }
    return true;
  }
  window.NinjaSchoolWorld={
    setMap,setMobTemplate,setTreeMap,draw,move,parseMapBytes,
    setClient(client){world.client=client;},
    setPlayerMove(p){
      if(!world.map)return;
      if(p.playerId===undefined || p.playerId===null) world.player={x:p.x,y:p.y};
      else applyNinjaPlayerMove(world,p);
      draw();
    },
    setPlayerAppearance(p){
      if(applyNinjaPlayerAppearance(world,p)) draw();
    },
    removePlayer(playerId){
      world.players.delete(playerId);
      if(playerId===world.mainPlayerId){world.mainPlayerId=null;world.mainPlayerAppearance=null;}
      draw();
    }
  };
})();