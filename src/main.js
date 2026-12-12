const safeStorage = {
  get(key) {
    try { return window.localStorage.getItem(key); } catch (_) { return null; }
  },
  set(key, val) {
    try { window.localStorage.setItem(key, val); } catch (_) {}
  }
};

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const loginPage = document.getElementById('login-page');
const loginForm = document.getElementById('login-form');
const runnerNameInput = document.getElementById('runner-name');

const hudName = document.getElementById('hud-name');
const hudScore = document.getElementById('hud-score');
const hudCombo = document.getElementById('hud-combo');
const hudFever = document.getElementById('hud-fever');
const hudSpeed = document.getElementById('hud-speed');
const hudPhase = document.getElementById('hud-phase');
const hudLeaves = document.getElementById('hud-leaves');
const hudCollector = document.getElementById('hud-collector');
const hudShield = document.getElementById('hud-shield');
const hudSugar = document.getElementById('hud-sugar');
const badgeFever = document.getElementById('badge-fever');
const badgeLeaves = document.getElementById('badge-leaves');
const badgeMagnet = document.getElementById('badge-magnet');
const badgeShield = document.getElementById('badge-shield');

const mobilePad = document.getElementById('mobile-pad');
const dropBtn = document.getElementById('drop-btn');
const jumpBtn = document.getElementById('jump-btn');

const accountToggle = document.getElementById('account-toggle');
const accountModal = document.getElementById('account-modal');
const accNameEl = document.getElementById('acc-name');
const accBestEl = document.getElementById('acc-best');
const accRunsEl = document.getElementById('acc-runs');
const accSugarEl = document.getElementById('acc-sugar');
const accountNameInput = document.getElementById('account-name-input');
const saveAccountBtn = document.getElementById('save-account-btn');
const closeAccountBtn = document.getElementById('close-account-btn');

const pauseToggle = document.getElementById('pause-toggle');
const pauseBanner = document.getElementById('pause-banner');
const soundToggle = document.getElementById('sound-toggle');
const boatPrompt = document.getElementById('boat-prompt');

const endScreen = document.getElementById('end-screen');
const endBestTag = document.getElementById('end-best-tag');
const endHeading = document.getElementById('end-heading');
const endMessage = document.getElementById('end-message');
const endScore = document.getElementById('end-score');
const endSugar = document.getElementById('end-sugar');
const endStreak = document.getElementById('end-streak');
const playAgainBtn = document.getElementById('play-again-btn');

let soundEnabled = true;
let paused = false;
let accountPausedGame = false;
let audioCtx = null;
let touchStartY = null;
let shakeTime = 0;
let shakeMagnitude = 0;

function triggerShake(mag = 5, dur = 0.18) {
  shakeMagnitude = Math.max(shakeMagnitude, mag);
  shakeTime = Math.max(shakeTime, dur);
}

function playTone(freq, type = 'sine', duration = 0.11, gainVal = 0.06, slideTo = null) {
  if (!soundEnabled || paused) return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtx) audioCtx = new AudioContextClass();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), audioCtx.currentTime + duration);
    }
    gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (_) {}
}

function togglePause() {
  if (!activeGame || ended) return;
  paused = !paused;
  pauseToggle.textContent = paused ? 'Resume' : 'Pause';
  pauseBanner.style.display = paused ? 'block' : 'none';
}

pauseToggle.addEventListener('click', togglePause);

soundToggle.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  soundToggle.textContent = soundEnabled ? 'Sound On' : 'Muted';
});

let w = window.innerWidth || 1024;
let h = window.innerHeight || 700;
let groundY = Math.round(h * 0.77);

const INITIAL_UMBRELLAS = 2;
const UMBRELLA_INTERVAL = 30.0;
const SACK_INTERVAL = 45.0;
const MAGNET_INTERVAL = 60.0;
const RAIN_INTERVAL = 55.0;
const RAIN_SHOWER_DURATION = 8.0;
const BUFF_DURATION = 5.0;
const FEVER_SUGAR_GOAL = 12;
const FEVER_DURATION = 4.0;
const MILESTONE_STEP = 250;

const ant = {
  x: 180,
  y: groundY - 26,
  vy: 0,
  w: 44,
  h: 26,
  grounded: true,
  jumpsLeft: 2,
  squash: 1,
  slopeAngle: 0,
  step: 0,
  score: 0,
  sugar: 0,
  feverProgress: 0,
  feverTime: 0,
  nextMilestone: MILESTONE_STEP,
  combo: 1,
  bestCombo: 1,
  umbrellas: INITIAL_UMBRELLAS,
  umbrellaActive: false,
  sackBoostTime: 0,
  sackShieldTime: 0,
  magnetTime: 0,
  rainExposure: 0
};

let lake = null;

function syncMobilePadVisibility() {
  if (!mobilePad) return;
  const showPad = activeGame && !ended && w <= 760;
  mobilePad.classList.toggle('active', showPad);
}

function resize() {
  const oldGround = groundY || Math.round((window.innerHeight || 700) * 0.77);
  const vp = window.visualViewport;
  const vw = vp ? vp.width : window.innerWidth;
  const vh = vp ? vp.height : window.innerHeight;

  w = canvas.width = Math.max(320, Math.round(vw || 1024));
  h = canvas.height = Math.max(320, Math.round(vh || 700));
  groundY = Math.round(h * 0.77);

  if (ant.grounded) {
    ant.y = groundY - ant.h;
    ant.vy = 0;
  } else {
    ant.y += groundY - oldGround;
    if (ant.y > groundY - ant.h) {
      ant.y = groundY - ant.h;
      ant.vy = 0;
      ant.grounded = true;
      ant.jumpsLeft = 2;
    }
  }
  waterPatches.forEach(wp => { wp.y = groundY + 2; });
  if (lake) lake.boatY = groundY + 6;
  syncMobilePadVisibility();
}

window.addEventListener('resize', resize);
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', resize);
}

function isTypingInInput() {
  const active = document.activeElement;
  return active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
}

let activeGame = false;
let ended = false;
let playerName = safeStorage.get('ant_trail_runner_name') || 'Runner';
let bestScore = Number(safeStorage.get('ant_run_best') || 0);
let totalRuns = Number(safeStorage.get('ant_trail_total_runs') || 0);
let totalSugar = Number(safeStorage.get('ant_trail_total_sugar') || 0);
let elapsed = 0;

let umbrellaTimer = 0;
let sackTimer = 0;
let magnetTimer = 0;
let rainCycleTimer = 0;
let rainActiveTimer = 0;

const LIGHT_CYCLE_DURATION = 12.0;
let cycleProgress = 0;
let raining = false;
let distanceTravelled = 0;
let hudSyncTimer = 0;

