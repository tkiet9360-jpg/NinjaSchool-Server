"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $("field"), ctx = canvas.getContext("2d");
  const status = $("status"), playersEl = $("players"), joinBtn = $("join");
  let socket = null, selfId = null, roomPlayers = new Map(), self = null, moveTimer = null;
  const directions = { up:[0,-1], down:[0,1], left:[-1,0], right:[1,0] };
  function say(message) { status.textContent = message; }
  function setPlayers(list) {
    roomPlayers = new Map((list || []).map(p => [p.id, p]));
    if (selfId && roomPlayers.has(selfId)) self = roomPlayers.get(selfId);
    playersEl.replaceChildren();
    for (const p of roomPlayers.values()) {
      const tag = document.createElement("span");
      tag.className = "player";
      tag.textContent = (p.id === selfId ? "● Bạn: " : "● ") + p.name;
      playersEl.append(tag);
    }
    say("Đang ở phòng " + ($("room").value.trim().toUpperCase()) + " • " + roomPlayers.size + "/2 người");
  }
  function send(value) {
    if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(value));
  }
  function join() {
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.close(1000, "leave");
      return;
    }
    const room = $("room").value.trim().toUpperCase();
    const name = $("name").value.trim() || "Ninja";
    if (!room) return say("Nhập mã phòng trước.");
    const scheme = location.protocol === "https:" ? "wss:" : "ws:";
    socket = new WebSocket(scheme + "//" + location.host + "/test");
    socket.onopen = () => {
      say("Đã kết nối • đang vào phòng…");
      send({ type:"join", room, name });
    };
    socket.onmessage = event => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (msg.type === "joined") {
        selfId = msg.id;
        self = (msg.players || []).find(p => p.id === selfId) || null;
        setPlayers(msg.players);
        joinBtn.textContent = "RỜI PHÒNG";
      } else if (msg.type === "players") {
        setPlayers(msg.players);
      } else if (msg.type === "move" && msg.player) {
        roomPlayers.set(msg.player.id, msg.player);
        if (selfId && roomPlayers.has(selfId)) self = roomPlayers.get(selfId);
        setPlayers([...roomPlayers.values()]);
      } else if (msg.type === "error") {
        say(msg.message || "Có lỗi phòng thử.");
      }
    };
    socket.onerror = () => say("Không kết nối được. Thử tải lại trang sau ít giây.");
    socket.onclose = () => {
      stopMove();
      socket = null; selfId = null; self = null; roomPlayers.clear();
      playersEl.replaceChildren(); joinBtn.textContent = "VÀO PHÒNG THỬ";
      say("Đã rời phòng.");
    };
  }
  function move(dir) {
    if (!self || !socket || socket.readyState !== WebSocket.OPEN) return;
    const [dx,dy] = directions[dir] || [0,0];
    self.x = Math.max(.04, Math.min(.96, self.x + dx * .025));
    self.y = Math.max(0, Math.min(.6, self.y + dy * .025));
    if (dx) self.face = dx < 0 ? -1 : 1;
    self.moving = true;
    roomPlayers.set(selfId, self);
    send({type:"move",x:self.x,y:self.y,face:self.face,moving:true});
  }
  function stopMove() {
    if (moveTimer !== null) clearInterval(moveTimer);
    moveTimer = null;
    if (self) { self.moving = false; send({type:"move",x:self.x,y:self.y,face:self.face,moving:false}); }
  }
  document.querySelectorAll("[data-dir]").forEach(button => {
    const dir = button.dataset.dir;
    button.addEventListener("pointerdown", event => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      move(dir);
      stopMove();
      moveTimer = setInterval(() => move(dir), 100);
    });
    ["pointerup","pointercancel","lostpointercapture"].forEach(type => button.addEventListener(type, stopMove));
  });
  joinBtn.addEventListener("click", join);
  function draw() {
    const w = canvas.width, h = canvas.height;
    const sky = ctx.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,"#294b5a"); sky.addColorStop(1,"#192d38");
    ctx.fillStyle = sky; ctx.fillRect(0,0,w,h);
    ctx.fillStyle = "#e9c77e"; ctx.beginPath(); ctx.arc(740,92,42,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = "#355b50"; ctx.beginPath(); ctx.moveTo(0,285); ctx.lineTo(180,160); ctx.lineTo(340,285); ctx.lineTo(540,145); ctx.lineTo(760,285); ctx.lineTo(900,190); ctx.lineTo(900,420); ctx.lineTo(0,420); ctx.fill();
    ctx.fillStyle = "#52694d"; ctx.fillRect(0,310,w,110);
    ctx.strokeStyle = "rgba(255,255,255,.10)"; ctx.lineWidth = 2;
    for(let x=0;x<w;x+=60){ctx.beginPath();ctx.moveTo(x,310);ctx.lineTo(x,420);ctx.stroke();}
    for(let y=330;y<420;y+=30){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
    for (const p of roomPlayers.values()) {
      const x = p.x*w, y = 300 + p.y*150;
      ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(x,y+9,22,7,0,0,Math.PI*2); ctx.fill();
      ctx.save(); if (p.face < 0) { ctx.translate(x*2,0); ctx.scale(-1,1); }
      ctx.fillStyle = p.id === selfId ? "#f0c36f" : "#8dd5ef";
      ctx.beginPath(); ctx.arc(x,y-35,14,0,Math.PI*2); ctx.fill();
      ctx.fillStyle = "#202b3d"; ctx.fillRect(x-12,y-21,24,27);
      ctx.fillStyle = "#f3e7d0"; ctx.fillRect(x-9,y-39,18,5);
      ctx.fillStyle = "#202b3d"; ctx.fillRect(x-13,y+4,9,14); ctx.fillRect(x+4,y+4,9,14);
      ctx.restore();
      ctx.fillStyle = "#fff"; ctx.font = "bold 18px system-ui"; ctx.textAlign = "center";
      ctx.fillText(p.name, x, y-62);
      if (p.id === selfId) { ctx.fillStyle = "#f3d58e"; ctx.font = "12px system-ui"; ctx.fillText("BẠN",x,y+34); }
    }
    if (!roomPlayers.size) {
      ctx.fillStyle="#e6edf4";ctx.textAlign="center";ctx.font="bold 25px system-ui";ctx.fillText("ĐANG CHỜ NGƯỜI CHƠI",w/2,230);
      ctx.font="16px system-ui";ctx.fillStyle="#b7c8d7";ctx.fillText("Mở cùng đường dẫn trên thiết bị thứ hai",w/2,265);
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
})();