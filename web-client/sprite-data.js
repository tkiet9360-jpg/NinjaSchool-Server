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
  // Verified CharInfo[0] idle pose from the original client.
  // Layer order follows the original character paint routine: weapon, leg, head, body.
  const STANDING_POSE=[
    {slot:"weapon",field:"weaponPart",frame:1,x:-9,y:45},
    {slot:"leg",field:"legPart",frame:1,x:-7,y:7},
    {slot:"head",field:"headPart",frame:0,x:-10,y:32},
    {slot:"body",field:"bodyPart",frame:1,x:-11,y:15}
  ];
  function resolveStandingPose(parts,appearance,facingRight=true){
    if(!Array.isArray(parts)||!appearance)return [];
    const layers=[];
    for(const pose of STANDING_POSE){
      const partId=appearance[pose.field];
      if(!Number.isInteger(partId)||partId<0)continue;
      const part=parts[partId],entry=part&&part.frames&&part.frames[pose.frame];
      if(!entry||!Number.isInteger(entry.imageId)||entry.imageId<0)continue;
      layers.push({
        slot:pose.slot,imageId:entry.imageId,
        xOffset:facingRight?pose.x+entry.dx:-pose.x-entry.dx,
        yOffset:-pose.y+entry.dy,
        flipX:!facingRight
      });
    }
    return layers;
  }
  const api={parseNinjaImageTable,parseNinjaPartTable,resolveStandingPose,STANDING_POSE,PART_FRAME_COUNTS};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  root.NinjaSchoolSpriteData=api;
})(typeof globalThis!=="undefined"?globalThis:this);
