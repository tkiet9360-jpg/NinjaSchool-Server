(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const state = {x:250,y:390,vx:0,vy:0,onGround:true,face:1,attack:0,keys:new Set(),last:0};
  const W=960,H=540, floor=438;
  function rounded(x,y,w,h,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
  function drawBackground(){
    const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,"#263c5b");g.addColorStop(1,"#a8a16f");ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    ctx.fillStyle="#f4d58a";ctx.beginPath();ctx.arc(790,105,48,0,Math.PI*2);ctx.fill();
    for(let i=0;i<5;i++){const x=i*230-40;ctx.fillStyle=i%2?"#314b51":"#405b55";ctx.beginPath();ctx.moveTo(x,390);ctx.lineTo(x+95,190+(i%2)*40);ctx.lineTo(x+190,390);ctx.fill();}
    rounded(0,floor,W,H-floor,0,"#594b3d");ctx.fillStyle="#857052";ctx.fillRect(0,floor,W,8);
    for(let x=0;x<W;x+=64){ctx.fillStyle="#75634a";ctx.fillRect(x,floor+22,42,3);}
    for(let i=0;i<4;i++){let x=80+i*220;rounded(x,330,100,108,5,"#704b39");ctx.fillStyle="#a65f42";ctx.beginPath();ctx.moveTo(x-15,334);ctx.lineTo(x+50,280);ctx.lineTo(x+115,334);ctx.fill();ctx.fillStyle="#e9c27a";ctx.fillRect(x+40,370,22,42);}
  }
  function drawNinja(){
    ctx.save();ctx.translate(state.x,state.y);ctx.scale(state.face,1);
    ctx.fillStyle="#1a2027aa";ctx.beginPath();ctx.ellipse(0,4,29,8,0,0,Math.PI*2);ctx.fill();
    rounded(-18,-47,14,45,5,"#26374c");rounded(4,-47,14,45,5,"#26374c");
    rounded(-23,-91,46,52,9,"#294d70");
    ctx.fillStyle="#c74a43";ctx.fillRect(-22,-86,44,9);ctx.beginPath();ctx.moveTo(18,-82);ctx.lineTo(47,-68);ctx.lineTo(19,-72);ctx.fill();
    ctx.fillStyle="#e8b98c";ctx.beginPath();ctx.arc(0,-111,23,0,Math.PI*2);ctx.fill();
    rounded(-24,-126,48,12,5,"#202a3b");ctx.fillStyle="#d8dce4";ctx.fillRect(-8,-123,26,4);
    ctx.fillStyle="#17202d";ctx.fillRect(7,-112,5,3);
    if(state.attack>0){ctx.strokeStyle="#f9df9b";ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(20,-73);ctx.lineTo(64,-90);ctx.stroke();}
    else {rounded(18,-78,31,10,5,"#e0b58c");}
    ctx.restore();
  }
  function frame(t){
    const dt=Math.min((t-state.last)/16.67||1,2);state.last=t;
    const dirX=(state.keys.has("right")?1:0)-(state.keys.has("left")?1:0);
    const dirY=(state.keys.has("down")?1:0)-(state.keys.has("up")?1:0);
    state.vx=dirX*3.6;if(dirX)state.face=dirX;
    state.x=Math.max(35,Math.min(W-35,state.x+state.vx*dt));
    if(!state.onGround){state.vy+=.55*dt;state.y+=state.vy*dt;if(state.y>=floor){state.y=floor;state.vy=0;state.onGround=true;}}
    if(state.attack>0)state.attack=Math.max(0,state.attack-dt);
    ctx.clearRect(0,0,W,H);
    if(window.NinjaSchoolWorld && window.NinjaSchoolWorld.draw()) {
      if(dirX||dirY) window.NinjaSchoolWorld.move(dirX,dirY);
      requestAnimationFrame(frame); return;
    }
    drawBackground();drawNinja();
    ctx.fillStyle="#fff";ctx.font="bold 14px system-ui";ctx.fillText("LÀNG NINJA",28,35);
    requestAnimationFrame(frame);
  }
  function press(key){state.keys.add(key);if(key==="jump"&&state.onGround){state.vy=-10;state.onGround=false;}if(key==="attack")state.attack=12;}
  function release(key){state.keys.delete(key);}
  document.querySelectorAll("[data-key]").forEach(btn=>{
    const key=btn.dataset.key;
    btn.addEventListener("pointerdown",e=>{e.preventDefault();btn.setPointerCapture(e.pointerId);press(key);});
    ["pointerup","pointercancel","lostpointercapture"].forEach(ev=>btn.addEventListener(ev,e=>{e.preventDefault();release(key);}));
  });
  window.addEventListener("keydown",e=>{if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"," ","z","x"].includes(e.key)){e.preventDefault();press(e.key==="ArrowLeft"?"left":e.key==="ArrowRight"?"right":e.key==="ArrowUp"?"up":e.key==="ArrowDown"?"down":e.key===" "?"jump":"attack");}});
  window.addEventListener("keyup",e=>release(e.key==="ArrowLeft"?"left":e.key==="ArrowRight"?"right":e.key==="ArrowUp"?"up":e.key==="ArrowDown"?"down":e.key===" "?"jump":"attack"));
  requestAnimationFrame(frame);
})();