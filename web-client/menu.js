
(() => {
  const menu=document.getElementById("mainMenu");
  const start=document.getElementById("menuStart");
  const guideButton=document.getElementById("menuGuideToggle");
  const guide=document.getElementById("menuGuide");
  if(!menu||!start||!guideButton||!guide)return;
  start.addEventListener("click",()=>{
    menu.classList.add("menu-hidden");
    document.getElementById("bridgeUrl")?.focus({preventScroll:true});
    document.getElementById("netStatus").textContent="Nhập địa chỉ WSS, tài khoản và mật khẩu để kết nối máy chủ.";
  });
  guideButton.addEventListener("click",()=>{
    guide.hidden=!guide.hidden;
    guideButton.textContent=guide.hidden?"HƯỚNG DẪN":"ĐÓNG HƯỚNG DẪN";
  });
})();