if (runnerNameInput && safeStorage.get('ant_trail_runner_name')) {
  runnerNameInput.value = playerName;
}

function isNightPhase() {
  return !raining && cycleProgress >= 0.68;
}

function refreshAccountModal() {
  if (accNameEl) accNameEl.textContent = playerName;
  if (accBestEl) accBestEl.textContent = String(bestScore);
  if (accRunsEl) accRunsEl.textContent = String(totalRuns);
  if (accSugarEl) accSugarEl.textContent = String(totalSugar);
  if (accountNameInput) accountNameInput.value = playerName;
}

function openAccountModal() {
  refreshAccountModal();
  if (activeGame && !ended && !paused) {
    paused = true;
    accountPausedGame = true;
    pauseToggle.textContent = 'Resume';
  }
  if (accountModal) {
    accountModal.classList.add('open');
    accountModal.setAttribute('aria-hidden', 'false');
  }
}

function closeAccountModal() {
  if (accountModal) {
    accountModal.classList.remove('open');
    accountModal.setAttribute('aria-hidden', 'true');
  }
  if (accountPausedGame && activeGame && !ended) {
    paused = false;
    accountPausedGame = false;
    pauseToggle.textContent = 'Pause';
    pauseBanner.style.display = 'none';
  }
}

if (accountToggle) accountToggle.addEventListener('click', openAccountModal);
if (closeAccountBtn) closeAccountBtn.addEventListener('click', closeAccountModal);

if (saveAccountBtn) {
  saveAccountBtn.addEventListener('click', () => {
    const updated = (accountNameInput?.value || '').trim();
    if (updated) {
      playerName = updated;
      safeStorage.set('ant_trail_runner_name', playerName);
      if (runnerNameInput) runnerNameInput.value = playerName;
      updateStatsUI();
      refreshAccountModal();
    }
    closeAccountModal();
  });
}

function getWeatherPhase() {
  if (raining) return 'Rain';
  if (cycleProgress < 0.35) return 'Day';
  if (cycleProgress < 0.68) return 'Evening';
  return 'Night';
}

function triggerJump() {
  if (!activeGame || ended || paused) return;
  if (lake && lake.riding) return;

  if (lake && !lake.riding && !lake.crossed && !lake.used && Math.abs(ant.x - lake.boatX) < 120) {
    boardLakeBoat();
    return;
  }

  if (ant.grounded) {
    ant.vy = -13.6;
    ant.grounded = false;
    ant.jumpsLeft = 1;
    ant.squash = 0.78;
    playTone(340, 'triangle', 0.13, 0.07, 560);
    emitSparkles(ant.x + ant.w * 0.5, ant.y + ant.h, 6, '#dcfce7');
    waterPatches.forEach(wp => {
      if (Math.abs(wp.x - ant.x) < 240) wp.jumped = true;
    });
  } else if (ant.jumpsLeft > 0) {
    ant.vy = -12.4;
    ant.jumpsLeft = 0;
    ant.squash = 0.82;
    playTone(480, 'triangle', 0.14, 0.07, 760);
    emitSparkles(ant.x + ant.w * 0.5, ant.y + ant.h, 8, '#fef08a');
  }
}

function triggerFastDrop() {
  if (!activeGame || ended || paused || ant.grounded) return;
  ant.vy = Math.max(ant.vy, 15.5);
  playTone(250, 'sawtooth', 0.07, 0.04, 160);
  emitSparkles(ant.x + ant.w * 0.5, ant.y + ant.h * 0.5, 5, '#bae6fd');
}

if (jumpBtn) {
  jumpBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    triggerJump();
  }, { passive: false });
}

if (dropBtn) {
  dropBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    triggerFastDrop();
  }, { passive: false });
}

window.addEventListener('keydown', (e) => {
  if (isTypingInInput()) return;

  if (['Space', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyS', 'KeyE', 'KeyP'].includes(e.code)) {
    e.preventDefault();
  }
  if (e.repeat) return;

  if (e.code === 'KeyP') {
    togglePause();
  } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    triggerJump();
  } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
    triggerFastDrop();
  } else if (e.code === 'KeyE' && activeGame && !ended && !paused) {
    boardLakeBoat();
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (!activeGame || ended || paused) return;
  e.preventDefault();
  touchStartY = e.clientY;
  triggerJump();
}, { passive: false });

canvas.addEventListener('pointermove', (e) => {
  if (touchStartY === null || !activeGame || ended || paused) return;
  if (e.clientY - touchStartY > 34) {
    triggerFastDrop();
    touchStartY = null;
  }
}, { passive: true });

canvas.addEventListener('pointerup', () => {
  touchStartY = null;
});

let sugars = [];
let groundUmbrellas = [];
let sugarSacks = [];
let collectorTools = [];
let mushrooms = [];
let waterPatches = [];
let sparkles = [];
let popups = [];
let mountains = [];
let rain = [];

function addPopup(x, y, text, color = '#fef08a') {
  if (popups.length > 10) popups.shift();
  popups.push({
    x,
    y,
    vy: -44,
    text,
    color,
    life: 1.0,
    maxLife: 1.0
  });
}

function initRain() {
  rain = Array.from({ length: 80 }, () => ({
    x: Math.random() * Math.max(900, w),
    y: Math.random() * Math.max(600, h),
    len: 14 + Math.random() * 10,
    spd: 10 + Math.random() * 4
  }));
}

function getMountainElevation(m, screenX) {
  const halfW = m.width * 0.5;
  const centerX = m.x + halfW;
  const dx = Math.abs(screenX - centerX);
  if (dx >= halfW) return 0;
  const u = 1 - dx / halfW;
  return m.peakHeight * Math.pow(Math.sin(u * Math.PI * 0.5), 1.25);
}

function getTerrainSurfaceY(screenX) {
  let surfaceY = groundY;
  for (const m of mountains) {
    const elev = getMountainElevation(m, screenX);
    if (elev > 0) {
      surfaceY = Math.min(surfaceY, groundY - elev);
    }
  }
  return surfaceY;
}

function getSlopeAngleAt(screenX) {
  const yLeft = getTerrainSurfaceY(screenX - 8);
  const yRight = getTerrainSurfaceY(screenX + 8);
  return Math.atan2(yRight - yLeft, 16);
}

function isNearWaterPatch(screenX) {
  return waterPatches.some(wp => Math.abs(screenX - wp.x) < wp.width * 0.85);
}

