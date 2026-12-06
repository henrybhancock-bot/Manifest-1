const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const message = document.getElementById("message");
const promptText = document.getElementById("prompt");
const objective = document.getElementById("objective");

const keys = Object.create(null);

let viewW = 0;
let viewH = 0;
let dpr = 1;
let cameraX = 0;
let cameraY = 0;
let lastTime = 0;
let gameTime = 0;
let nearby = null;
let hasFuse = false;
let powerRestored = false;
let missionComplete = false;

const WORLD = { width: 3200, height: 900 };
const floorY = 760;

const platforms = [
  // Main floor
  { x: 0, y: 760, w: 700, h: 140 },
  { x: 820, y: 760, w: 690, h: 140 },
  { x: 1630, y: 760, w: 720, h: 140 },
  { x: 2470, y: 760, w: 730, h: 140 },

  // Lower, easier platforms
  { x: 260, y: 680, w: 310, h: 26 },
  { x: 610, y: 600, w: 240, h: 26 },
  { x: 960, y: 680, w: 300, h: 26 },
  { x: 1280, y: 600, w: 250, h: 26 },
  { x: 1740, y: 680, w: 300, h: 26 },
  { x: 2050, y: 590, w: 260, h: 26 },
  { x: 2580, y: 680, w: 260, h: 26 },
  { x: 2860, y: 600, w: 210, h: 26 }
];

const fuse = { x: 720, y: 480, w: 28, h: 36 };
const powerPanel = { x: 1780, y: 560, w: 44, h: 70 };
const airlock = { x: 3000, y: floorY, w: 100, h: 170 };

const player = {
  x: 120,
  y: floorY - 78,
  w: 34,
  h: 78,
  vx: 0,
  vy: 0,
  speed: 260,
  jumpPower: 590,
  onGround: false,
  facing: 1
};

function resizeCanvas() {
  dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));
  viewW = window.innerWidth;
  viewH = window.innerHeight;

  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  canvas.style.width = `${viewW}px`;
  canvas.style.height = `${viewH}px`;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();

window.addEventListener("keydown", event => {
  const key = event.key.toLowerCase();

  if (["arrowleft", "arrowright", "arrowup", " ", "w"].includes(key)) {
    event.preventDefault();
  }

  keys[key] = true;

  if (key === "e" && !event.repeat) {
    interact();
  }
});

window.addEventListener("keyup", event => {
  keys[event.key.toLowerCase()] = false;
});

window.addEventListener("blur", () => {
  for (const key in keys) keys[key] = false;
});

function update(dt) {
  gameTime += dt;
  if (missionComplete) return;

  const left = keys.a || keys.arrowleft;
  const right = keys.d || keys.arrowright;
  const jump = keys.w || keys.arrowup || keys[" "];

  player.vx = 0;

  if (left) {
    player.vx = -player.speed;
    player.facing = -1;
  }

  if (right) {
    player.vx = player.speed;
    player.facing = 1;
  }

  player.x += player.vx * dt;
  player.x = Math.max(0, Math.min(WORLD.width - player.w, player.x));

  if (jump && player.onGround && !keys._jumpLock) {
    player.vy = -player.jumpPower;
    player.onGround = false;
    keys._jumpLock = true;
  }

  if (!jump) keys._jumpLock = false;

  player.vy += 1450 * dt;
  player.vy = Math.min(player.vy, 950);

  const previousBottom = player.y + player.h;
  player.y += player.vy * dt;
  player.onGround = false;

  if (player.vy >= 0) {
    for (const p of platforms) {
      const horizontalOverlap =
        player.x + player.w > p.x &&
        player.x < p.x + p.w;

      const crossedTop =
        previousBottom <= p.y &&
        player.y + player.h >= p.y;

      if (horizontalOverlap && crossedTop) {
        player.y = p.y - player.h;
        player.vy = 0;
        player.onGround = true;
      }
    }
  }

  if (player.y > WORLD.height) {
    player.x = 120;
    player.y = floorY - player.h;
    player.vy = 0;
    message.textContent = "You climb back onto the deck.";
  }

  const targetX = player.x + player.w / 2 - viewW / 2;
  const targetY = player.y + player.h / 2 - viewH / 2;

  cameraX += (targetX - cameraX) * Math.min(1, dt * 5);
  cameraY += (targetY - cameraY) * Math.min(1, dt * 4);

  cameraX = Math.max(0, Math.min(WORLD.width - viewW, cameraX));
  cameraY = Math.max(0, Math.min(WORLD.height - viewH, cameraY));

  nearby = null;

  const playerCenter = {
    x: player.x + player.w / 2,
    y: player.y + player.h / 2
  };

  if (!hasFuse && distanceTo(playerCenter, fuse) < 100) {
    nearby = "fuse";
  } else if (!powerRestored && distanceTo(playerCenter, powerPanel) < 115) {
    nearby = "panel";
  } else if (distanceTo(playerCenter, airlock) < 135) {
    nearby = "airlock";
  }

  updatePrompt();
}

