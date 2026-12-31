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
  }
  button.addEventListener("click",()=>{
    if(client) client.close();
    const url=$("bridgeUrl").value.trim(),username=$("username").value.trim(),password=$("password").value;
    try{
      client=new window.NinjaSchoolTransport({url});bind(client);
      client.connect({username,password},{clientType:3,typeHD:1,width:960,height:540,isTouch:true,deviceName:"iPhone Safari H5",version:"2.20",versionIphone:1,language:0});
      show("Đang kết nối cầu nối WSS…");
    }catch(err){show(err.message,true);}
  });
})();