function isSpotClearForPowerup(xPos) {
  const nearWater = waterPatches.some(wp => Math.abs(xPos - wp.x) < 130);
  const nearLake = lake && Math.abs(xPos - lake.x) < 250;
  const nearUmbrella = groundUmbrellas.some(u => Math.abs(xPos - u.x) < 120);
  const nearSack = sugarSacks.some(s => Math.abs(xPos - s.x) < 120);
  const nearMagnet = collectorTools.some(c => Math.abs(xPos - c.x) < 120);
  return !nearWater && !nearLake && !nearUmbrella && !nearSack && !nearMagnet;
}

function addUmbrellaPickup(xPos = w + 200) {
  const surfY = getTerrainSurfaceY(xPos);
  groundUmbrellas.push({
    x: xPos,
    y: surfY - 12,
    bob: 0
  });
}

function resetRun() {
  ended = false;
  paused = false;
  accountPausedGame = false;
  pauseToggle.textContent = 'Pause';
  pauseBanner.style.display = 'none';
  endScreen.style.display = 'none';
  boatPrompt.style.display = 'none';

  elapsed = 0;
  umbrellaTimer = 0;
  sackTimer = 0;
  magnetTimer = 0;
  rainCycleTimer = 0;
  rainActiveTimer = 0;
  shakeTime = 0;
  shakeMagnitude = 0;

  cycleProgress = 0;
  raining = false;
  distanceTravelled = 0;
  hudSyncTimer = 0;

  ant.x = Math.min(200, Math.max(52, Math.round(w * 0.17)));
  ant.y = groundY - ant.h;
  ant.vy = 0;
  ant.grounded = true;
  ant.jumpsLeft = 2;
  ant.squash = 1;
  ant.slopeAngle = 0;
  ant.score = 0;
  ant.sugar = 0;
  ant.feverProgress = 0;
  ant.feverTime = 0;
  ant.nextMilestone = MILESTONE_STEP;
  ant.combo = 1;
  ant.bestCombo = 1;
  ant.umbrellas = INITIAL_UMBRELLAS;
  ant.umbrellaActive = false;
  ant.sackBoostTime = 0;
  ant.sackShieldTime = 0;
  ant.magnetTime = 0;
  ant.rainExposure = 0;

  sugars = [];
  groundUmbrellas = [];
  sugarSacks = [];
  collectorTools = [];
  mushrooms = [];
  waterPatches = [];
  sparkles = [];
  popups = [];
  mountains = [];
  lake = null;

  const firstSafeX = Math.max(ant.x + 260, Math.round(w * 0.78));
  addWaterPatch(firstSafeX);
  addSugarArc(ant.x + 92, 3, false);
  addUmbrellaPickup(Math.max(ant.x + 205, w * 0.56));
  addMountain(firstSafeX + 260);

  syncMobilePadVisibility();
  updateStatsUI();
}

function addSugarArc(startX, count = 3, highArc = false) {
  const isNarrow = w < 520;
  const stepX = isNarrow ? 30 : 40;
  const clusterCount = Math.min(count, isNarrow ? 3 : count);
  for (let i = 0; i < clusterCount; i++) {
    const sx = startX + i * stepX;
    const nearWater = isNearWaterPatch(sx);
    const surf = getTerrainSurfaceY(sx);
    const arcLift = nearWater
      ? 42
      : (highArc ? Math.sin((i / Math.max(1, clusterCount - 1)) * Math.PI) * 44 + 24 : 18);
    sugars.push({
      x: sx,
      y: surf - arcLift,
      size: isNarrow ? 15 : 14,
      phase: i * 0.55,
      sparkTimer: 0.14
    });
  }
}

function addMountain(xPos = w + 180) {
  const mWidth = 340;
  const peakHeight = 138;
  mountains.push({ x: xPos, width: mWidth, peakHeight });

  const steps = [-76, -38, 0, 38, 76];
  const centerX = xPos + mWidth * 0.5;
  steps.forEach((offset, idx) => {
    const sx = centerX + offset;
    sugars.push({
      x: sx,
      y: getTerrainSurfaceY(sx) - 18,
      size: 14,
      phase: idx * 0.6,
      sparkTimer: 0.14
    });
  });
}

function addMushroom(xPos = w + 200) {
  const surfY = getTerrainSurfaceY(xPos);
  mushrooms.push({
    x: xPos,
    y: surfY,
    bounceAnim: 0
  });
}

function addCollectorTool(xPos = w + 220) {
  const surfY = getTerrainSurfaceY(xPos);
  collectorTools.push({
    x: xPos,
    y: surfY - 24,
    bob: 0
  });
}

function addSugarSack(xPos = w + 200) {
  const surfY = getTerrainSurfaceY(xPos);
  sugarSacks.push({
    x: xPos,
    y: surfY - 12,
    pulse: 0
  });
}

function addWaterPatch(xPos = w + 260) {
  waterPatches.push({
    x: xPos,
    y: groundY + 2,
    width: 76,
    height: 12,
    wave: Math.random() * Math.PI * 2,
    jumped: false
  });
}

function addLake() {
  const lakeW = Math.min(340, Math.max(250, Math.round(w * 0.24)));
  const startX = w + 80;
  lake = {
    x: startX,
    width: lakeW,
    boatX: startX + 16,
    boatY: groundY + 6,
    riding: false,
    crossed: false,
    used: false
  };
}

function emitSparkles(x, y, count = 6, color = '#fef08a') {
  for (let i = 0; i < count; i++) {
    if (sparkles.length > 85) sparkles.shift();
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const spd = 30 + Math.random() * 60;
    sparkles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 22,
      life: 0.4 + Math.random() * 0.2,
      maxLife: 0.6,
      r: 2.2 + Math.random() * 1.8,
      color
    });
  }
}

function boardLakeBoat() {
  if (!lake || lake.riding || lake.crossed || lake.used) return;
  if (Math.abs(ant.x - lake.boatX) < 130) {
    lake.riding = true;
    lake.used = true;
    ant.grounded = false;
    ant.vy = 0;
    boatPrompt.style.display = 'none';
    playTone(390, 'sine', 0.14, 0.07, 520);
  }
}

function hasProtectiveShield() {
  return ant.sackShieldTime > 0;
}