function distanceTo(a, b) {
  return Math.hypot(
    a.x - (b.x + (b.w || 0) / 2),
    a.y - (b.y + (b.h || 0) / 2)
  );
}

function updatePrompt() {
  if (nearby === "fuse") {
    promptText.textContent = "E — PICK UP FUSE";
  } else if (nearby === "panel") {
    promptText.textContent = hasFuse
      ? "E — RESTORE POWER"
      : "POWER CONSOLE — FUSE REQUIRED";
  } else if (nearby === "airlock") {
    promptText.textContent = powerRestored
      ? "E — OPEN AIRLOCK"
      : "AIRLOCK LOCKED";
  } else {
    promptText.textContent = "";
  }
}

function interact() {
  if (nearby === "fuse" && !hasFuse) {
    hasFuse = true;
    message.textContent = "Replacement fuse secured. The power console is ahead.";
    objective.textContent = "OBJECTIVE: Restore power to the airlock";
  } else if (nearby === "panel" && hasFuse) {
    hasFuse = false;
    powerRestored = true;
    message.textContent = "Power restored. The airlock is responding.";
    objective.textContent = "OBJECTIVE: Reach the airlock";
  } else if (nearby === "airlock" && powerRestored) {
    missionComplete = true;
    message.textContent = "Airlock cycling. End of this prototype mission.";
    objective.textContent = "MISSION COMPLETE";
    promptText.textContent = "";
  }
}

// -------------------- Rendering --------------------

function draw() {
  ctx.clearRect(0, 0, viewW, viewH);

  const sky = ctx.createLinearGradient(0, 0, 0, viewH);
  sky.addColorStop(0, "#050c14");
  sky.addColorStop(0.58, "#0a1822");
  sky.addColorStop(1, "#101f29");

  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.save();
  ctx.translate(-cameraX, -cameraY);

  drawParallax();
  drawRoomArchitecture();
  drawPlatforms();
  drawDecor();
  drawFuse();
  drawPowerPanel();
  drawAirlock();
  drawPlayer();

  ctx.restore();
  drawVignette();
}

function drawParallax() {
  ctx.save();
  ctx.translate(cameraX * 0.22, cameraY * 0.1);

  for (let i = 0; i < 95; i++) {
    const x = (i * 197 + 73) % WORLD.width;
    const y = (i * 83 + 31) % 560;

    ctx.fillStyle = i % 7 === 0 ? "#5ba8c4" : "#263c4b";
    ctx.fillRect(x, y, i % 7 === 0 ? 3 : 1, i % 7 === 0 ? 3 : 1);
  }

  ctx.restore();
}

