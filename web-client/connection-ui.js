(() => {
  const $ = id => document.getElementById(id);
  const status = $("netStatus"), button = $("connectBtn");
  let client = null;
  let selectedMobIndex = -1;
  const requestedMobTemplates = new Set();
  const show = (message, bad=false) => { status.textContent=message; status.style.color=bad?"#ff9d9d":"#b8e7c5"; };
  const addMessage = message => { const p=document.createElement("p");p.textContent=message;$("serverMessages").prepend(p); };
  function bind(c) {
    c.addEventListener("state", e => show("Trạng thái: "+e.detail.state));
    c.addEventListener("error", e => { show(e.detail.message,true); addMessage(e.detail.message); });
    c.addEventListener("login-sent", () => show("Đã gửi thông tin đăng nhập. Đang chờ phản hồi máy chủ…"));
    c.addEventListener("message", e => addMessage(e.detail.message));
    c.addEventListener("chat", e => {
      const log=$("chatLog");
      const line=document.createElement("p");
      line.textContent="Người chơi "+e.detail.playerId+": "+e.detail.message;
      log.querySelector(".chat-hint")?.remove(); log.append(line); log.scrollTop=log.scrollHeight;
    });
    c.addEventListener("characters", e => {
      const area=$("characterArea"), list=$("characterList"); area.hidden=false; list.replaceChildren();
      if(!e.detail.characters.length){const li=document.createElement("li");li.textContent="Tài khoản chưa có nhân vật.";list.append(li);return;}
      e.detail.characters.forEach(ch=>{const li=document.createElement("li");li.textContent=ch.name+" • "+ch.className+" • cấp "+ch.level;const pick=document.createElement("button");pick.textContent="Chọn";pick.addEventListener("click",()=>{try{c.selectCharacter(ch.name);show("Đã gửi yêu cầu chọn nhân vật "+ch.name);}catch(err){show(err.message,true);}});li.append(" ",pick);list.append(li);});
    });
    c.addEventListener("skills", e => {
      window.NinjaSchoolSkills = e.detail;
      addMessage("Đã nhận "+e.detail.classes.length+" bộ kỹ năng từ máy chủ.");
      renderSkills();
    });
    c.addEventListener("player-loaded", e => {
      window.NinjaSchoolPlayer = e.detail;
      const p=e.detail, hud=$("playerHud");
      if(hud){
        hud.hidden=false;
        $("hudLevel").textContent="LV. "+(p.level ?? "—");
        $("hudHpText").textContent="HP "+(p.hp ?? "—")+"/"+(p.hpFull ?? "—");
        $("hudMpText").textContent="MP "+(p.mp ?? "—")+"/"+(p.mpFull ?? "—");
      }
      renderSkills();
    });
    c.addEventListener("data", e => {
      const detail=e.detail||{};
      window.NinjaSchoolMobTypes=detail.npcs||[];
      window.NinjaSchoolAssets={
        version:detail.version,
        arrow:detail.assets?.arrow,
        effect:detail.assets?.effect,
        image:detail.assets?.image,
        part:detail.assets?.part,
        skill:detail.assets?.skill
      };
      try {
        const decoder=window.NinjaSchoolSpriteData;
        if(!decoder) throw new Error("Chưa nạp bộ giải mã sprite");
        const images=decoder.parseNinjaImageTable(detail.assets.image);
        const parts=decoder.parseNinjaPartTable(detail.assets.part);
        window.NinjaSchoolSpriteTables={images,parts};
        addMessage("Đã giải mã bảng sprite gốc • "+images.length+" ảnh • "+parts.length+" bộ phận nhân vật.");
      } catch(error) {
        window.NinjaSchoolSpriteTables=null;
        addMessage("Không giải mã được bảng sprite: "+error.message);
      }
    });
    ["items","maps"].forEach(type=>c.addEventListener(type,e=>addMessage("Đã nhận dữ liệu "+type+" từ máy chủ ("+(e.detail.bytesRead??"") +" byte đọc).")));
    c.addEventListener("player-add", e => {
      const p=e.detail;
      window.NinjaSchoolWorld?.setPlayerAppearance(p);
      if(p.isMainchar && $("hudLevel")) $("hudLevel").textContent="LV. "+(p.level ?? "—");
    });
    c.addEventListener("player-remove", e => {
      window.NinjaSchoolWorld?.removePlayer(e.detail.playerId);
    });
    c.addEventListener("player-loaded", e => {
      const p=e.detail;
      if(p.name) addMessage("Đã vào game: "+p.name+" • HP "+p.hp+"/"+p.hpFull+" • MP "+p.mp+"/"+p.mpFull+" • Xu "+p.xu+" • Yên "+p.yen);
      else addMessage("Máy chủ gửi dữ liệu nhân vật; chưa giải mã được đầy đủ.");
    });
    c.addEventListener("tree-map", e => { window.NinjaSchoolWorld?.setTreeMap(e.detail); });
    c.addEventListener("map-info", e => {
      const m=e.detail;
      window.NinjaSchoolWorld?.setMap(m);
      const mobTemplateIds=[...new Set((m.mobs||[]).map(mob=>mob.templateId).filter(id=>Number.isInteger(id)&&id>=0&&id<=255))];
      for(const id of mobTemplateIds){
        if(requestedMobTemplates.has(id))continue;
        try{c.requestNpcTemplate(id);requestedMobTemplates.add(id);}
        catch(error){addMessage("Chưa yêu cầu được dữ liệu quái "+id+": "+error.message);}
      }
      addMessage("Bản đồ: "+m.displayName+" • khu "+m.zoneId+" • quái "+m.mobs.length+" • NPC "+m.npcs.length+" • vật phẩm "+m.items.length);
      show("Đã nhận bản đồ "+m.displayName+" từ máy chủ.");
    });
    c.addEventListener("mob-template", e => {
      const template=e.detail;
      window.NinjaSchoolMobTemplates=window.NinjaSchoolMobTemplates||{};
      window.NinjaSchoolMobTemplates[template.templateId]=template;
      window.NinjaSchoolWorld?.setMobTemplate(template);
      addMessage("Đã nhận hình quái gốc #"+template.templateId+" • "+template.images.length+" ảnh • "+template.frames.length+" khung.");
    });
    c.addEventListener("teleport", e => addMessage("Dịch chuyển nhân vật • tọa độ "+(e.detail.x??"—")+", "+(e.detail.y??"—")));
    c.addEventListener("player-move", e => { window.NinjaSchoolWorld?.setPlayerMove(e.detail); });

  }
  function renderMobTargets(map){
    const panel=$("targetPanel"), list=$("mobTargets"), attack=$("attackTargetBtn");
    if(!panel || !list || !attack)return;
    list.replaceChildren(); selectedMobIndex=-1;
    const mobs=Array.isArray(map.mobs)?map.mobs:[];
    mobs.forEach((mob,index)=>{
      if(mob.disabled || mob.hp<=0)return;
      const btn=document.createElement("button");
      btn.type="button";
      btn.textContent=(mob.isBoss?"BOSS ":"Quái ")+(index+1)+" • HP "+mob.hp;
      btn.addEventListener("click",()=>{
        selectedMobIndex=index;
        list.querySelectorAll("button").forEach(x=>x.classList.remove("selected"));
        btn.classList.add("selected");
        attack.disabled=false;
      });
      list.append(btn);
      if(selectedMobIndex<0){selectedMobIndex=index;btn.classList.add("selected");}
    });
    panel.hidden=list.childElementCount===0;
    attack.disabled=selectedMobIndex<0;
    attack.textContent=selectedMobIndex<0?"KHÔNG CÓ QUÁI CÒN SỐNG":"ĐÁNH QUÁI ĐANG CHỌN";
  }
  $("attackTargetBtn").addEventListener("click",()=>{
    if(!client){show("Chưa kết nối máy chủ.",true);return;}
    if(selectedMobIndex<0){show("Hãy chọn quái còn sống trước.",true);return;}
    try{
      client.attackNpc([selectedMobIndex]);
      show("Đã gửi lệnh tấn công quái số "+(selectedMobIndex+1)+".");
    }catch(err){show(err.message,true);}
  });
  function renderSkills(){
    const data=window.NinjaSchoolSkills, player=window.NinjaSchoolPlayer;
    if(!data || !player || !data.classes.length)return;
    const cls=data.classes[player.classId] || data.classes[0];
    if(!cls)return;
    const panel=$("skillPanel"), buttons=$("skillButtons");
    buttons.replaceChildren();
    const learned=new Set((player.skillIds||[]).map(Number));
    const seen=new Set();
    cls.templates.forEach(template=>{
      const skillId=Number(template.id);
      if(!Number.isInteger(skillId) || !learned.has(skillId) || seen.has(skillId))return;
      seen.add(skillId);
      const btn=document.createElement("button");
      btn.type="button"; btn.textContent=template.name;
      btn.title=template.description || template.name;
      btn.addEventListener("click",()=>{
        if(!client){show("Chưa kết nối máy chủ.",true);return;}
        try{client.selectSkill(skillId);show("Đã gửi chọn kỹ năng: "+template.name);}
        catch(err){show(err.message,true);}
      });
      buttons.append(btn);
    });
    panel.hidden=buttons.childElementCount===0;
  }
  $("chatForm").addEventListener("submit", event => {
    event.preventDefault();
    if(!client){show("Chưa kết nối máy chủ.",true);return;}
    const field=$("chatInput"), message=field.value.trim();
    if(!message)return;
    try{client.sendChatMap(message);field.value="";}catch(err){show(err.message,true);}
  });
  $("createCharacterBtn").addEventListener("click",()=>{
    if(!client){show("Chưa kết nối máy chủ.",true);return;}
    const name=$("newCharacterName").value.trim();
    const gender=Number($("newCharacterGender").value);
    const head=Number($("newCharacterHead").value);
    if(!/^[\p{L}\p{N}_]{3,16}$/u.test(name)){show("Tên nhân vật phải dài 3–16 ký tự, chỉ gồm chữ, số hoặc dấu gạch dưới.",true);return;}
    if(!Number.isInteger(head)||head<0||head>255){show("Head ID phải từ 0 đến 255.",true);return;}
    try{client.createCharacter(name,gender,head);show("Đã gửi yêu cầu tạo nhân vật "+name+". Đang chờ máy chủ xác nhận.");}
    catch(err){show(err.message,true);}
  });
  button.addEventListener("click",()=>{
    if(client) client.close();
    const url=$("bridgeUrl").value.trim(),username=$("username").value.trim(),password=$("password").value;
    requestedMobTemplates.clear();
    try{
      client=new window.NinjaSchoolTransport({url});
      window.NinjaSchoolWorld?.setClient(client);
      bind(client);
      client.connect({username,password},{clientType:3,typeHD:1,width:960,height:540,isTouch:true,deviceName:"iPhone Safari H5",version:"2.20",versionIphone:1,language:0});
      show("Đang kết nối cầu nối WSS…");
    }catch(err){show(err.message,true);}
  });
})();