function updateStatsUI() {
  hudName.textContent = playerName;
  hudScore.textContent = Math.floor(ant.score);
  hudCombo.textContent = `x${ant.combo}`;
  hudSugar.textContent = ant.sugar;
  hudPhase.textContent = getWeatherPhase();
  hudLeaves.textContent = ant.umbrellas;

  if (ant.feverTime > 0) {
    hudFever.textContent = `${ant.feverTime.toFixed(1)}s`;
    badgeFever.classList.add('active');
  } else {
    hudFever.textContent = `${ant.feverProgress}/${FEVER_SUGAR_GOAL}`;
    badgeFever.classList.remove('active');
  }

  if (ant.umbrellas > 0 || ant.umbrellaActive) {
    badgeLeaves.classList.add('active');
  } else {
    badgeLeaves.classList.remove('active');
  }

  const boosted = ant.sackBoostTime > 0;
  hudSpeed.textContent = boosted ? `Speed x2 (${ant.sackBoostTime.toFixed(1)}s)` : '1.0x';

  if (ant.magnetTime > 0) {
    hudCollector.textContent = `${ant.magnetTime.toFixed(1)}s`;
    badgeMagnet.classList.add('active');
  } else {
    hudCollector.textContent = 'Off';
    badgeMagnet.classList.remove('active');
  }

  if (ant.sackShieldTime > 0) {
    hudShield.textContent = `Shield (${ant.sackShieldTime.toFixed(1)}s)`;
    badgeShield.classList.add('active');
  } else if (raining && ant.umbrellaActive) {
    hudShield.textContent = 'Umbrella Open';
    badgeShield.classList.add('active');
  } else if (ant.umbrellas > 0) {
    hudShield.textContent = 'Umbrella Ready';
    badgeShield.classList.add('active');
  } else {
    hudShield.textContent = 'Off';
    badgeShield.classList.remove('active');
  }
}

function finishRun(heading, msg) {
  if (ended) return;
  ended = true;
  paused = false;
  accountPausedGame = false;
  pauseToggle.textContent = 'Pause';
  pauseBanner.style.display = 'none';
  boatPrompt.style.display = 'none';
  syncMobilePadVisibility();
  updateStatsUI();
  playTone(240, 'sawtooth', 0.24, 0.07, 120);

  const finalVal = Math.floor(ant.score);
  if (finalVal > bestScore) {
    bestScore = finalVal;
    safeStorage.set('ant_run_best', String(bestScore));
  }
  totalRuns += 1;
  totalSugar += ant.sugar;
  safeStorage.set('ant_trail_total_runs', String(totalRuns));
  safeStorage.set('ant_trail_total_sugar', String(totalSugar));

  endBestTag.textContent = `Best Score: ${bestScore}`;
  endHeading.textContent = heading;
  endMessage.textContent = msg;
  endScore.textContent = finalVal;
  endSugar.textContent = ant.sugar;
  endStreak.textContent = `x${ant.bestCombo}`;
  endScreen.style.display = 'flex';
}

function startGameFromForm(e) {
  if (e) e.preventDefault();
  const typed = (runnerNameInput?.value || '').trim();
  playerName = typed || 'Runner';
  safeStorage.set('ant_trail_runner_name', playerName);
  activeGame = true;
  if (loginPage) {
    loginPage.classList.add('slide-out');
  }
  resize();
  initRain();
  resetRun();
}

loginForm.addEventListener('submit', startGameFromForm);

playAgainBtn.addEventListener('click', () => {
  resize();
  resetRun();
});

function lerp(a, b, t) { return a + (b - a) * t; }
function mixRgb(a, b, t) {
  return `rgb(${Math.round(lerp(a[0], b[0], t))}, ${Math.round(lerp(a[1], b[1], t))}, ${Math.round(lerp(a[2], b[2], t))})`;
}

function skyColors() {
  const dayTop = [37, 128, 209], dayBot = [208, 239, 248];
  const eveTop = [148, 66, 98], eveBot = [249, 164, 96];
  const rainTop = [44, 62, 80], rainBot = [108, 132, 152];
  const nightTop = [12, 20, 36], nightBot = [26, 40, 64];

  if (raining) {
    return { top: mixRgb(eveTop, rainTop, 0.85), bot: mixRgb(eveBot, rainBot, 0.85) };
  }
  if (cycleProgress < 0.35) {
    const t = cycleProgress / 0.35;
    return { top: mixRgb(dayTop, eveTop, t * 0.25), bot: mixRgb(dayBot, eveBot, t * 0.25) };
  } else if (cycleProgress < 0.68) {
    const t = (cycleProgress - 0.35) / 0.33;
    return { top: mixRgb(dayTop, eveTop, t), bot: mixRgb(dayBot, eveBot, t) };
  } else {
    const t = (cycleProgress - 0.68) / 0.32;
    return { top: mixRgb(eveTop, nightTop, t), bot: mixRgb(eveBot, nightBot, t) };
  }
}