function drawRoomArchitecture() {
  for (let x = 0; x < WORLD.width; x += 160) {
    const wallShade = Math.floor(x / 160) % 2
      ? "#142832"
      : "#172d37";

    ctx.fillStyle = wallShade;
    ctx.fillRect(x, 120, 158, 640);

    ctx.strokeStyle = "#263f49";
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 5, 126, 148, 628);

    for (let y = 150; y < 740; y += 78) {
      ctx.strokeStyle = "#203740";
      ctx.beginPath();
      ctx.moveTo(x + 8, y);
      ctx.lineTo(x + 150, y);
      ctx.stroke();
    }

    ctx.fillStyle = "#506a73";

    for (const bx of [x + 14, x + 145]) {
      for (const by of [142, 738]) {
        ctx.fillRect(bx, by, 4, 4);
      }
    }
  }

  ctx.fillStyle = "#0a151d";
  ctx.fillRect(0, 0, WORLD.width, 120);

  for (let x = 0; x < WORLD.width; x += 240) {
    ctx.fillStyle = "#1c303b";
    ctx.fillRect(x, 76, 210, 24);

    ctx.fillStyle = "#304752";
    ctx.fillRect(x + 8, 80, 194, 3);
  }

  for (let x = 130; x < WORLD.width; x += 430) {
    const flicker = 0.72 + Math.sin(gameTime * 3 + x) * 0.12;

    ctx.fillStyle = `rgba(74, 211, 231, ${0.1 * flicker})`;
    ctx.fillRect(x - 35, 105, 180, 95);

    ctx.fillStyle = "#224b59";
    ctx.fillRect(x, 112, 100, 12);

    ctx.fillStyle = `rgba(111, 236, 255, ${flicker})`;
    ctx.fillRect(x + 8, 115, 84, 5);
  }

  ctx.fillStyle = "#0c171e";
  ctx.fillRect(0, floorY, WORLD.width, 140);

  for (let x = 0; x < WORLD.width; x += 80) {
    ctx.fillStyle = "#1c3039";
    ctx.fillRect(x, floorY + 8, 76, 8);

    ctx.fillStyle = "#13242c";
    ctx.fillRect(x + 4, floorY + 28, 68, 62);

    ctx.strokeStyle = "#2c414b";
    ctx.strokeRect(x + 4, floorY + 28, 68, 62);

    ctx.fillStyle = "#314954";
    ctx.fillRect(x + 12, floorY + 100, 4, 4);
    ctx.fillRect(x + 60, floorY + 100, 4, 4);
  }
}

function drawPlatforms() {
  for (const p of platforms) {
    ctx.fillStyle = "#0b151c";
    ctx.fillRect(p.x, p.y, p.w, p.h);

    ctx.fillStyle = "#263d47";
    ctx.fillRect(p.x, p.y, p.w, 7);

    ctx.fillStyle = "#4c6670";
    ctx.fillRect(p.x, p.y, p.w, 2);

    for (let x = p.x + 16; x < p.x + p.w; x += 48) {
      ctx.fillStyle = "#1b2d36";
      ctx.fillRect(x, p.y + 12, 34, Math.max(5, p.h - 18));

      ctx.fillStyle = "#344c57";
      ctx.fillRect(x + 4, p.y + 15, 2, 3);
    }
  }
}

