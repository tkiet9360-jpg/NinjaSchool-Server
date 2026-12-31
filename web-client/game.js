(() => {
  "use strict";
  const canvas = document.getElementById("game");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  let lastNotice = 0;

  function drawWaitingScreen() {
    const gradient = ctx.createLinearGradient(0, 0, 0, H);
    gradient.addColorStop(0, "#14243a");
    gradient.addColorStop(1, "#263d43");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    // A restrained loading scene, not a fake playable character or fabricated map.
    ctx.fillStyle = "rgba(235, 196, 116, .12)";
    ctx.beginPath();
    ctx.arc(W * .78, H * .24, 76, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e8c987";
    ctx.beginPath();
    ctx.arc(W * .78, H * .24, 30, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#304b4a";
    ctx.beginPath();
    ctx.moveTo(0, H * .72);
    ctx.lineTo(W * .18, H * .36);
    ctx.lineTo(W * .34, H * .72);
    ctx.lineTo(W * .55, H * .31);
    ctx.lineTo(W * .78, H * .72);
    ctx.lineTo(W, H * .4);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#d9e5ed";
    ctx.textAlign = "center";
    ctx.font = "700 27px system-ui, sans-serif";
    ctx.fillText("NINJA SCHOOL H5", W / 2, H * .48);
    ctx.font = "16px system-ui, sans-serif";
    ctx.fillStyle = "#c0d0d8";
    ctx.fillText("Đang chờ dữ liệu bản đồ từ máy chủ", W / 2, H * .55);
    ctx.font = "13px system-ui, sans-serif";
    ctx.fillStyle = "#9fb3bf";
    ctx.fillText("Kết nối WSS và đăng nhập để vào thế giới Ninja", W / 2, H * .61);
  }

  function frame() {
    if (window.NinjaSchoolWorld && window.NinjaSchoolWorld.draw()) {
      requestAnimationFrame(frame);
      return;
    }
    drawWaitingScreen();
    requestAnimationFrame(frame);
  }

  // Controls become meaningful only after the server supplies a real map.
  function press(key) {
    if (!window.NinjaSchoolWorld || !window.NinjaSchoolWorld.draw()) return;
    if (key === "left") window.NinjaSchoolWorld.move(-1, 0);
    else if (key === "right") window.NinjaSchoolWorld.move(1, 0);
    else if (key === "up") window.NinjaSchoolWorld.move(0, -1);
    else if (key === "down") window.NinjaSchoolWorld.move(0, 1);
    else if (key === "attack") {
      document.getElementById("attackTargetBtn")?.click();
    }
  }

  document.querySelectorAll("[data-key]").forEach(button => {
    const key = button.dataset.key;
    let held = null;
    button.addEventListener("pointerdown", event => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      press(key);
      if (["left", "right", "up", "down"].includes(key)) {
        held = window.setInterval(() => press(key), 110);
      }
    });
    const stop = event => {
      if (event) event.preventDefault();
      if (held !== null) window.clearInterval(held);
      held = null;
    };
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(type => button.addEventListener(type, stop));
  });

  window.addEventListener("keydown", event => {
    const keys = {
      ArrowLeft: "left", ArrowRight: "right",
      ArrowUp: "up", ArrowDown: "down",
      z: "attack", Z: "attack", x: "jump", X: "jump"
    };
    const key = keys[event.key];
    if (!key) return;
    event.preventDefault();
    if (key !== "jump") press(key);
  });
  requestAnimationFrame(frame);
})();