function update(dt) {
  if (!activeGame || ended || paused) return;

  elapsed += dt;
  umbrellaTimer += dt;
  sackTimer += dt;
  magnetTimer += dt;
  rainCycleTimer += dt;

  if (shakeTime > 0) {
    shakeTime = Math.max(0, shakeTime - dt);
    if (shakeTime === 0) shakeMagnitude = 0;
  }

  cycleProgress = (cycleProgress + dt / LIGHT_CYCLE_DURATION) % 1;

  if (ant.feverTime > 0) {
    ant.feverTime = Math.max(0, ant.feverTime - dt);
    if (Math.random() < dt * 16) {
      emitSparkles(ant.x + ant.w * 0.2, ant.y + ant.h * 0.5, 1, '#fde047');
    }
  }

  if (ant.score >= ant.nextMilestone) {
    const achieved = ant.nextMilestone;
    ant.nextMilestone += MILESTONE_STEP;
    ant.score += 35;
    playTone(620, 'triangle', 0.16, 0.07, 920);
    emitSparkles(ant.x + ant.w * 0.5, ant.y - 18, 10, '#fde047');
    addPopup(ant.x + 12, ant.y - 34, `MILESTONE ${achieved}! +35`, '#fde047');
  }

  if (!raining && rainCycleTimer >= RAIN_INTERVAL) {
    rainCycleTimer = 0;
    raining = true;
    rainActiveTimer = RAIN_SHOWER_DURATION;

    if (ant.umbrellas > 0) {
      ant.umbrellas -= 1;
      ant.umbrellaActive = true;
      ant.rainExposure = 0;
      addPopup(ant.x + 20, ant.y - 28, 'UMBRELLA OPEN IN RAIN!', '#bae6fd');
    } else if (hasProtectiveShield()) {
      ant.umbrellaActive = false;
      ant.rainExposure = 0;
      addPopup(ant.x + 20, ant.y - 28, 'SHIELD ACTIVE IN RAIN!', '#fde047');
    } else {
      ant.umbrellaActive = false;
      if (groundUmbrellas.length === 0) {
        addUmbrellaPickup(w + 120);
      }
      addPopup(ant.x + 20, ant.y - 28, 'RAIN! COLLECT AN UMBRELLA!', '#fca5a5');
    }
  }

  if (raining) {
    rainActiveTimer -= dt;
    if (ant.umbrellaActive || hasProtectiveShield()) {
      ant.rainExposure = 0;
    } else {
      ant.rainExposure += dt * 0.45;
      if (ant.rainExposure >= 1) {
        finishRun(
          'Caught in Rain Without an Umbrella!',
          `${playerName}, collect umbrellas every 30s to stay protected from rain!`
        );
        return;
      }
    }

    if (rainActiveTimer <= 0) {
      raining = false;
      rainActiveTimer = 0;
      ant.umbrellaActive = false;
    }
  } else {
    ant.rainExposure = Math.max(0, ant.rainExposure - dt * 0.6);
  }

  ant.squash += (1 - ant.squash) * Math.min(1, dt * 14);

  if (ant.sackBoostTime > 0) {
    ant.sackBoostTime = Math.max(0, ant.sackBoostTime - dt);
  }
  if (ant.sackShieldTime > 0) {
    ant.sackShieldTime = Math.max(0, ant.sackShieldTime - dt);
  }
  if (ant.magnetTime > 0) {
    ant.magnetTime = Math.max(0, ant.magnetTime - dt);
  }

  const mult = ant.sackBoostTime > 0 ? 1.85 : 1.0;
  const frameScale = dt * 60;

  if (lake && lake.riding) {
    ant.slopeAngle = 0;
    lake.boatX += 4.6 * mult * frameScale;
    lake.boatY = groundY + 6 + Math.sin(elapsed * 4.5) * 2.5;
    ant.x = lake.boatX + 38;
    ant.y = lake.boatY - ant.h + 2;
    ant.step += dt * 5;
    ant.score += dt * 25 * ant.combo;

    if (lake.boatX + 105 >= lake.x + lake.width - 6) {
      const landedX = Math.min(w * 0.42, Math.max(ant.x + 28, lake.boatX + 112));
      lake.riding = false;
      lake.crossed = true;
      lake.used = true;
      lake = null;
      boatPrompt.style.display = 'none';
      ant.x = landedX;
      ant.y = getTerrainSurfaceY(ant.x + ant.w * 0.5) - ant.h;
      ant.vy = 0;
      ant.grounded = true;
      ant.jumpsLeft = 2;
      addPopup(ant.x + 16, ant.y - 24, 'CROSSED LAKE! +50', '#86efac');
      ant.score += 50;
    }
  } else {
    const antFootX = ant.x + ant.w * 0.5;
    const rawSlope = ant.grounded ? getSlopeAngleAt(antFootX) : 0;
    ant.slopeAngle += (rawSlope - ant.slopeAngle) * Math.min(1, dt * 14);

    const inclineFactor = ant.grounded
      ? Math.max(0.85, Math.min(1.15, 1 - Math.sin(-ant.slopeAngle) * 0.25))
      : 1.0;

    const runSpeed = Math.max(3.2, 4.4 * mult * inclineFactor * frameScale);

    distanceTravelled += runSpeed;
    ant.score += (runSpeed * 0.18) * ant.combo;

    sugars.forEach(s => { s.x -= runSpeed; });
    groundUmbrellas.forEach(u => { u.x -= runSpeed; u.y = getTerrainSurfaceY(u.x) - 12; });
    sugarSacks.forEach(ss => { ss.x -= runSpeed; ss.y = getTerrainSurfaceY(ss.x) - 12; });
    collectorTools.forEach(ct => { ct.x -= runSpeed; ct.y = getTerrainSurfaceY(ct.x) - 24; });
    mushrooms.forEach(ms => { ms.x -= runSpeed; ms.y = getTerrainSurfaceY(ms.x); });
    waterPatches.forEach(wp => { wp.x -= runSpeed; wp.y = groundY + 2; });
    mountains.forEach(m => { m.x -= runSpeed; });
    sparkles.forEach(sp => { sp.x -= runSpeed * 0.4; });
    if (lake) {
      lake.x -= runSpeed;
      lake.boatX -= runSpeed;
    }

    const currentSurfY = getTerrainSurfaceY(ant.x + ant.w * 0.5);

    ant.vy += 0.58 * frameScale;
    ant.y += ant.vy * frameScale;

    const overLake = lake && !lake.crossed && !lake.used &&
      ant.x + ant.w * 0.6 > lake.x + 8 &&
      ant.x + ant.w * 0.4 < lake.x + lake.width - 8;

    if (!overLake) {
      if (ant.y + ant.h >= currentSurfY && ant.vy >= 0) {
        if (!ant.grounded && ant.vy > 6) ant.squash = 0.82;
        ant.y = currentSurfY - ant.h;
        ant.vy = 0;
        ant.grounded = true;
        ant.jumpsLeft = 2;
      } else if (ant.grounded && Math.abs((ant.y + ant.h) - currentSurfY) <= 12 && ant.vy < 0) {
        ant.y = currentSurfY - ant.h;
        ant.vy = 0;
      } else if (ant.y + ant.h < currentSurfY - 12) {
        ant.grounded = false;
      }
    } else if (ant.y + ant.h >= groundY - 2) {
      lake.riding = true;
      lake.used = true;
      ant.vy = 0;
      ant.grounded = false;
      boatPrompt.style.display = 'none';
    }

    if (ant.grounded) {
      ant.step += dt * 16 * mult * inclineFactor;
    } else {
      ant.step += dt * 6;
    }

    mountains = mountains.filter(m => m.x + m.width > -140);
    if (lake && lake.x + lake.width < -150) lake = null;

    if (!lake && distanceTravelled > 1600 && Math.floor(distanceTravelled / 2400) > Math.floor((distanceTravelled - runSpeed) / 2400)) {
      addLake();
    }

    const lastMountain = mountains[mountains.length - 1];
    const farFromLake = !lake || Math.abs((w + 180) - lake.x) > 380;
    if ((!lastMountain || lastMountain.x + lastMountain.width < w - 340) && farFromLake && Math.random() < dt * 0.55) {
      addMountain(w + 140);
    }

    sugars.forEach(s => {
      s.phase += dt * 4.5;
      s.sparkTimer -= dt;
      if (s.sparkTimer <= 0) {
        s.sparkTimer = 0.24 + Math.random() * 0.18;
        if (sparkles.length < 80) {
          sparkles.push({
            x: s.x + (Math.random() - 0.5) * 16,
            y: s.y + (Math.random() - 0.5) * 14,
            vx: (Math.random() - 0.5) * 18,
            vy: -16 - Math.random() * 20,
            life: 0.35,
            maxLife: 0.35,
            r: 2.2,
            color: '#fef9c3'
          });
        }
      }
    });

    groundUmbrellas.forEach(u => { u.bob += dt * 4; });
    collectorTools.forEach(ct => { ct.bob += dt * 4.5; });
    sugarSacks.forEach(ss => { ss.pulse += dt * 4.5; });
    mushrooms.forEach(ms => {
      if (ms.bounceAnim > 0) ms.bounceAnim = Math.max(0, ms.bounceAnim - dt * 4);
    });
    waterPatches.forEach(wp => {
      wp.wave += dt * 3.5;
      if (wp.x < ant.x - 40) wp.jumped = true;
    });
  }

  sparkles.forEach(sp => {
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.life -= dt;
  });
  sparkles = sparkles.filter(sp => sp.life > 0);

  popups.forEach(p => {
    p.y += p.vy * dt;
    p.life -= dt;
  });
  popups = popups.filter(p => p.life > 0);

  if (lake && !lake.riding && !lake.crossed && !lake.used && Math.abs(ant.x - lake.boatX) < 160) {
    boatPrompt.style.display = 'block';
  } else {
    boatPrompt.style.display = 'none';
  }

  const cx = ant.x + ant.w / 2;
  const cy = ant.y + ant.h / 2;

  sugars = sugars.filter(s => {
    const pullActive = ant.magnetTime > 0 || ant.feverTime > 0;
    if (pullActive) {
      const dx = cx - s.x;
      const dy = cy - s.y;
      const d = Math.hypot(dx, dy) || 1;
      const pullRadius = ant.magnetTime > 0 ? 9999 : 220;
      if (d < pullRadius) {
        const pullSpeed = (ant.magnetTime > 0 ? 680 : 440) * dt;
        s.x += (dx / d) * pullSpeed;
        s.y += (dy / d) * pullSpeed;
      }
    }

    const hit = Math.hypot(cx - s.x, cy - s.y) < 40;
    if (hit) {
      ant.sugar += 1;
      ant.combo = Math.min(10, ant.combo + 1);
      if (ant.combo > ant.bestCombo) ant.bestCombo = ant.combo;

      if (ant.feverTime <= 0) {
        ant.feverProgress += 1;
        if (ant.feverProgress >= FEVER_SUGAR_GOAL) {
          ant.feverProgress = 0;
          ant.feverTime = FEVER_DURATION;
          triggerShake(4, 0.14);
          playTone(680, 'triangle', 0.2, 0.08, 1080);
          emitSparkles(cx, cy, 14, '#fde047');
          addPopup(ant.x + 8, ant.y - 32, 'SUGAR FEVER! (4s)', '#fde047');
        }
      }

      const feverMult = ant.feverTime > 0 ? 2 : 1;
      const pts = 10 * ant.combo * feverMult;
      ant.score += pts;
      playTone(540 + ant.combo * 32, 'sine', 0.1, 0.06, 780 + ant.combo * 35);
      emitSparkles(s.x, s.y, 7, '#fef08a');
      addPopup(s.x, s.y - 12, `+${pts}`, '#fef08a');
    } else if (s.x < -50) {
      ant.combo = 1;
    }
    return !hit && s.x > -60;
  });

  if (sugars.length < 4 && (!lake || Math.abs(w + 110 - lake.x) > 220)) {
    addSugarArc(w + 100 + Math.random() * 110, 3, Math.random() > 0.6);
  }

  mushrooms = mushrooms.filter(ms => {
    const hit = Math.hypot(cx - ms.x, (ant.y + ant.h) - (ms.y - 10)) < 34 && ant.vy >= -2;
    if (hit) {
      ant.vy = -17.5;
      ant.grounded = false;
      ant.jumpsLeft = 1;
      ant.squash = 1.25;
      ms.bounceAnim = 1;
      triggerShake(5, 0.16);
      playTone(300, 'sine', 0.2, 0.08, 740);
      emitSparkles(ms.x, ms.y - 14, 9, '#f9a8d4');
      addPopup(ms.x, ms.y - 34, 'SUPER BOUNCE!', '#f9a8d4');
    }
    return ms.x > -80;
  });
  if (mushrooms.length < 1 && Math.random() < dt * 0.22 && (!lake || Math.abs(w + 200 - lake.x) > 240)) {
    addMushroom(w + 200 + Math.random() * 180);
  }

  if (umbrellaTimer >= UMBRELLA_INTERVAL && groundUmbrellas.length < 2) {
    umbrellaTimer = 0;
    const spawnX = w + 180;
    if (isSpotClearForPowerup(spawnX)) {
      addUmbrellaPickup(spawnX);
    }
  }

  groundUmbrellas = groundUmbrellas.filter(u => {
    const hit = Math.hypot(cx - u.x, cy - (u.y - 14)) < 40;
    if (hit) {
      if (raining && !ant.umbrellaActive) {
        ant.umbrellaActive = true;
        ant.rainExposure = 0;
        addPopup(u.x, u.y - 26, 'UMBRELLA OPEN! RAIN SHIELDED', '#bae6fd');
      } else {
        ant.umbrellas += 1;
        addPopup(u.x, u.y - 26, '+1 UMBRELLA!', '#bae6fd');
      }
      playTone(420, 'sine', 0.16, 0.07, 660);
      emitSparkles(u.x, u.y - 18, 8, '#bae6fd');
    }
    return !hit && u.x > -80;
  });

  sugarSacks = sugarSacks.filter(ss => {
    const hit = Math.hypot(cx - ss.x, cy - (ss.y - 12)) < 46;
    if (hit) {
      ant.sackBoostTime = BUFF_DURATION;
      ant.sackShieldTime = BUFF_DURATION;
      ant.sugar += 5;
      ant.score += 100;
      ant.rainExposure = 0;
      triggerShake(5, 0.16);
      playTone(520, 'triangle', 0.25, 0.08, 1040);
      emitSparkles(ss.x, ss.y - 14, 14, '#fde047');
      addPopup(ss.x, ss.y - 28, 'SUGAR SACK! Speed + Shield (5s)', '#fde047');
    }
    return !hit && ss.x > -100;
  });
  if (sackTimer >= SACK_INTERVAL && sugarSacks.length === 0) {
    const spawnX = w + 210;
    if (isSpotClearForPowerup(spawnX)) {
      addSugarSack(spawnX);
      sackTimer = 0;
    }
  }

  collectorTools = collectorTools.filter(ct => {
    const hit = Math.hypot(cx - ct.x, cy - ct.y) < 42;
    if (hit) {
      ant.magnetTime = BUFF_DURATION;
      playTone(440, 'triangle', 0.22, 0.08, 880);
      emitSparkles(ct.x, ct.y, 12, '#7dd3fc');
      addPopup(ct.x, ct.y - 18, 'MAGNET ACTIVE (5s)!', '#7dd3fc');
    }
    return !hit && ct.x > -80;
  });
  if (magnetTimer >= MAGNET_INTERVAL && collectorTools.length === 0) {
    const spawnX = w + 230;
    if (isSpotClearForPowerup(spawnX)) {
      addCollectorTool(spawnX);
      magnetTimer = 0;
    }
  }

  waterPatches = waterPatches.filter(wp => {
    const inPatchX = (ant.x + ant.w - 10) > (wp.x - wp.width * 0.44) && (ant.x + 10) < (wp.x + wp.width * 0.44);
    const onGround = (ant.y + ant.h) >= groundY - 2;
    if (elapsed > 1.0 && inPatchX && onGround) {
      if (hasProtectiveShield()) {
        ant.vy = -12.5;
        ant.grounded = false;
        ant.jumpsLeft = 1;
        triggerShake(5, 0.16);
        playTone(360, 'sine', 0.18, 0.08, 680);
        emitSparkles(wp.x, wp.y - 6, 10, '#fcd34d');
        addPopup(ant.x + 20, ant.y - 24, 'SHIELD PROTECTED!', '#fcd34d');
        return false;
      }
      finishRun(
        'Splashed in Blue Water!',
        `${playerName}, tap Jump or click to jump cleanly over blue water patches!`
      );
    }
    return wp.x > -100;
  });

  const clearWaterGap = waterPatches.every(p => Math.abs((w + 240) - p.x) > 360);
  const noMountainThere = mountains.every(m => (w + 240) < m.x - 40 || (w + 240) > m.x + m.width + 40);
  const noMushroomThere = mushrooms.every(ms => Math.abs((w + 240) - ms.x) > 160);
  if (waterPatches.length < 2 && clearWaterGap && noMountainThere && noMushroomThere && Math.random() < dt * 0.45 && (!lake || Math.abs(w + 240 - lake.x) > 260)) {
    addWaterPatch(w + 240 + Math.random() * 160);
  }

  if (raining) {
    rain.forEach(r => {
      r.x -= 2.2 * frameScale;
      r.y += r.spd * frameScale;
      if (r.y > h || r.x < 0) {
        r.x = Math.random() * (w + 140);
        r.y = -20;
      }
    });
  }

  hudSyncTimer += dt;
  if (hudSyncTimer >= 0.066) {
    hudSyncTimer = 0;
    updateStatsUI();
  }
}

