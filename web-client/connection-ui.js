(() => {
  const $ = id => document.getElementById(id);
  const status = $("netStatus"), button = $("connectBtn");
  let client = null;
  const show = (message, bad=false) => { status.textContent=message; status.style.color=bad?"#ff9d9d":"#b8e7c5"; };
  const addMessage = message => { const p=document.createElement("p");p.textContent=message;$("serverMessages").prepend(p); };
  function bind(c) {
    c.addEventListener("state", e => show("Trạng thái: "+e.detail.state));
    c.addEventListener("error", e => { show(e.detail.message,true); addMessage(e.detail.message); });
    c.addEventListener("login-sent", () => show("Đã gửi thông tin đăng nhập. Đang chờ phản hồi máy chủ…"));
    c.addEventListener("message", e => addMessage(e.detail.message));
    c.addEventListener("characters", e => {
      const area=$("characterArea"), list=$("characterList"); area.hidden=false; list.replaceChildren();
      if(!e.detail.characters.length){const li=document.createElement("li");li.textContent="Tài khoản chưa có nhân vật.";list.append(li);return;}
      e.detail.characters.forEach(ch=>{const li=document.createElement("li");li.textContent=ch.name+" • "+ch.className+" • cấp "+ch.level;const pick=document.createElement("button");pick.textContent="Chọn";pick.addEventListener("click",()=>{try{c.selectCharacter(ch.name);show("Đã gửi yêu cầu chọn nhân vật "+ch.name);}catch(err){show(err.message,true);}});li.append(" ",pick);list.append(li);});
    });
    ["data","items","maps","skills"].forEach(type=>c.addEventListener(type,e=>addMessage("Đã nhận dữ liệu "+type+" từ máy chủ ("+(e.detail.bytesRead??"") +" byte đọc).")));
    c.addEventListener("player-loaded", e => {
      const p=e.detail;
      if(p.name) addMessage("Đã vào game: "+p.name+" • HP "+p.hp+"/"+p.hpFull+" • MP "+p.mp+"/"+p.mpFull+" • Xu "+p.xu+" • Yên "+p.yen);
      else addMessage("Máy chủ gửi dữ liệu nhân vật; chưa giải mã được đầy đủ.");
    });
    c.addEventListener("map-info", e => {
      const m=e.detail;
      window.NinjaSchoolWorld?.setMap(m);
      addMessage("Bản đồ: "+m.displayName+" • khu "+m.zoneId+" • quái "+m.mobs.length+" • NPC "+m.npcs.length+" • vật phẩm "+m.items.length);
      show("Đã nhận bản đồ "+m.displayName+" từ máy chủ.");
    });
    c.addEventListener("teleport", e => addMessage("Dịch chuyển nhân vật • tọa độ "+(e.detail.x??"—")+", "+(e.detail.y??"—")));
    c.addEventListener("player-move", e => { window.NinjaSchoolWorld?.setPlayerMove(e.detail); addMessage("Người chơi "+e.detail.playerId+" di chuyển: "+e.detail.x+", "+e.detail.y); });

  }
  button.addEventListener("click",()=>{
    if(client) client.close();
    const url=$("bridgeUrl").value.trim(),username=$("username").value.trim(),password=$("password").value;
    try{
      client=new window.NinjaSchoolTransport({url});
      window.NinjaSchoolWorld?.setClient(client);
      bind(client);
      client.connect({username,password},{clientType:3,typeHD:1,width:960,height:540,isTouch:true,deviceName:"iPhone Safari H5",version:"2.20",versionIphone:1,language:0});
      show("Đang kết nối cầu nối WSS…");
    }catch(err){show(err.message,true);}
  });
})();
