(function(root){
  "use strict";
  const PART_FRAME_COUNTS=[8,18,10,2];
  function asBytes(input){
    if(input instanceof Uint8Array)return input;
    if(input instanceof ArrayBuffer)return new Uint8Array(input);
    if(ArrayBuffer.isView(input))return new Uint8Array(input.buffer,input.byteOffset,input.byteLength);
    throw new TypeError("Dữ liệu sprite phải là Uint8Array hoặc ArrayBuffer");
  }
  function reader(input,label){
    const bytes=asBytes(input),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    let offset=0;
    function need(n){if(offset+n>bytes.length)throw new RangeError(label+": dữ liệu bị cắt tại byte "+offset);}
    return {
      get offset(){return offset;},get length(){return bytes.length;},
      u8(){need(1);return view.getUint8(offset++);},
      i8(){need(1);return view.getInt8(offset++);},
      i16(){need(2);const v=view.getInt16(offset,false);offset+=2;return v;},
      done(){if(offset!==bytes.length)throw new Error(label+": còn "+(bytes.length-offset)+" byte thừa");return true;}
    };
  }
  function parseNinjaImageTable(input){
    const r=reader(input,"nj_image"),count=r.i16();
    if(count<0||count>20000)throw new RangeError("nj_image: số ảnh không hợp lệ");
    const images=new Array(count);
    for(let id=0;id<count;id++){
      images[id]={atlas:r.u8(),x:r.i16(),y:r.i16(),width:r.i16(),height:r.i16()};
    }
    r.done();
    return images;
  }
  function parseNinjaPartTable(input){
    const r=reader(input,"nj_part"),count=r.i16();
    if(count<0||count>10000)throw new RangeError("nj_part: số bộ phận không hợp lệ");
    const parts=new Array(count);
    for(let id=0;id<count;id++){
      const type=r.i8(),frameCount=PART_FRAME_COUNTS[type];
      if(!frameCount)throw new RangeError("nj_part: loại bộ phận "+type+" không được hỗ trợ tại ID "+id);
      const frames=new Array(frameCount);
      for(let frame=0;frame<frameCount;frame++){
        frames[frame]={imageId:r.i16(),dx:r.i8(),dy:r.i8()};
      }
      parts[id]={id,type,frames};
    }
    r.done();
    return parts;
  }
  // Exact 30-pose table copied from Char.CharInfo in the original client.
  // Each row contains [head, leg, body, weapon], each entry [partFrame, x, y].
  const CHAR_INFO=[[[0,-10,32],[1,-7,7],[1,-11,15],[1,-9,45]],[[0,-10,33],[1,-7,7],[1,-11,16],[1,-9,46]],[[1,-10,33],[2,-10,11],[2,-9,16],[1,-12,49]],[[1,-10,32],[3,-11,9],[3,-11,16],[1,-13,47]],[[1,-10,34],[4,-9,9],[4,-8,16],[1,-12,47]],[[1,-10,34],[5,-11,11],[5,-10,17],[1,-13,49]],[[1,-10,33],[6,-9,9],[6,-8,16],[1,-12,47]],[[0,-9,36],[7,-5,15],[7,-10,21],[1,-8,49]],[[4,-13,26],[0,0,0],[0,0,0],[0,0,0]],[[5,-13,25],[0,0,0],[0,0,0],[0,0,0]],[[6,-12,26],[0,0,0],[0,0,0],[0,0,0]],[[7,-13,25],[0,0,0],[0,0,0],[0,0,0]],[[0,-9,35],[8,-4,13],[8,-14,27],[1,-9,49]],[[0,-9,31],[9,-11,8],[10,-10,17],[0,0,0]],[[2,-7,33],[9,-11,8],[11,-8,15],[0,0,0]],[[2,-8,32],[9,-11,8],[12,-8,14],[0,0,0]],[[2,-7,32],[9,-11,8],[13,-12,15],[0,0,0]],[[0,-11,31],[9,-11,8],[14,-15,18],[0,0,0]],[[2,-9,32],[9,-11,8],[15,-13,19],[0,0,0]],[[2,-9,31],[9,-11,8],[16,-7,22],[0,0,0]],[[2,-9,32],[9,-11,8],[17,-11,18],[0,0,0]],[[3,-12,34],[8,-4,13],[8,-15,25],[1,-10,46]],[[0,-9,32],[8,-4,9],[10,-10,18],[0,0,0]],[[2,-7,34],[8,-4,9],[11,-8,16],[0,0,0]],[[2,-8,33],[8,-4,9],[12,-8,15],[0,0,0]],[[2,-7,33],[8,-4,9],[13,-12,16],[0,0,0]],[[0,-11,32],[7,-5,9],[14,-15,19],[0,0,0]],[[2,-9,33],[7,-5,9],[15,-13,20],[0,0,0]],[[2,-9,32],[7,-5,9],[16,-7,23],[0,0,0]],[[2,-9,33],[7,-5,9],[17,-11,19],[0,0,0]]];
  // Original Char.paintPart() draws the weapon behind head, legs and body.
  const POSE_LAYERS=[
    {slot:"weapon",field:"weaponPart",index:3},
    {slot:"head",field:"headPart",index:0},
    {slot:"leg",field:"legPart",index:1},
    {slot:"body",field:"bodyPart",index:2}
  ];
  function resolvePlayerPose(parts,appearance,poseIndex=0,facingRight=true){
    if(!Array.isArray(parts)||!appearance)return [];
    const pose=CHAR_INFO[Number.isInteger(poseIndex)?Math.max(0,Math.min(29,poseIndex)):0];
    const layers=[];
    for(const item of POSE_LAYERS){
      const partId=appearance[item.field],[frame,x,y]=pose[item.index]||[0,0,0];
      if(!Number.isInteger(partId)||partId<0)continue;
      const part=parts[partId],entry=part&&part.frames&&part.frames[frame];
      if(!entry||!Number.isInteger(entry.imageId)||entry.imageId<0)continue;
      layers.push({
        slot:item.slot,imageId:entry.imageId,
        xOffset:facingRight?x+entry.dx:-x-entry.dx,
        yOffset:-y+entry.dy,
        flipX:!facingRight
      });
    }
    return layers;
  }
  function resolveStandingPose(parts,appearance,facingRight=true){
    return resolvePlayerPose(parts,appearance,0,facingRight);
  }
  const api={parseNinjaImageTable,parseNinjaPartTable,resolveStandingPose,resolvePlayerPose,CHAR_INFO,PART_FRAME_COUNTS};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  root.NinjaSchoolSpriteData=api;
})(typeof globalThis!=="undefined"?globalThis:this);