function drawGroundStrip(startX, width) {
  if (width <= 0) return;
  const grassGrad = ctx.createLinearGradient(0, groundY, 0, groundY + 18);
  grassGrad.addColorStop(0, '#38b85c');
  grassGrad.addColorStop(1, '#1f7a3d');
  ctx.fillStyle = grassGrad;
  ctx.fillRect(startX, groundY, width, 18);

  const soilGrad = ctx.createLinearGradient(0, groundY + 18, 0, h);
  soilGrad.addColorStop(0, '#784421');
  soilGrad.addColorStop(1, '#3d1e0b');
  ctx.fillStyle = soilGrad;
  ctx.fillRect(startX, groundY + 18, width, h - groundY);
}

function drawUmbrellaIcon(x, y, bobOffset = 0) {
  ctx.save();
  ctx.translate(x, y + bobOffset);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(0, 6);
  ctx.stroke();

  ctx.fillStyle = '#ef4444';
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -14, 15, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawBrownSugarSack(x, y, pulsePhase = 0) {
  const scale = 1 + Math.sin(pulsePhase) * 0.05;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = '#8b4513';
  ctx.strokeStyle = '#4a2511';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-11, -14);
  ctx.quadraticCurveTo(-16, 2, -12, 10);
  ctx.quadraticCurveTo(0, 13, 12, 10);
  ctx.quadraticCurveTo(16, 2, 11, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#a0522d';
  ctx.fillRect(-7, -18, 14, 5);

  const sparklesLocal = [
    { dx: -4, dy: -20 },
    { dx: 3, dy: -21 },
    { dx: 0, dy: -17 }
  ];
  sparklesLocal.forEach(pt => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pt.dx, pt.dy, 2.6, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();
}

function drawAntWithLegsAndNightTorch() {
  const nightNow = isNightPhase();

  ctx.save();
  ctx.translate(ant.x + ant.w * 0.5, ant.y + ant.h * 0.55);
  ctx.rotate(ant.slopeAngle);
  ctx.scale(1 / ant.squash, ant.squash);

  if (ant.feverTime > 0) {
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.85)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (hasProtectiveShield()) {
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(2, 0, 27, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Head torch beam ONLY during Night
  if (nightNow) {
    const torchGrad = ctx.createLinearGradient(16, -3, 150, 18);
    torchGrad.addColorStop(0, 'rgba(254, 240, 138, 0.46)');
    torchGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = torchGrad;
    ctx.beginPath();
    ctx.moveTo(15, -4);
    ctx.lineTo(150, -28);
    ctx.lineTo(150, 28);
    ctx.lineTo(15, 1);
    ctx.closePath();
    ctx.fill();
  }

  const stride = Math.sin(ant.step) * 5.5;
  const counterStride = Math.sin(ant.step + Math.PI) * 5.5;
  const legOffsets = [
    { x: 5, swing: stride },
    { x: 0, swing: counterStride },
    { x: -5, swing: stride }
  ];

  ctx.strokeStyle = '#431407';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  legOffsets.forEach(leg => {
    const footY = ant.grounded ? 11 : 8;
    ctx.beginPath();
    ctx.moveTo(leg.x, 3);
    ctx.lineTo(leg.x + leg.swing * 0.6, 8);
    ctx.lineTo(leg.x + leg.swing, footY);
    ctx.stroke();
  });

  ctx.fillStyle = '#9a3412';
  ctx.beginPath();
  ctx.ellipse(-11, 0, 9, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.ellipse(0, 0, 6.5, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#9a3412';
  ctx.beginPath();
  ctx.ellipse(10, -1, 6.5, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(12, -2.5, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#431407';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(14, -5);
  ctx.quadraticCurveTo(18, -11, 21, -9);
  ctx.stroke();

  // Torch mounted on ant head (glows only at night)
  ctx.fillStyle = '#334155';
  ctx.fillRect(13, -5, 6, 4);
  ctx.fillStyle = nightNow ? '#fef08a' : '#64748b';
  ctx.beginPath();
  ctx.arc(19.5, -3, nightNow ? 3.4 : 2.2, 0, Math.PI * 2);
  ctx.fill();

  if (raining && ant.umbrellaActive) {
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(4, -22);
    ctx.lineTo(4, -6);
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(4, -22, 18, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawFeverBar() {
  if (!activeGame) return;
  const barW = Math.min(180, Math.max(110, w * 0.24));
  const barH = 7;
  const bx = 14;
  const by = w <= 760 ? 52 : 58;
  const ratio = ant.feverTime > 0
    ? ant.feverTime / FEVER_DURATION
    : Math.min(1, ant.feverProgress / FEVER_SUGAR_GOAL);

  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.beginPath();
  ctx.roundRect(bx, by, barW, barH, 999);
  ctx.fill();

  ctx.fillStyle = ant.feverTime > 0 ? '#f97316' : '#facc15';
  ctx.beginPath();
  ctx.roundRect(bx, by, Math.max(0, barW * ratio), barH, 999);
  ctx.fill();
  ctx.restore();
}

function draw() {
  ctx.save();
  if (shakeTime > 0) {
    const sx = (Math.random() - 0.5) * shakeMagnitude * 2;
    const sy = (Math.random() - 0.5) * shakeMagnitude * 2;
    ctx.translate(sx, sy);
  }

  const c = skyColors();
  const grad = ctx.createLinearGradient(0, 0, 0, groundY);
  grad.addColorStop(0, c.top);
  grad.addColorStop(1, c.bot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const isNight = isNightPhase();
  const sunX = w * 0.18 + cycleProgress * w * 0.64;
  const sunY = Math.max(76, h * 0.21 - Math.sin(cycleProgress * Math.PI) * 45);

  if (!isNight) {
    const sunHalo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 68);
    sunHalo.addColorStop(0, '#fffbeb');
    sunHalo.addColorStop(0.4, cycleProgress < 0.35 ? '#fcd34d' : '#fb923c');
    sunHalo.addColorStop(1, 'rgba(252, 211, 77, 0)');
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 68, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(w * 0.82, Math.max(82, h * 0.18), 26, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = raining ? '#0e291e' : isNight ? '#102d22' : '#246648';
  for (let i = -1; i < 6; i++) {
    const hx = i * 310 + 60;
    ctx.beginPath();
    ctx.arc(hx + 150, groundY + 14, 210, Math.PI, 0);
    ctx.fill();
  }

  ctx.fillStyle = raining ? '#133527' : isNight ? '#153b2c' : '#2f7d59';
  for (let i = -1; i < 7; i++) {
    const hx = i * 260;
    ctx.beginPath();
    ctx.arc(hx + 130, groundY + 10, 175, Math.PI, 0);
    ctx.fill();
  }

  if (!lake) {
    drawGroundStrip(0, w);
  } else {
    drawGroundStrip(0, Math.max(0, lake.x));
    const rx = lake.x + lake.width;
    if (rx < w) drawGroundStrip(rx, w - rx);

    const wGrad = ctx.createLinearGradient(0, groundY + 4, 0, h);
    wGrad.addColorStop(0, '#0077ff');
    wGrad.addColorStop(1, '#003f9e');
    ctx.fillStyle = wGrad;
    ctx.fillRect(lake.x, groundY + 4, lake.width, h - groundY);

    ctx.save();
    ctx.translate(lake.boatX, lake.boatY);
    ctx.fillStyle = '#7c3f1d';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(106, 0);
    ctx.lineTo(88, 22);
    ctx.lineTo(18, 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c85a28';
    ctx.fillRect(30, -4, 46, 5);
    ctx.restore();
  }

  mountains.forEach(m => {
    const steps = 40;
    const mGrad = ctx.createLinearGradient(0, groundY - m.peakHeight, 0, groundY);
    mGrad.addColorStop(0, raining ? '#184230' : '#1f6b49');
    mGrad.addColorStop(0.45, '#593b25');
    mGrad.addColorStop(1, '#331e10');

    ctx.fillStyle = mGrad;
    ctx.beginPath();
    ctx.moveTo(m.x, groundY);
    for (let i = 0; i <= steps; i++) {
      const sx = m.x + (m.width * i) / steps;
      ctx.lineTo(sx, getTerrainSurfaceY(sx));
    }
    ctx.lineTo(m.x + m.width, groundY);
    ctx.closePath();
    ctx.fill();
  });

  waterPatches.forEach(wp => {
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.ellipse(wp.x, wp.y + 4, wp.width * 0.46, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(224, 242, 254, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(wp.x + Math.sin(wp.wave) * 6, wp.y + 4, 5 + (wp.wave % 6), 0, Math.PI * 2);
    ctx.stroke();
  });

  groundUmbrellas.forEach(u => {
    drawUmbrellaIcon(u.x, u.y, Math.sin(u.bob) * 4);
  });

  sugarSacks.forEach(ss => {
    drawBrownSugarSack(ss.x, ss.y, ss.pulse);
  });

  collectorTools.forEach(ct => {
    ctx.save();
    ctx.translate(ct.x, ct.y + Math.sin(ct.bob) * 4);
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 10, Math.PI, 0);
    ctx.stroke();
    ctx.restore();
  });

  mushrooms.forEach(ms => {
    const scaleY = 1 + ms.bounceAnim * 0.25;
    ctx.save();
    ctx.translate(ms.x, ms.y);
    ctx.scale(1, scaleY);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-5, -14, 10, 14);
    ctx.fillStyle = '#ec4899';
    ctx.beginPath();
    ctx.arc(0, -14, 14, Math.PI, 0);
    ctx.fill();
    ctx.restore();
  });

  sugars.forEach(s => {
    const bob = Math.sin(s.phase) * 2.5;
    const sy = s.y + bob;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(s.x - s.size * 0.5, sy - s.size * 0.5, s.size, s.size, 3);
    ctx.fill();
    ctx.stroke();

    const glintAlpha = 0.45 + 0.55 * Math.abs(Math.sin(s.phase * 1.6));
    ctx.strokeStyle = `rgba(250, 204, 21, ${glintAlpha})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(s.x + 4, sy - 9);
    ctx.lineTo(s.x + 4, sy - 3);
    ctx.moveTo(s.x + 1, sy - 6);
    ctx.lineTo(s.x + 7, sy - 6);
    ctx.stroke();
  });

  drawAntWithLegsAndNightTorch();

  sparkles.forEach(sp => {
    ctx.globalAlpha = Math.max(0, sp.life / sp.maxLife);
    ctx.fillStyle = sp.color;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  popups.forEach(p => {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(p.text, p.x, p.y);
  });
  ctx.globalAlpha = 1;

  if (raining) {
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.lineWidth = 1.5;
    rain.forEach(r => {
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - 2.5, r.y + r.len);
      ctx.stroke();
    });
  }

  drawFeverBar();
  ctx.restore();
}

let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

resize();
initRain();
updateStatsUI();
refreshAccountModal();
requestAnimationFrame(loop);
