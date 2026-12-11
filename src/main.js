const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

const hudEl = document.getElementById("hud");
const playerBadgeEl = document.getElementById("playerBadge");
const rainStatusEl = document.getElementById("rainStatus");
const pauseBtn = document.getElementById("pauseBtn");
const soundBtn = document.getElementById("soundBtn");

const loginOverlay = document.getElementById("loginOverlay");
const loginForm = document.getElementById("loginForm");
const playerNameInput = document.getElementById("playerNameInput");
const formMessage = document.getElementById("formMessage");

const endOverlay = document.getElementById("endOverlay");
const endTitleEl = document.getElementById("endTitle");
const endSummaryEl = document.getElementById("endSummary");
const playAgainBtn = document.getElementById("playAgainBtn");
const changeNameBtn = document.getElementById("changeNameBtn");

let w = 1024;
let h = 700;
let groundY = Math.round(h * 0.77);

let playerName = "";
let activeGame = false;
let ended = false;
let paused = false;
let soundEnabled = true;

let elapsed = 0;
let score = 0;
let touchStartY = null;

// Rain & umbrella protection state
let isRaining = false;
let weatherTimer = 0;
let umbrellaCharges = 0;
let rainExposure = 0;

const ant = {
  x: 160,
  y: groundY - 28,
  w: 36,
  h: 28,
  vy: 0,
  grounded: true,
  jumpsUsed: 0,
  maxJumps: 2
};

let waterPatches = [];
let sugarItems = [];
let umbrellas = [];
let mountains = [];
let lake = null;

let audioCtx = null;