function drawDecor() {
  for (let x = 180; x < WORLD.width; x += 510) {
    drawLamp(x, 310 + (Math.floor(x / 510) % 2) * 85);

    ctx.fillStyle = "#253b45";
    ctx.fillRect(x - 42, 405, 84, 48);

    ctx.fillStyle = "#0a151c";
    ctx.fillRect(x - 34, 413, 68, 32);

    ctx.fillStyle = "#2c5966";
    ctx.fillRect(x - 26, 420, 22, 4);

    ctx.fillStyle = "#d18b43";
    ctx.fillRect(x + 8, 420, 18, 4);
  }

  ctx.fillStyle = "#263b45";
  ctx.fillRect(0, 238, WORLD.width, 13);

  ctx.fillStyle = "#40545d";
  ctx.fillRect(0, 238, WORLD.width, 3);

  for (let x = 0; x < WORLD.width; x += 320) {
    ctx.fillStyle = "#0d1b23";
    ctx.fillRect(x + 30, 230, 18, 28);

    ctx.fillStyle = "#344b55";
    ctx.fillRect(x + 33, 233, 12, 22);
  }

  for (let i = 0; i < 32; i++) {
    const x = 90 + i * 97;
    const y = floorY - 8 - (i % 3) * 4;

    ctx.fillStyle = i % 2 ? "#24353d" : "#18272f";

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 13, y - 5);
    ctx.lineTo(x + 24, y);
    ctx.lineTo(x + 17, y + 3);
    ctx.closePath();
    ctx.fill();
  }

  drawSign(400, 180, "CREW HABITAT", "#4bcfe5");
  drawSign(1430, 180, "POWER / LIFE SUPPORT", "#d6a45d");
  drawSign(2640, 180, "AIRLOCK 03", "#e06b67");
}

function drawLamp(x, y) {
  const pulse = 0.75 + Math.sin(gameTime * 2.7 + x) * 0.2;

  ctx.fillStyle = "#13242d";
  ctx.fillRect(x - 17, y - 20, 34, 54);

  ctx.fillStyle = "#39535e";
  ctx.fillRect(x - 12, y - 15, 24, 44);

  ctx.fillStyle = `rgba(85, 220, 242, ${pulse})`;
  ctx.shadowColor = "#51d9f0";
  ctx.shadowBlur = 16;
  ctx.fillRect(x - 5, y - 8, 10, 30);
  ctx.shadowBlur = 0;
}

function drawSign(x, y, text, color) {
  ctx.fillStyle = "#08131a";
  ctx.fillRect(x, y, 190, 34);

  ctx.strokeStyle = "#344c57";
  ctx.strokeRect(x, y, 190, 34);

  ctx.fillStyle = color;
  ctx.font = "bold 12px monospace";
  ctx.textAlign = "center";
  ctx.fillText(text, x + 95, y + 21);
  ctx.textAlign = "left";
}

function drawFuse() {
  if (hasFuse) return;

  const bob = Math.sin(gameTime * 3) * 4;
  const x = fuse.x;
  const y = fuse.y + bob;

  ctx.save();
  ctx.translate(x, y);

  ctx.shadowColor = "#f5b64c";
  ctx.shadowBlur = 18;

  ctx.fillStyle = "#e2a33d";
  ctx.fillRect(-14, -20, 28, 34);

  ctx.fillStyle = "#fff0a8";
  ctx.fillRect(-5, -17, 10, 28);

  ctx.fillStyle = "#fff7d2";
  ctx.fillRect(-10, -23, 20, 5);

  ctx.shadowBlur = 0;
  ctx.restore();
}

function drawPowerPanel() {
  const x = powerPanel.x;
  const y = powerPanel.y;

  ctx.fillStyle = "#0b171f";
  ctx.fillRect(x - 32, y - 48, 64, 96);

  ctx.strokeStyle = "#3d5964";
  ctx.lineWidth = 3;
  ctx.strokeRect(x - 32, y - 48, 64, 96);

  ctx.fillStyle = powerRestored ? "#49efb0" : "#e75b58";
  ctx.shadowColor = ctx.fillStyle;
  ctx.shadowBlur = 14;
  ctx.fillRect(x - 8, y - 30, 16, 10);
  ctx.shadowBlur = 0;

  ctx.fillStyle = "#344e59";
  ctx.fillRect(x - 20, y - 8, 40, 5);
  ctx.fillRect(x - 20, y + 4, 40, 5);
  ctx.fillRect(x - 20, y + 16, 26, 5);
}

function drawAirlock() {
  const x = airlock.x;
  const y = airlock.y;

  ctx.fillStyle = "#101c25";
  ctx.fillRect(x - 56, y - 190, 112, 190);

  ctx.strokeStyle = powerRestored ? "#50ddeb" : "#794b4d";
  ctx.lineWidth = 7;
  ctx.strokeRect(x - 50, y - 184, 100, 184);

  ctx.fillStyle = powerRestored ? "#1b4653" : "#201e27";
  ctx.fillRect(x - 39, y - 172, 78, 170);

  ctx.fillStyle = powerRestored ? "#5ee7f4" : "#a04d4e";
  ctx.shadowColor = ctx.fillStyle;
  ctx.shadowBlur = 18;
  ctx.fillRect(x - 4, y - 155, 8, 132);
  ctx.shadowBlur = 0;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 48, y - 18, 96, 16);
  ctx.clip();

  ctx.fillStyle = "#d8a34a";

  for (let sx = x - 70; sx < x + 70; sx += 24) {
    ctx.beginPath();
    ctx.moveTo(sx, y - 18);
    ctx.lineTo(sx + 12, y - 18);
    ctx.lineTo(sx - 4, y - 2);
    ctx.lineTo(sx - 16, y - 2);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawPlayer() {
  ctx.save();
  ctx.translate(player.x + player.w / 2, player.y + player.h / 2);

  if (player.facing < 0) ctx.scale(-1, 1);

  const moving = Math.abs(player.vx) > 0;
  const stride = moving && player.onGround
    ? Math.sin(gameTime * 12) * 5
    : 0;

  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.ellipse(0, 39, 24, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#243d49";
  ctx.fillRect(-20, -20, 10, 34);

  ctx.fillStyle = "#45636f";
  ctx.fillRect(-18, -16, 6, 25);

  ctx.fillStyle = "#a8bac5";
  ctx.fillRect(-10, 12, 9, 22 + stride);
  ctx.fillRect(2, 12, 9, 22 - stride);

  ctx.fillStyle = "#253b47";
  ctx.fillRect(-13, 31 + stride, 15, 7);
  ctx.fillRect(0, 31 - stride, 15, 7);

  const suit = ctx.createLinearGradient(-15, 0, 15, 0);
  suit.addColorStop(0, "#607986");
  suit.addColorStop(0.5, "#d4e0e6");
  suit.addColorStop(1, "#8197a3");

  ctx.fillStyle = suit;
  ctx.fillRect(-14, -22, 28, 38);

  ctx.fillStyle = "#1b3543";
  ctx.fillRect(-6, -11, 13, 13);

  ctx.fillStyle = "#62e8f5";
  ctx.fillRect(-2, -7, 6, 4);

  ctx.fillStyle = "#b6c7d0";
  ctx.fillRect(-19, -18, 8, 25);
  ctx.fillRect(11, -18, 8, 25);

  ctx.fillStyle = "#334e5b";
  ctx.fillRect(-20, 3, 10, 6);
  ctx.fillRect(10, 3, 10, 6);

  ctx.fillStyle = "#c4d2da";
  ctx.beginPath();
  ctx.ellipse(0, -30, 17, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#071722";
  ctx.beginPath();
  ctx.ellipse(4, -30, 12, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#4ad9f3";
  ctx.fillRect(-2, -39, 11, 3);

  ctx.restore();
}

function drawVignette() {
  const gradient = ctx.createRadialGradient(
    viewW / 2,
    viewH / 2,
    Math.min(viewW, viewH) * 0.2,
    viewW / 2,
    viewH / 2,
    Math.max(viewW, viewH) * 0.75
  );

  gradient.addColorStop(0, "rgba(0,0,0,0)");
  gradient.addColorStop(1, "rgba(0,0,0,0.38)");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, viewW, viewH);
}

function gameLoop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000 || 0, 0.033);
  lastTime = timestamp;

  update(dt);
  draw();

  requestAnimationFrame(gameLoop);
}

message.textContent = "The ship is silent...";
objective.textContent = "OBJECTIVE: Find a replacement fuse";
promptText.textContent = "";

requestAnimationFrame(gameLoop);