function unlockAudio() {
  if (!soundEnabled) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  if (!audioCtx) {
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
}

function playTone(freq = 520, duration = 0.08, type = "triangle", gainValue = 0.06) {
  if (!soundEnabled || !audioCtx || audioCtx.state !== "running") return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(gainValue, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function updateHud() {
  if (playerBadgeEl) {
    playerBadgeEl.textContent = playerName || "Runner";
  }
  if (rainStatusEl) {
    if (!isRaining) {
      rainStatusEl.textContent =
        umbrellaCharges > 0 ? `Clear | Umbrellas: ${umbrellaCharges}` : "Weather: Clear";
    } else if (umbrellaCharges > 0) {
      rainStatusEl.textContent = `Rain: Umbrella Active (${umbrellaCharges})`;
    } else {
      rainStatusEl.textContent = "Rain: Collect an Umbrella!";
    }
  }
  if (pauseBtn) {
    pauseBtn.textContent = paused ? "Resume" : "Pause";
  }
  if (soundBtn) {
    soundBtn.textContent = soundEnabled ? "Sound: On" : "Sound: Off";
  }
}

function resize() {
  const oldGround = groundY || Math.round((window.innerHeight || 700) * 0.77);
  const vp = window.visualViewport;
  const vw = vp ? vp.width : window.innerWidth;
  const vh = vp ? vp.height : window.innerHeight;

  w = canvas.width = Math.max(320, Math.round(vw || 1024));
  h = canvas.height = Math.max(320, Math.round(vh || 700));
  groundY = Math.round(h * 0.77);

  ant.x = Math.min(160, Math.max(64, Math.round(w * 0.2)));

  if (ant.grounded) {
    ant.y = groundY - ant.h;
    ant.vy = 0;
  } else {
    ant.y += groundY - oldGround;
    if (ant.y > groundY - ant.h) {
      ant.y = groundY - ant.h;
      ant.vy = 0;
      ant.grounded = true;
      ant.jumpsUsed = 0;
    }
  }

  waterPatches.forEach((wp) => {
    wp.y = groundY + 2;
  });

  if (lake) {
    lake.boatY = groundY + 6;
  }
}

function addWaterPatch(x) {
  waterPatches.push({
    x,
    y: groundY + 2,
    width: 76
  });
}

function addSugarArc(startX, count = 3, elevated = false) {
  for (let i = 0; i < count; i++) {
    const x = startX + i * 44;
    const arcOffset = elevated ? Math.sin((i / Math.max(1, count - 1)) * Math.PI) * 56 : 0;
    sugarItems.push({
      x,
      y: groundY - 26 - arcOffset,
      r: 8,
      collected: false
    });
  }
}

function addUmbrella(x, yOffset = 46) {
  umbrellas.push({
    x,
    y: groundY - yOffset,
    r: 14,
    collected: false
  });
}

function addMountain(x) {
  mountains.push({
    x,
    baseY: groundY,
    width: 150,
    height: 110
  });
}

function createLakeInstance(startX) {
  return {
    x: startX,
    width: 190,
    boatX: startX + 18,
    boatY: groundY + 6,
    boatWidth: 46,
    boatSpeed: 150,
    boatActive: true,
    boatCrossing: false,
    boatDone: false
  };
}

function resetRun() {
  elapsed = 0;
  score = 0;
  ended = false;
  paused = false;
  activeGame = true;
  isRaining = false;
  weatherTimer = 0;
  umbrellaCharges = 1;
  rainExposure = 0;

  ant.x = Math.min(160, Math.max(64, Math.round(w * 0.2)));
  ant.y = groundY - ant.h;
  ant.vy = 0;
  ant.grounded = true;
  ant.jumpsUsed = 0;

  waterPatches = [];
  sugarItems = [];
  umbrellas = [];
  mountains = [];

  const firstSafeX = Math.max(ant.x + 260, Math.round(w * 0.78));
  addWaterPatch(firstSafeX);
  addSugarArc(ant.x + 120, 3, false);
  addUmbrella(ant.x + 220, 48);
  addMountain(firstSafeX + 260);
  lake = createLakeInstance(firstSafeX + 520);

  if (loginOverlay) loginOverlay.classList.add("hidden");
  if (endOverlay) endOverlay.classList.add("hidden");
  if (hudEl) hudEl.classList.remove("hidden");
  updateHud();
}

function triggerJump() {
  unlockAudio();
  if (!activeGame || ended || paused) return;
  if (ant.jumpsUsed < ant.maxJumps) {
    ant.vy = ant.jumpsUsed === 0 ? -560 : -500;
    ant.grounded = false;
    ant.jumpsUsed += 1;
    playTone(ant.jumpsUsed === 1 ? 480 : 640, 0.09, "triangle", 0.06);
  }
}

function triggerFastDrop() {
  unlockAudio();
  if (!activeGame || ended || paused) return;
  if (!ant.grounded) {
    ant.vy = Math.max(ant.vy + 420, 680);
    playTone(260, 0.07, "sawtooth", 0.04);
  }
}

function triggerEnd(reason = "Run Over") {
  if (ended) return;
  ended = true;
  activeGame = false;
  playTone(180, 0.22, "sawtooth", 0.07);

  if (endTitleEl) {
    endTitleEl.textContent = reason;
  }
  if (endSummaryEl) {
    endSummaryEl.textContent = `${playerName || "Runner"} scored ${score} points.`;
  }
  if (endOverlay) {
    endOverlay.classList.remove("hidden");
  }
}

function update(dt) {
  if (!activeGame || ended || paused) return;

  elapsed += dt;
  const scrollSpeed = 230 + Math.min(140, elapsed * 4);
  score += Math.floor(dt * 12);

  // Rain cycle after 6s startup buffer
  if (elapsed > 6) {
    weatherTimer += dt;
    if (!isRaining && weatherTimer >= 10) {
      isRaining = true;
      weatherTimer = 0;
      rainExposure = 0;
      if (umbrellas.length === 0) {
        addUmbrella(w + 120, 52);
      }
      updateHud();
    } else if (isRaining && weatherTimer >= 8) {
      isRaining = false;
      weatherTimer = 0;
      rainExposure = 0;
      updateHud();
    }
  }

  // Rain protection via collected umbrellas
  if (isRaining) {
    if (umbrellaCharges > 0) {
      rainExposure = 0;
      // Consume 1 umbrella charge every 4 seconds of active rain protection
      if (weatherTimer > 0 && Math.floor(weatherTimer / 4) > Math.floor((weatherTimer - dt) / 4)) {
        umbrellaCharges = Math.max(0, umbrellaCharges - 1);
        playTone(600, 0.06, "sine", 0.04);
      }
    } else {
      rainExposure += dt;
      if (rainExposure >= 2.2) {
        triggerEnd("Caught in the rain without an umbrella");
        return;
      }
    }
  }
  updateHud();

  // Ant vertical physics
  if (!ant.grounded || lake?.boatCrossing) {
    ant.vy += 1450 * dt;
    ant.y += ant.vy * dt;
  }

  // Lake single-crossing boat logic
  if (lake) {
    lake.x -= scrollSpeed * dt;
    lake.boatX -= scrollSpeed * dt;
    lake.boatY = groundY + 6;

    const nearBoat =
      lake.boatActive &&
      !lake.boatCrossing &&
      !lake.boatDone &&
      Math.abs(ant.x + ant.w * 0.5 - (lake.boatX + lake.boatWidth * 0.5)) < 42 &&
      ant.y + ant.h >= groundY - 24;

    if (nearBoat) {
      lake.boatCrossing = true;
      lake.boatActive = false;
      ant.grounded = false;
      ant.vy = 0;
    }

    if (lake.boatCrossing) {
      lake.boatX += lake.boatSpeed * dt;
      ant.x = lake.boatX + 4;
      ant.y = lake.boatY - ant.h - 4;

      const farShoreX = lake.x + lake.width + 16;
      if (lake.boatX >= farShoreX) {
        lake.boatCrossing = false;
        lake.boatDone = true;
        lake.boatActive = false;
        ant.x = Math.min(Math.max(120, Math.round(w * 0.22)), farShoreX + 12);
        ant.y = groundY - ant.h;
        ant.vy = 0;
        ant.grounded = true;
        ant.jumpsUsed = 0;
        playTone(720, 0.1, "sine", 0.06);
      }
    }

    if (lake.x + lake.width < -200) {
      const nextLakeX = Math.max(w + 380, (waterPatches.at(-1)?.x || w) + 460);
      lake = createLakeInstance(nextLakeX);
    }
  }

  // Ground landing when not crossing boat
  if (!lake?.boatCrossing && ant.y >= groundY - ant.h) {
    ant.y = groundY - ant.h;
    ant.vy = 0;
    ant.grounded = true;
    ant.jumpsUsed = 0;
  }

  // Scroll & check water patches (with 1.0s startup grace)
  waterPatches = waterPatches.filter((wp) => {
    wp.x -= scrollSpeed * dt;
    wp.y = groundY + 2;

    const inPatchX =
      ant.x + ant.w - 10 > wp.x - wp.width * 0.44 &&
      ant.x + 10 < wp.x + wp.width * 0.44;
    const onGround = ant.y + ant.h >= groundY - 2;

    if (elapsed > 1.0 && !lake?.boatCrossing && inPatchX && onGround) {
      triggerEnd("Stepped into a water patch");
      return false;
    }

    return wp.x > -140;
  });

  if (waterPatches.length === 0 || waterPatches.at(-1).x < w - 260) {
    const spawnX = Math.max(w + 180, (waterPatches.at(-1)?.x || w) + 340 + Math.random() * 140);
    addWaterPatch(spawnX);
    addSugarArc(spawnX - 110, 3, true);
  }

  // Scroll & collect umbrellas
  umbrellas = umbrellas.filter((umb) => {
    umb.x -= scrollSpeed * dt;
    umb.y = groundY - 48;
    const dx = umb.x - (ant.x + ant.w * 0.5);
    const dy = umb.y - (ant.y + ant.h * 0.5);
    if (!umb.collected && Math.hypot(dx, dy) < umb.r + 22) {
      umb.collected = true;
      umbrellaCharges += 1;
      rainExposure = 0;
      score += 30;
      playTone(780, 0.09, "triangle", 0.06);
      updateHud();
      return false;
    }
    return !umb.collected && umb.x > -60;
  });

  if (umbrellas.length === 0 && Math.random() < dt * 0.28) {
    addUmbrella(w + 140, 48);
  }

  // Scroll & collect sugar items
  sugarItems = sugarItems.filter((item) => {
    item.x -= scrollSpeed * dt;
    const dx = item.x - (ant.x + ant.w * 0.5);
    const dy = item.y - (ant.y + ant.h * 0.5);
    if (!item.collected && Math.hypot(dx, dy) < item.r + 20) {
      item.collected = true;
      score += 25;
      playTone(880, 0.07, "sine", 0.05);
      return false;
    }
    return !item.collected && item.x > -60;
  });

  // Scroll mountains
  mountains = mountains.filter((m) => {
    m.x -= scrollSpeed * 0.45 * dt;
    m.baseY = groundY;
    return m.x > -m.width;
  });

  if (mountains.length === 0 || mountains.at(-1).x < w - 120) {
    addMountain(w + 140);
  }
}

function draw() {
  ctx.clearRect(0, 0, w, h);

  // Sky
  ctx.fillStyle = isRaining ? "#94a3b8" : "#dff3ff";
  ctx.fillRect(0, 0, w, groundY);

  // Mountains
  mountains.forEach((m) => {
    ctx.fillStyle = isRaining ? "#64748b" : "#9bb8cf";
    ctx.beginPath();
    ctx.moveTo(m.x - m.width * 0.5, m.baseY);
    ctx.lineTo(m.x, m.baseY - m.height);
    ctx.lineTo(m.x + m.width * 0.5, m.baseY);
    ctx.closePath();
    ctx.fill();
  });

  // Ground
  ctx.fillStyle = "#5a8f3d";
  ctx.fillRect(0, groundY, w, h - groundY);

  // Lake & boat
  if (lake) {
    ctx.fillStyle = "#2b8cbe";
    ctx.fillRect(lake.x, groundY, lake.width, h - groundY);

    if (!lake.boatDone || lake.boatCrossing) {
      ctx.fillStyle = "#8c510a";
      ctx.fillRect(lake.boatX, lake.boatY - 8, lake.boatWidth, 12);
    }
  }

  // Water patches
  waterPatches.forEach((wp) => {
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.ellipse(wp.x, wp.y + 4, wp.width * 0.45, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Collectible umbrellas
  umbrellas.forEach((umb) => {
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(umb.x, umb.y);
    ctx.lineTo(umb.x, umb.y + 15);
    ctx.stroke();

    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.arc(umb.x, umb.y, umb.r, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
  });

  // Sugar items
  sugarItems.forEach((item) => {
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(item.x - item.r, item.y - item.r, item.r * 2, item.r * 2, 3);
    ctx.fill();
    ctx.stroke();
  });

  // Ant
  ctx.fillStyle = "#7c2d12";
  ctx.beginPath();
  ctx.ellipse(ant.x + ant.w * 0.5, ant.y + ant.h * 0.55, ant.w * 0.45, ant.h * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();

  // Active umbrella shield over ant when protected during rain
  if (isRaining && umbrellaCharges > 0) {
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ant.x + ant.w * 0.5, ant.y - 16);
    ctx.lineTo(ant.x + ant.w * 0.5, ant.y + 2);
    ctx.stroke();

    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.arc(ant.x + ant.w * 0.5, ant.y - 16, 18, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Rain streaks
  if (isRaining) {
    ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 36; i++) {
      const rx = ((i * 97 + elapsed * 320) % w);
      const ry = ((i * 61 + elapsed * 640) % groundY);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + 14);
      ctx.stroke();
    }
  }

  // Score
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 18px sans-serif";
  ctx.fillText(`Score: ${score}`, 16, 30);
}

let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

// Login form handling (supports both submit and button click)
if (loginForm) {
  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const cleaned = (playerNameInput?.value || "").trim();
    if (!cleaned) {
      if (formMessage) formMessage.textContent = "Please enter your name to start.";
      playerNameInput?.focus();
      return;
    }
    playerName = cleaned;
    if (formMessage) formMessage.textContent = "";
    unlockAudio();
    resetRun();
  });
}

if (playAgainBtn) {
  playAgainBtn.addEventListener("click", () => {
    unlockAudio();
    resetRun();
  });
}

if (changeNameBtn) {
  changeNameBtn.addEventListener("click", () => {
    activeGame = false;
    ended = false;
    paused = false;
    if (endOverlay) endOverlay.classList.add("hidden");
    if (hudEl) hudEl.classList.add("hidden");
    if (loginOverlay) loginOverlay.classList.remove("hidden");
    playerNameInput?.focus();
  });
}

if (pauseBtn) {
  pauseBtn.addEventListener("click", () => {
    if (!activeGame || ended) return;
    paused = !paused;
    updateHud();
  });
}

if (soundBtn) {
  soundBtn.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    if (soundEnabled) unlockAudio();
    updateHud();
  });
}

// Keyboard controls
window.addEventListener("keydown", (e) => {
  if (!activeGame || ended) return;
  if (e.code === "Space" || e.code === "ArrowUp") {
    e.preventDefault();
    triggerJump();
  } else if (e.code === "ArrowDown") {
    e.preventDefault();
    triggerFastDrop();
  } else if (e.code === "KeyP") {
    paused = !paused;
    updateHud();
  }
});

// Mobile touch & pointer controls on canvas only (never blocking login form/buttons)
canvas.addEventListener(
  "pointerdown",
  (e) => {
    if (!activeGame || ended || paused) return;
    e.preventDefault();
    unlockAudio();
    touchStartY = e.clientY;
    triggerJump();
  },
  { passive: false }
);

canvas.addEventListener(
  "pointermove",
  (e) => {
    if (touchStartY === null || !activeGame || ended || paused) return;
    if (e.clientY - touchStartY > 36) {
      triggerFastDrop();
      touchStartY = null;
    }
  },
  { passive: true }
);

canvas.addEventListener("pointerup", () => {
  touchStartY = null;
});

window.addEventListener("resize", resize);
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", resize);
}

resize();
requestAnimationFrame(loop);

