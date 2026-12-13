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
const hudSpeed = document.getElementById('hud-speed');
const hudPhase = document.getElementById('hud-phase');
const hudLeaves = document.getElementById('hud-leaves');
const hudCollector = document.getElementById('hud-collector');
const hudShield = document.getElementById('hud-shield');
const hudSugar = document.getElementById('hud-sugar');
const badgeLeaves = document.getElementById('badge-leaves');
const badgeMagnet = document.getElementById('badge-magnet');
const badgeShield = document.getElementById('badge-shield');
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
const nextLevelBtn = document.getElementById('next-level-btn');
const menuBtn = document.getElementById('menu-btn');
const menuToggle = document.getElementById('menu-toggle');
const dropBtn = document.getElementById('drop-btn');
const levelSelect = document.getElementById('level-select');
const levelGrid = document.getElementById('level-grid');
const levelFill = document.getElementById('level-fill');
const levelNameEl = document.getElementById('level-name');

let soundEnabled = true;
let paused = false;
let audioCtx = null;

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

const INITIAL_BANANA_LEAVES = 3;
const UMBRELLA_INTERVAL = 30.0;
const SACK_INTERVAL = 40.0;
const MAGNET_INTERVAL = 50.0;
const RAIN_INTERVAL = 55.0;
const RAIN_SHOWER_DURATION = 8.0;
const POWERUP_DURATION = 5.0;

const LEVELS = [
  { name: 'Sunny Meadow',   dur: 40, speed: 4.2, hazard: 0.40, rocks: 0,    rain: false, phase: 0.04, tag: 'Extra sugar', special: 'Sweet start: extra sugar everywhere!', sugarMax: 8 },
  { name: 'Pebble Path',    dur: 45, speed: 4.6, hazard: 0.50, rocks: 0.35, rain: false, phase: 0.12, tag: '+30 jumps', special: 'Rock garden: +30 for every obstacle you jump!', clearBonus: 30 },
  { name: 'Sugar Hills',    dur: 50, speed: 5.0, hazard: 0.55, rocks: 0.35, rain: false, phase: 0.22, tag: 'Big hills', special: 'Big hills with sugar steps to climb!', hills: 2.2 },
  { name: 'Sunset Trail',   dur: 55, speed: 5.3, hazard: 0.60, rocks: 0.40, rain: false, phase: 0.42, tag: '2x sugar', special: 'Golden hour: every sugar is worth double!', sugarValue: 2 },
  { name: 'Rainy Forest',   dur: 55, speed: 5.5, hazard: 0.65, rocks: 0.40, rain: true,  phase: 0.20, tag: 'Mushrooms', special: 'Bouncy mushrooms pop up everywhere!', mush: 3.5 },
  { name: 'Moonlit Garden', dur: 60, speed: 5.9, hazard: 0.70, rocks: 0.45, rain: false, phase: 0.74, tag: 'Magnet', special: 'Fireflies bring a sugar magnet every 20 seconds!', magnet: 20 },
  { name: 'Storm Valley',   dur: 60, speed: 6.3, hazard: 0.80, rocks: 0.50, rain: true,  phase: 0.72, tag: 'Free leaves', special: 'The storm drops a free Rain Leaf every 15 seconds!', leaf: 15 },
  { name: 'Ant King Run',   dur: 70, speed: 6.8, hazard: 0.90, rocks: 0.55, rain: false, phase: 0.45, tag: 'Shield sacks', special: 'Royal run: a shield and speed sack every 20 seconds!', sack: 20 }
];
const cfg = () => LEVELS[level - 1];
const levelGoal = () => cfg().dur * cfg().speed * 60;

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
  combo: 1,
  bestCombo: 1,
  umbrellas: INITIAL_BANANA_LEAVES,
  umbrellaShield: true,
  sackShieldTime: 0,
  sugarSackTime: 0,
  autoCollectorTime: 0,
  wetness: 0,
  rainUsedLeafThisShower: false
};

let lake = null;

function resize() {
  const oldGround = groundY || Math.round((window.innerHeight || 700) * 0.77);
  w = canvas.width = Math.max(320, window.innerWidth || 1024);
  h = canvas.height = Math.max(320, window.innerHeight || 700);
  groundY = Math.round(h * 0.77);
  ant.y += groundY - oldGround;
  if (ant.y > groundY - ant.h) ant.y = groundY - ant.h;
  if (lake) lake.boatY = groundY + 6;
}
window.addEventListener('resize', resize);

function isTypingInInput() {
  const active = document.activeElement;
  return active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
}

let activeGame = false;
let ended = false;
let isFirstPlayEver = true;
let playerName = 'Runner';
let bestScore = Number(safeStorage.get('ant_run_best') || 0);
let elapsed = 0;

let umbrellaTimer = 0;
let sackTimer = 0;
let magnetTimer = 0;
let rainCycleTimer = 0;
let rainActiveTimer = 0;

const LIGHT_CYCLE_DURATION = 48.0;
let cycleProgress = 0;
let raining = false;
let distanceTravelled = 0;
let level = 1;
const levelSpeed = () => cfg().speed + Math.min(0.6, (distanceTravelled / levelGoal()) * 0.6);
let hudSyncTimer = 0;

function getWeatherPhase() {
  if (raining) return 'Rain';
  if (cycleProgress < 0.35) return 'Day';
  if (cycleProgress < 0.68) return 'Evening';
  return 'Night';
}

function triggerJump() {
  if (!activeGame || ended || paused || startDelay > 0) return;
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
    emitSparkles(ant.x + ant.w * 0.5, ant.y + ant.h, 5, '#dcfce7');
    waterPatches.forEach(wp => {
      if (Math.abs(wp.x - ant.x) < 240) wp.jumped = true;
    });
  } else if (ant.jumpsLeft > 0) {
    ant.vy = -12.4;
    ant.jumpsLeft = 0;
    ant.squash = 0.82;
    playTone(480, 'triangle', 0.14, 0.07, 760);
    emitSparkles(ant.x + ant.w * 0.5, ant.y + ant.h, 7, '#fef08a');
  }
}

function triggerFastDrop() {
  if (!activeGame || ended || paused || ant.grounded) return;
  ant.vy = Math.max(ant.vy, 15.5);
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

let touchStartY = 0;
canvas.addEventListener('pointerdown', (e) => {
  touchStartY = e.clientY;
  if (activeGame && !ended && !paused) triggerJump();
});
canvas.addEventListener('pointerup', (e) => {
  if (e.clientY - touchStartY > 50) triggerFastDrop();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && activeGame && !ended && !paused) togglePause();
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
let bees = [];
let bgScroll = 0;
let startDelay = 0;
let shake = 0;
let sugarSpawned = 0;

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

function resetRun() {
  ended = false;
  paused = false;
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

  cycleProgress = cfg().phase;
  raining = false;
  distanceTravelled = 0;
  hudSyncTimer = 0;
  bees = [];
  bgScroll = 0;
  startDelay = 3.2;
  shake = 0;
  sugarSpawned = 0;

  ant.x = Math.min(210, Math.round(w * 0.18));
  ant.y = groundY - ant.h;
  ant.vy = 0;
  ant.grounded = true;
  ant.jumpsLeft = 2;
  ant.squash = 1;
  ant.slopeAngle = 0;
  ant.score = 0;
  ant.sugar = 0;
  ant.combo = 1;
  ant.bestCombo = 1;
  ant.umbrellas = INITIAL_BANANA_LEAVES;
  ant.umbrellaShield = true;
  ant.sackShieldTime = 0;
  ant.sugarSackTime = 0;
  ant.autoCollectorTime = 0;
  ant.wetness = 0;
  ant.rainUsedLeafThisShower = false;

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

  addWaterPatch(w * 1.15);
  addSugarArc(w * 0.28, 3, false);
  addMountain(w * 0.68);

  updateStatsUI();
}

function addSugarArc(startX, count = 4, highArc = false) {
  sugarSpawned += count;
  for (let i = 0; i < count; i++) {
    const sx = startX + i * 46;
    const nearWater = isNearWaterPatch(sx);
    const surf = getTerrainSurfaceY(sx);
    const arcLift = nearWater
      ? 56
      : (highArc ? Math.sin((i / Math.max(1, count - 1)) * Math.PI) * 72 + 44 : 22);
    sugars.push({
      x: sx,
      y: surf - arcLift,
      size: 14,
      phase: i * 0.6,
      sparkTimer: 0.2
    });
  }
}

function addMountain(xPos = w + 180) {
  const mWidth = 340;
  const peakHeight = 138;
  mountains.push({ x: xPos, width: mWidth, peakHeight });
  sugarSpawned += 5;

  const steps = [-105, -52, 0, 52, 105];
  const centerX = xPos + mWidth * 0.5;
  steps.forEach((offset, idx) => {
    const sx = centerX + offset;
    sugars.push({
      x: sx,
      y: getTerrainSurfaceY(sx) - 22,
      size: 14,
      phase: idx * 0.65,
      sparkTimer: 0.2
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

function addWaterPatch(xPos = w + 260, kind = 'water') {
  waterPatches.push({
    x: xPos,
    y: groundY + 2,
    kind,
    width: kind === 'rock' ? 46 : 76,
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
  waterPatches = waterPatches.filter(p => p.x < startX - 160 || p.x > startX + lakeW + 380);
  bees = bees.filter(b => b.x < startX - 160 || b.x > startX + lakeW + 380);
}

function emitSparkles(x, y, count = 6, color = '#fef08a') {
  for (let i = 0; i < count; i++) {
    if (sparkles.length > 70) sparkles.shift();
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

function hasSackShield() {
  return ant.sackShieldTime > 0;
}

function updateStatsUI() {
  hudName.textContent = playerName;
  hudScore.textContent = Math.floor(ant.score);
  hudCombo.textContent = `x${ant.combo}`;
  hudSugar.textContent = ant.sugar;
  hudPhase.textContent = getWeatherPhase();
  hudLeaves.textContent = ant.umbrellas;
  levelFill.style.width = Math.min(100, (distanceTravelled / levelGoal()) * 100) + '%';
  levelNameEl.textContent = `Level ${level}: ${cfg().name}`;

  if (ant.umbrellas > 0) {
    badgeLeaves.classList.add('active');
  } else {
    badgeLeaves.classList.remove('active');
  }

  const boosted = ant.sugarSackTime > 0;
  hudSpeed.textContent = boosted ? `x2 boost ${Math.ceil(ant.sugarSackTime)}s` : `${level}/${LEVELS.length}`;

  if (ant.autoCollectorTime > 0) {
    hudCollector.textContent = `${ant.autoCollectorTime.toFixed(1)}s`;
    badgeMagnet.classList.add('active');
  } else {
    hudCollector.textContent = 'Off';
    badgeMagnet.classList.remove('active');
  }

  if (ant.sackShieldTime > 0) {
    hudShield.textContent = `Shield +1 (${Math.ceil(ant.sackShieldTime)}s)`;
    badgeShield.classList.add('active');
  } else if (ant.umbrellaShield && ant.umbrellas > 0) {
    hudShield.textContent = 'Leaf Ready';
    badgeShield.classList.add('active');
  } else {
    hudShield.textContent = 'Off';
    badgeShield.classList.remove('active');
  }
}

function finishRun(heading, msg, won = false) {
  if (ended) return;
  ended = true;
  paused = false;
  pauseToggle.textContent = 'Pause';
  pauseBanner.style.display = 'none';
  isFirstPlayEver = false;
  boatPrompt.style.display = 'none';
  updateStatsUI();
  if (won) playTone(660, 'triangle', 0.4, 0.08, 1100);
  else {
    playTone(240, 'sawtooth', 0.24, 0.07, 120);
    shake = 0.35;
    try { if (navigator.vibrate) navigator.vibrate(120); } catch (_) {}
  }

  const finalVal = Math.floor(ant.score);
  if (finalVal > bestScore) {
    bestScore = finalVal;
    safeStorage.set('ant_run_best', String(bestScore));
  }

  endBestTag.textContent = `Best Score: ${bestScore}`;
  endHeading.textContent = heading;
  endMessage.textContent = msg;
  endScore.textContent = finalVal;
  endSugar.textContent = ant.sugar;
  endStreak.textContent = `x${ant.bestCombo}`;
  nextLevelBtn.style.display = won && level < LEVELS.length ? 'block' : 'none';
  playAgainBtn.textContent = won ? 'Replay Level' : 'Try Again →';
  endScreen.style.display = 'flex';
}

function getStars() {
  try { return JSON.parse(safeStorage.get('ant_run_stars') || '[]'); } catch (_) { return []; }
}

function winLevel() {
  if (ended) return;
  const unlocked = Number(safeStorage.get('ant_run_unlocked') || 1);
  if (level >= unlocked && level < LEVELS.length) safeStorage.set('ant_run_unlocked', String(level + 1));
  const last = level === LEVELS.length;

  // Stars: 1 for finishing, 2 and 3 for collecting more of the sugar that came along
  const reachable = Math.max(1, sugarSpawned - sugars.length);
  const ratio = ant.sugar / reachable;
  const stars = ratio >= 0.7 ? 3 : ratio >= 0.45 ? 2 : 1;
  const saved = getStars();
  saved[level - 1] = Math.max(saved[level - 1] || 0, stars);
  safeStorage.set('ant_run_stars', JSON.stringify(saved));
  const starText = '★'.repeat(stars) + '☆'.repeat(3 - stars);

  finishRun(
    last ? 'You Beat the Game!' : `Level ${level} Complete!  ${starText}`,
    (last ? `Amazing, ${playerName}! You finished every level! ` : `Level ${level + 1} is unlocked. `) +
      (stars < 3 ? 'Collect more sugar for 3 stars.' : 'Perfect run!'),
    true
  );
}

function buildLevelMenu() {
  const unlocked = Number(safeStorage.get('ant_run_unlocked') || 1);
  levelGrid.innerHTML = '';
  LEVELS.forEach((lv, i) => {
    const n = i + 1;
    const open = n <= unlocked;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lv-card' + (open ? '' : ' locked');
    b.disabled = !open;
    const st = getStars()[i] || 0;
    b.innerHTML = `<span class="lv-num">${n}</span><b>${lv.name}</b>${open ? `<small class="tag">${lv.tag}</small>` : ''}<small>${open ? lv.dur + ' sec' : 'Locked'}</small>` +
      (open ? `<em class="stars">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</em>` : '');
    b.addEventListener('click', () => startLevel(n));
    levelGrid.appendChild(b);
  });
}

function startLevel(n) {
  level = n;
  levelSelect.classList.add('hidden');
  activeGame = true;
  resize();
  initRain();
  resetRun();
}

function goMenu() {
  activeGame = false;
  paused = false;
  pauseToggle.textContent = 'Pause';
  pauseBanner.style.display = 'none';
  endScreen.style.display = 'none';
  boatPrompt.style.display = 'none';
  buildLevelMenu();
  levelSelect.classList.remove('hidden');
}

loginForm.addEventListener('submit', (e) => {
  e.preventDefault();
  playerName = runnerNameInput.value.trim() || 'Ant Friend';
  if (document.activeElement) document.activeElement.blur();
  loginPage.classList.add('slide-out');
  buildLevelMenu();
  levelSelect.classList.remove('hidden');
});

playAgainBtn.addEventListener('click', () => { resize(); resetRun(); });
nextLevelBtn.addEventListener('click', () => { level = Math.min(LEVELS.length, level + 1); resize(); resetRun(); });
menuBtn.addEventListener('click', goMenu);
menuToggle.addEventListener('click', goMenu);
dropBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); triggerFastDrop(); });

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

  if (startDelay > 0) {
    startDelay -= dt;
    ant.step += dt * 9;
    bgScroll += dt * 36;
    return;
  }

  elapsed += dt;
  umbrellaTimer += dt;
  sackTimer += dt;
  magnetTimer += dt;
  rainCycleTimer += dt;

  cycleProgress = Math.min(0.99, cfg().phase + (distanceTravelled / levelGoal()) * 0.12);

  if (!raining && cfg().rain && rainCycleTimer >= 18) {
    rainCycleTimer = 0;
    raining = true;
    rainActiveTimer = RAIN_SHOWER_DURATION;
    ant.rainUsedLeafThisShower = false;

    if (ant.umbrellas > 0) {
      ant.umbrellas -= 1;
      ant.umbrellaShield = true;
      ant.rainUsedLeafThisShower = true;
      ant.wetness = 0;
      addPopup(ant.x + 20, ant.y - 28, 'RAIN LEAF USED!', '#86efac');
    } else {
      finishRun(
        'Wet in Rain — No Rain Leaf!',
        `${playerName}, the rain came and you had no rain leaf left!`
      );
      return;
    }
  }

  if (raining) {
    rainActiveTimer -= dt;
    if (ant.umbrellas <= 0 && !ant.rainUsedLeafThisShower && !hasSackShield()) {
      ant.wetness += dt * 0.45;
      if (ant.wetness >= 1) {
        finishRun(
          'Wet in Rain — No Rain Leaf!',
          `${playerName}, your ant got wet in the rain with no rain leaf umbrella!`
        );
        return;
      }
    } else {
      ant.wetness = 0;
    }

    if (rainActiveTimer <= 0) {
      raining = false;
      rainActiveTimer = 0;
    }
  } else {
    ant.wetness = Math.max(0, ant.wetness - dt * 0.6);
  }

  ant.squash += (1 - ant.squash) * Math.min(1, dt * 14);

  if (ant.sugarSackTime > 0) {
    ant.sugarSackTime = Math.max(0, ant.sugarSackTime - dt);
  }
  if (ant.sackShieldTime > 0) {
    ant.sackShieldTime = Math.max(0, ant.sackShieldTime - dt);
  }
  if (ant.autoCollectorTime > 0) {
    ant.autoCollectorTime = Math.max(0, ant.autoCollectorTime - dt);
  }

  const mult = ant.sugarSackTime > 0 ? 2.0 : 1.0;
  const frameScale = dt * 60;

  if (lake && lake.riding) {
    ant.slopeAngle = 0;
    lake.boatX += 4.6 * mult * frameScale;
    bgScroll += 3.6 * mult * frameScale;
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
      waterPatches = waterPatches.filter(p => p.x < landedX - 120 || p.x > landedX + 320);
      bees = bees.filter(b => b.x < landedX - 120 || b.x > landedX + 320);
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

    const runSpeed = Math.max(3.2, levelSpeed() * mult * inclineFactor * frameScale);

    distanceTravelled += runSpeed;
    bgScroll += runSpeed;
    if (distanceTravelled >= levelGoal()) { winLevel(); return; }
    ant.score += (runSpeed * 0.18) * ant.combo;

    sugars.forEach(s => { s.x -= runSpeed; });
    groundUmbrellas.forEach(u => { u.x -= runSpeed; });
    sugarSacks.forEach(ss => { ss.x -= runSpeed; });
    collectorTools.forEach(ct => { ct.x -= runSpeed; });
    mushrooms.forEach(ms => { ms.x -= runSpeed; });
    waterPatches.forEach(wp => { wp.x -= runSpeed; });
    bees.forEach(b => { b.x -= runSpeed + 1.0 * frameScale; b.t += dt * 6; b.y = groundY - 64 + Math.sin(b.t) * 14; });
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
        if (!ant.grounded && ant.vy > 6) {
          ant.squash = 0.82;
          emitSparkles(ant.x + ant.w * 0.5, ant.y + ant.h, 6, '#e7d3b0');
        }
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
      ant.step += dt * 15 * mult * inclineFactor;
    }

    mountains = mountains.filter(m => m.x + m.width > -140);
    if (lake && lake.x + lake.width < -150) lake = null;

    if (!lake && distanceTravelled > 1600 && Math.floor(distanceTravelled / 2400) > Math.floor((distanceTravelled - runSpeed) / 2400)) {
      addLake();
    }

    const lastMountain = mountains[mountains.length - 1];
    const farFromLake = !lake || Math.abs((w + 180) - lake.x) > 380;
    if ((!lastMountain || lastMountain.x + lastMountain.width < w - 340) && farFromLake && Math.random() < dt * 0.55 * (cfg().hills || 1)) {
      addMountain(w + 140);
    }

    sugars.forEach(s => {
      s.phase += dt * 4.2;
      s.sparkTimer -= dt;
      if (s.sparkTimer <= 0) {
        s.sparkTimer = 0.35 + Math.random() * 0.25;
        if (sparkles.length < 65) {
          sparkles.push({
            x: s.x + (Math.random() - 0.5) * 20,
            y: s.y + (Math.random() - 0.5) * 16,
            vx: (Math.random() - 0.5) * 16,
            vy: -14 - Math.random() * 18,
            life: 0.35,
            maxLife: 0.35,
            r: 2,
            color: '#fef08a'
          });
        }
      }
    });

    collectorTools.forEach(ct => { ct.bob += dt * 4.5; });
    sugarSacks.forEach(ss => { ss.pulse += dt * 4.5; });
    mushrooms.forEach(ms => {
      if (ms.bounceAnim > 0) ms.bounceAnim = Math.max(0, ms.bounceAnim - dt * 4);
    });
    waterPatches.forEach(wp => {
      wp.wave += dt * 3.5;
      if (wp.x < ant.x - 40) wp.jumped = true;
      if (!wp.cleared && wp.x < ant.x - wp.width * 0.6) {
        wp.cleared = true;
        const cb = cfg().clearBonus || 15;
        ant.score += cb;
        addPopup(ant.x + 24, ant.y - 30, `Nice jump! +${cb}`, '#bbf7d0');
      }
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
    if (ant.autoCollectorTime > 0) {
      const dx = cx - s.x;
      const dy = cy - s.y;
      const d = Math.hypot(dx, dy) || 1;
      const pullSpeed = 620 * dt;
      s.x += (dx / d) * pullSpeed;
      s.y += (dy / d) * pullSpeed;
    }

    const hit = Math.hypot(cx - s.x, cy - s.y) < 38;
    if (hit) {
      ant.sugar += 1;
      ant.combo = Math.min(10, ant.combo + 1);
      if (ant.combo > ant.bestCombo) ant.bestCombo = ant.combo;
      const pts = 10 * ant.combo * (cfg().sugarValue || 1);
      ant.score += pts;
      playTone(540 + ant.combo * 32, 'sine', 0.1, 0.06, 780 + ant.combo * 35);
      emitSparkles(s.x, s.y, 6, '#fef08a');
      addPopup(s.x, s.y - 12, `+${pts}`, '#fef08a');
    } else if (s.x < -50) {
      ant.combo = 1;
    }
    return !hit && s.x > -60;
  });
  if (sugars.length < (cfg().sugarMax || 5) && (!lake || Math.abs(w + 130 - lake.x) > 220)) {
    addSugarArc(w + 120 + Math.random() * 140, 3 + Math.floor(Math.random() * 2), Math.random() > 0.55);
  }

  mushrooms = mushrooms.filter(ms => {
    const hit = Math.hypot(cx - ms.x, (ant.y + ant.h) - (ms.y - 10)) < 34 && ant.vy >= -2;
    if (hit) {
      ant.vy = -17.5;
      ant.grounded = false;
      ant.jumpsLeft = 1;
      ant.squash = 1.25;
      ms.bounceAnim = 1;
      playTone(300, 'sine', 0.2, 0.08, 740);
      emitSparkles(ms.x, ms.y - 14, 9, '#f9a8d4');
      addPopup(ms.x, ms.y - 34, 'SUPER BOUNCE!', '#f9a8d4');
    }
    return ms.x > -80;
  });
  if (mushrooms.length < (cfg().mush ? 2 : 1) && Math.random() < dt * 0.22 * (cfg().mush || 1) && (!lake || Math.abs(w + 200 - lake.x) > 240) &&
      waterPatches.every(p => Math.abs(w + 290 - p.x) > 440) && bees.every(b => Math.abs(w + 290 - b.x) > 300)) {
    addMushroom(w + 200 + Math.random() * 180);
  }

  if (umbrellaTimer >= (cfg().leaf || UMBRELLA_INTERVAL)) {
    umbrellaTimer = 0;
    ant.umbrellas += 1;
    ant.umbrellaShield = true;
    playTone(440, 'sine', 0.16, 0.07, 680);
    emitSparkles(ant.x + ant.w * 0.5, ant.y - 12, 8, '#86efac');
    addPopup(ant.x + 20, ant.y - 28, '+1 RAIN LEAF!', '#86efac');
  }

  groundUmbrellas = groundUmbrellas.filter(u => {
    const hit = Math.hypot(cx - u.x, cy - (u.y - 14)) < 40;
    if (hit) {
      ant.umbrellas += 1;
      ant.umbrellaShield = true;
      ant.wetness = 0;
      playTone(420, 'sine', 0.16, 0.07, 660);
      emitSparkles(u.x, u.y - 18, 8, '#86efac');
      addPopup(u.x, u.y - 26, '+1 RAIN LEAF!', '#86efac');
    }
    return !hit && u.x > -80;
  });

  sugarSacks = sugarSacks.filter(ss => {
    const hit = Math.hypot(cx - ss.x, cy - (ss.y - 12)) < 46;
    if (hit) {
      ant.sugarSackTime = POWERUP_DURATION;
      ant.sackShieldTime = POWERUP_DURATION;
      ant.umbrellaShield = true;
      ant.sugar += 5;
      ant.score += 100;
      ant.wetness = 0;
      playTone(520, 'triangle', 0.25, 0.08, 1040);
      emitSparkles(ss.x, ss.y - 14, 12, '#fde047');
      addPopup(ss.x, ss.y - 26, 'Shield +1 · Speed x2!', '#fde047');
    }
    return !hit && ss.x > -100;
  });
  if (sackTimer >= (cfg().sack || SACK_INTERVAL) && sugarSacks.length === 0) {
    const spawnX = w + 210;
    if (isSpotClearForPowerup(spawnX)) {
      addSugarSack(spawnX);
      sackTimer = 0;
    }
  }

  collectorTools = collectorTools.filter(ct => {
    const hit = Math.hypot(cx - ct.x, cy - ct.y) < 42;
    if (hit) {
      ant.autoCollectorTime = POWERUP_DURATION;
      playTone(440, 'triangle', 0.22, 0.08, 880);
      emitSparkles(ct.x, ct.y, 10, '#7dd3fc');
      addPopup(ct.x, ct.y - 18, 'MAGNET 5 SEC!', '#7dd3fc');
    }
    return !hit && ct.x > -80;
  });
  if (magnetTimer >= (cfg().magnet || MAGNET_INTERVAL) && collectorTools.length === 0) {
    const spawnX = w + 230;
    if (isSpotClearForPowerup(spawnX)) {
      addCollectorTool(spawnX);
      magnetTimer = 0;
    }
  }

  waterPatches = waterPatches.filter(wp => {
    const inPatchX = (ant.x + ant.w - 10) > (wp.x - wp.width * 0.44) && (ant.x + 10) < (wp.x + wp.width * 0.44);
    const onGround = (ant.y + ant.h) >= groundY - (wp.kind === 'rock' ? 22 : 2);
    if (inPatchX && onGround && !(lake && lake.riding)) {
      if (hasSackShield()) {
        ant.sackShieldTime = 0;
        ant.vy = -12.5;
        ant.grounded = false;
        ant.jumpsLeft = 1;
        playTone(360, 'sine', 0.18, 0.08, 680);
        emitSparkles(wp.x, wp.y - 6, 10, '#fcd34d');
        addPopup(ant.x + 20, ant.y - 24, 'SHIELD SAVED!', '#fcd34d');
        return false;
      }
      finishRun(
        wp.kind === 'rock' ? 'Bumped into a Rock!' : 'Splashed in Blue Water!',
        `${playerName}, tap Space, ↑, or click to Jump (or Double-Jump) cleanly over water patches and rocks!`
      );
    }
    return wp.x > -100;
  });

  bees = bees.filter(b => {
    const hit = Math.hypot(cx - b.x, cy - b.y) < 26 && !(lake && lake.riding);
    if (hit) {
      if (hasSackShield()) {
        ant.sackShieldTime = 0;
        playTone(360, 'sine', 0.18, 0.08, 680);
        emitSparkles(b.x, b.y, 10, '#fcd34d');
        addPopup(ant.x + 20, ant.y - 24, 'SHIELD SAVED!', '#fcd34d');
        return false;
      }
      finishRun('Stung by a Bee!', `${playerName}, bees fly high. Stay low when one buzzes by, or use Fast Drop!`);
    }
    return b.x > -80;
  });
  const beeX = w + 260;
  const beeClear = waterPatches.every(p => Math.abs(beeX - p.x) > 420) &&
    mountains.every(mt => beeX < mt.x - 60 || beeX > mt.x + mt.width + 60);
  if (level >= 3 && elapsed > 4 && bees.length < 1 && beeClear && (!lake || Math.abs(beeX - lake.x) > 280) &&
      Math.random() < dt * (0.16 + level * 0.03)) {
    bees.push({ x: beeX, y: groundY - 64, t: Math.random() * 6 });
  }

  const clearWaterGap = waterPatches.every(p => Math.abs((w + 240) - p.x) > Math.max(360, levelSpeed() * 60 * 1.3)) &&
    bees.every(b => Math.abs((w + 240) - b.x) > 420);
  const noMountainThere = mountains.every(m => (w + 240) < m.x - 40 || (w + 240) > m.x + m.width + 40);
  const noMushroomThere = mushrooms.every(ms => Math.abs((w + 240) - ms.x) > 360);
  if (elapsed > 2.5 && waterPatches.length < (level > 4 ? 3 : 2) && clearWaterGap && noMountainThere && noMushroomThere && Math.random() < dt * cfg().hazard && (!lake || Math.abs(w + 240 - lake.x) > 260)) {
    addWaterPatch(w + 240 + Math.random() * 160, Math.random() < cfg().rocks ? 'rock' : 'water');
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

function drawBananaLeafShape(ctxRef, length = 54, width = 18) {
  const leafGrad = ctxRef.createLinearGradient(-length * 0.5, -width, length * 0.5, width * 0.4);
  leafGrad.addColorStop(0, '#15803d');
  leafGrad.addColorStop(0.55, '#4ade80');
  leafGrad.addColorStop(1, '#bbf7d0');

  ctxRef.fillStyle = leafGrad;
  ctxRef.strokeStyle = '#14532d';
  ctxRef.lineWidth = 2;

  ctxRef.beginPath();
  ctxRef.moveTo(-length * 0.48, 2);
  ctxRef.bezierCurveTo(-length * 0.25, -width * 1.15, length * 0.25, -width * 1.05, length * 0.52, -3);
  ctxRef.bezierCurveTo(length * 0.28, width * 0.82, -length * 0.22, width * 0.72, -length * 0.48, 2);
  ctxRef.closePath();
  ctxRef.fill();
  ctxRef.stroke();

  ctxRef.strokeStyle = '#dcfce7';
  ctxRef.lineWidth = 2;
  ctxRef.beginPath();
  ctxRef.moveTo(-length * 0.48, 2);
  ctxRef.quadraticCurveTo(0, -width * 0.15, length * 0.48, -3);
  ctxRef.stroke();

  ctxRef.strokeStyle = 'rgba(20, 83, 45, 0.42)';
  ctxRef.lineWidth = 1.2;
  for (let i = -2; i <= 2; i++) {
    const vx = i * (length * 0.14);
    ctxRef.beginPath();
    ctxRef.moveTo(vx, -1);
    ctxRef.lineTo(vx + 6, -width * 0.52);
    ctxRef.moveTo(vx, 1);
    ctxRef.lineTo(vx + 5, width * 0.42);
    ctxRef.stroke();
  }
}

function drawStaticScene() {
  const c = skyColors();
  const grad = ctx.createLinearGradient(0, 0, 0, groundY);
  grad.addColorStop(0, c.top);
  grad.addColorStop(1, c.bot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const isNight = !raining && cycleProgress >= 0.68;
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

  if (isNight) {
    for (let i = 0; i < 36; i++) {
      const sx = (i * 97.3) % w;
      const sy = 20 + ((i * 53.7) % (groundY * 0.55));
      drawStarGlint(sx, sy, 1.2 + (i % 3) * 0.5, 0.35 + 0.65 * Math.abs(Math.sin(elapsed * 1.6 + i)));
    }
  } else {
    ctx.fillStyle = raining ? 'rgba(200, 210, 220, 0.55)' : 'rgba(255, 255, 255, 0.85)';
    const span = w + 260;
    for (let i = 0; i < 5; i++) {
      const cx = ((((i * 263 + 40 - bgScroll * (0.05 + i * 0.012)) % span) + span) % span) - 130;
      const cy = 50 + ((i * 41) % 110);
      const sc = 0.8 + (i % 3) * 0.3;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 44 * sc, 14 * sc, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 22 * sc, cy + 3, 26 * sc, 11 * sc, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 24 * sc, cy + 4, 28 * sc, 11 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = raining ? '#0e291e' : isNight ? '#102d22' : '#246648';
  for (let i = -1; i < 6; i++) {
    const hx = i * 310 + 60 - ((bgScroll * 0.12) % 310);
    ctx.beginPath();
    ctx.arc(hx + 150, groundY + 14, 210, Math.PI, 0);
    ctx.fill();
  }

  ctx.fillStyle = raining ? '#133527' : isNight ? '#153b2c' : '#2f7d59';
  for (let i = -1; i < 7; i++) {
    const hx = i * 260 - ((bgScroll * 0.25) % 260);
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

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.5;
    for (let band = 1; band <= 3; band++) {
      const scale = band * 0.24;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const sx = m.x + (m.width * i) / steps;
        const elev = getMountainElevation(m, sx) * scale;
        const sy = groundY - elev;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }

    ctx.strokeStyle = raining ? '#19543b' : '#22c55e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const sx = m.x + (m.width * i) / steps;
      const sy = getTerrainSurfaceY(sx);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  });
}

function drawGroundStrip(x0, segW) {
  const soil = ctx.createLinearGradient(0, groundY, 0, h);
  soil.addColorStop(0, '#54331d');
  soil.addColorStop(1, '#261409');
  ctx.fillStyle = soil;
  ctx.fillRect(x0, groundY, segW, h - groundY);

  ctx.fillStyle = raining ? '#113a29' : '#145336';
  ctx.fillRect(x0, groundY, segW, 18);
  ctx.fillStyle = '#248257';
  ctx.fillRect(x0, groundY, segW, 4);

  const step = 38;
  const off = bgScroll % step;
  for (let x = x0 - off; x < x0 + segW; x += step) {
    const idx = Math.floor((x + bgScroll) / step + 0.5);
    ctx.strokeStyle = raining ? '#1c6b45' : '#34c27a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, groundY + 2); ctx.lineTo(x - 3, groundY - 7);
    ctx.moveTo(x + 4, groundY + 2); ctx.lineTo(x + 5, groundY - 9);
    ctx.moveTo(x + 8, groundY + 2); ctx.lineTo(x + 12, groundY - 6);
    ctx.stroke();
    if (idx % 7 === 0) {
      ctx.fillStyle = idx % 14 === 0 ? '#f472b6' : '#fde047';
      ctx.beginPath();
      ctx.arc(x + 4, groundY - 11, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawStarGlint(x, y, radius, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -radius * 1.8);
  ctx.quadraticCurveTo(0, 0, radius * 1.8, 0);
  ctx.quadraticCurveTo(0, 0, 0, radius * 1.8);
  ctx.quadraticCurveTo(0, 0, -radius * 1.8, 0);
  ctx.quadraticCurveTo(0, 0, 0, -radius * 1.8);
  ctx.fill();
  ctx.restore();
}

function drawFirstPlayJumpArrow(wp) {
  if (!isFirstPlayEver || wp.jumped || wp.x < ant.x - 30 || wp.x > ant.x + 380) return;

  const bob = Math.sin(elapsed * 5.5) * 6;
  const ax = wp.x;
  const ay = wp.y - 46 + bob;

  ctx.save();
  ctx.strokeStyle = '#fcd34d';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ax, ay + 24);
  ctx.lineTo(ax, ay - 6);
  ctx.moveTo(ax - 10, ay + 4);
  ctx.lineTo(ax, ay - 8);
  ctx.lineTo(ax + 10, ay + 4);
  ctx.stroke();
  ctx.restore();
}

function getAntPalette() {
  const isNight = !raining && cycleProgress >= 0.68;
  if (isNight) {
    return {
      bodyDark: '#9a3412',
      bodyMid: '#ea580c',
      rim: '#fde047',
      leg: '#fef08a',
      eye: '#ffffff',
      halo: 'rgba(253, 224, 71, 0.34)'
    };
  }
  if (raining) {
    return {
      bodyDark: '#7c2d12',
      bodyMid: '#f97316',
      rim: '#fef08a',
      leg: '#fff7ed',
      eye: '#ffffff',
      halo: 'rgba(254, 240, 138, 0.24)'
    };
  }
  return {
    bodyDark: '#7c2d12',
    bodyMid: '#d97706',
    rim: '#fef9c3',
    leg: '#291509',
    eye: '#ffffff',
    halo: 'rgba(254, 249, 195, 0.22)'
  };
}

function drawEntities() {
  if (!raining && cycleProgress >= 0.68) {
    for (let i = 0; i < 12; i++) {
      const fx = ((((i * 151 - bgScroll * 0.4) % (w + 80)) + w + 80) % (w + 80)) - 40;
      const fy = groundY - 40 - ((i * 37) % 120) + Math.sin(elapsed * 1.5 + i) * 12;
      ctx.fillStyle = `rgba(253, 240, 138, ${0.35 + 0.45 * Math.abs(Math.sin(elapsed * 2 + i))})`;
      ctx.beginPath();
      ctx.arc(fx, fy, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  waterPatches.forEach(wp => {
    if (wp.kind === 'rock') {
      ctx.save();
      ctx.translate(wp.x, wp.y);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.beginPath(); ctx.ellipse(0, 2, 30, 6, 0, 0, Math.PI * 2); ctx.fill();
      const rg = ctx.createLinearGradient(0, -26, 0, 4);
      rg.addColorStop(0, '#cbd5e1'); rg.addColorStop(1, '#64748b');
      ctx.fillStyle = rg; ctx.strokeStyle = '#334155'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-24, 2);
      ctx.quadraticCurveTo(-24, -24, -4, -26); ctx.quadraticCurveTo(22, -24, 24, 2);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      drawFirstPlayJumpArrow(wp);
      return;
    }
    ctx.save();
    ctx.translate(wp.x, wp.y);

    ctx.fillStyle = 'rgba(0, 119, 255, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 2, wp.width * 0.58, wp.height * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();

    const puddleGrad = ctx.createLinearGradient(0, -6, 0, 12);
    puddleGrad.addColorStop(0, '#1e90ff');
    puddleGrad.addColorStop(0.55, '#0066ff');
    puddleGrad.addColorStop(1, '#003d99');
    ctx.fillStyle = puddleGrad;
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 1, wp.width * 0.5, wp.height * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
    drawFirstPlayJumpArrow(wp);
  });

  bees.forEach(b => {
    ctx.save();
    ctx.translate(b.x, b.y);
    const flap = Math.sin(elapsed * 40 + b.t) * 5;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath(); ctx.ellipse(-3, -10 - flap * 0.3, 7, 11 + flap, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(5, -10 + flap * 0.3, 7, 11 - flap, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 0, 15, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(-4, -9, 3.5, 18);
    ctx.fillRect(3, -8, 3.5, 16);
    ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(22, 2); ctx.lineTo(15, 4); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-10, -3, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });

  mushrooms.forEach(ms => {
    const scaleY = 1 + ms.bounceAnim * 0.35;
    ctx.save();
    ctx.translate(ms.x, ms.y);
    ctx.scale(1, scaleY);

    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(-6, -14, 12, 14);

    ctx.fillStyle = '#8b5cf6';
    ctx.beginPath();
    ctx.ellipse(0, -15, 20, 11, 0, Math.PI, 0);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-8, -19, 3, 0, Math.PI * 2);
    ctx.arc(0, -21, 3.5, 0, Math.PI * 2);
    ctx.arc(8, -19, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  });

  sugars.forEach(s => {
    const sy = s.y + Math.sin(s.phase) * 3.5;
    const half = s.size;

    if (ant.autoCollectorTime > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(s.x, sy);
      ctx.lineTo(ant.x + ant.w / 2, ant.y + ant.h / 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(s.x, sy);

    ctx.fillStyle = 'rgba(254, 240, 138, 0.32)';
    ctx.beginPath();
    ctx.arc(0, 0, half + 9, 0, Math.PI * 2);
    ctx.fill();

    const crystalGrad = ctx.createLinearGradient(-half, -half, half, half);
    crystalGrad.addColorStop(0, '#ffffff');
    crystalGrad.addColorStop(0.55, '#f0f9ff');
    crystalGrad.addColorStop(1, '#bae6fd');

    ctx.fillStyle = crystalGrad;
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-half, -half, half * 2, half * 2, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.moveTo(-half + 4, -half + 4);
    ctx.lineTo(4, -half + 4);
    ctx.lineTo(-half + 4, 4);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    const glintAlpha = 0.45 + 0.55 * Math.abs(Math.sin(s.phase * 1.4));
    drawStarGlint(s.x + half * 0.55, sy - half * 0.55, 5.5, glintAlpha);
  });

  collectorTools.forEach(ct => {
    const cy = ct.y + Math.sin(ct.bob) * 4;
    ctx.save();
    ctx.translate(ct.x, cy);

    ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -2, 12, 0, Math.PI, false);
    ctx.moveTo(-12, -2);
    ctx.lineTo(-12, -10);
    ctx.moveTo(12, -2);
    ctx.lineTo(12, -10);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-15.5, -13, 7, 5);
    ctx.fillRect(8.5, -13, 7, 5);

    ctx.restore();
  });

  groundUmbrellas.forEach(u => {
    ctx.save();
    ctx.translate(u.x, u.y);

    ctx.strokeStyle = '#5c3419';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -24);
    ctx.stroke();

    ctx.save();
    ctx.translate(0, -28);
    ctx.rotate(-0.14);
    drawBananaLeafShape(ctx, 56, 17);
    ctx.restore();

    ctx.restore();
  });

  sugarSacks.forEach(ss => {
    const bob = Math.sin(ss.pulse) * 2.5;
    ctx.save();
    ctx.translate(ss.x, ss.y + bob);

    ctx.fillStyle = 'rgba(252, 211, 77, 0.28)';
    ctx.beginPath();
    ctx.arc(0, -14, 34, 0, Math.PI * 2);
    ctx.fill();

    const sackGrad = ctx.createLinearGradient(-24, -22, 24, 12);
    sackGrad.addColorStop(0, '#a16236');
    sackGrad.addColorStop(1, '#6d3d1c');
    ctx.fillStyle = sackGrad;
    ctx.strokeStyle = '#45230c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-18, -18);
    ctx.quadraticCurveTo(0, -24, 18, -18);
    ctx.quadraticCurveTo(28, -4, 24, 12);
    ctx.quadraticCurveTo(0, 16, -24, 12);
    ctx.quadraticCurveTo(-28, -4, -18, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#fcd34d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-19, -15);
    ctx.quadraticCurveTo(0, -11, 19, -15);
    ctx.stroke();

    const cubes = [
      { cx: -10, cy: -24, s: 10 },
      { cx: 2, cy: -26, s: 11 },
      { cx: 12, cy: -22, s: 9.5 },
      { cx: -4, cy: -33, s: 9.5 }
    ];
    cubes.forEach(cb => {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cb.cx - cb.s / 2, cb.cy - cb.s / 2, cb.s, cb.s, 2.5);
      ctx.fill();
      ctx.stroke();
    });

    ctx.restore();
    drawStarGlint(ss.x + 6, ss.y - 35 + bob, 5, 0.85);
  });

  sparkles.forEach(sp => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, sp.life / sp.maxLife);
    ctx.fillStyle = sp.color;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  const surfBelow = getTerrainSurfaceY(ant.x + ant.w * 0.5);
  const heightAbove = Math.max(0, surfBelow - (ant.y + ant.h));
  const shadowScale = Math.max(0.35, 1 - heightAbove / 220);
  ctx.save();
  ctx.fillStyle = `rgba(10, 28, 20, ${0.36 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(ant.x + ant.w * 0.5, surfBelow + 1, 22 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const palette = getAntPalette();
  const isNight = !raining && cycleProgress >= 0.68;

  ctx.save();
  ctx.translate(ant.x + ant.w / 2, ant.y + ant.h / 2);

  ctx.fillStyle = palette.halo;
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 17, 0, 0, Math.PI * 2);
  ctx.fill();

  if (hasSackShield()) {
    const pulseR = 35 + Math.sin(elapsed * 7) * 2;
    const bubbleGrad = ctx.createRadialGradient(0, -4, 8, 0, 0, pulseR);
    bubbleGrad.addColorStop(0, 'rgba(254, 240, 138, 0.06)');
    bubbleGrad.addColorStop(0.75, 'rgba(250, 204, 21, 0.24)');
    bubbleGrad.addColorStop(1, 'rgba(253, 224, 71, 0.72)');

    ctx.fillStyle = bubbleGrad;
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, -2, pulseR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (ant.autoCollectorTime > 0) {
    const ratio = ant.autoCollectorTime / POWERUP_DURATION;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -2, 41, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();
  }

  ctx.rotate(ant.slopeAngle);
  ctx.scale(2 - ant.squash, ant.squash);

  if (isNight) {
    const beamGrad = ctx.createLinearGradient(16, -2, 230, 14);
    beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.58)');
    beamGrad.addColorStop(0.65, 'rgba(253, 224, 71, 0.18)');
    beamGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');

    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(15, -4);
    ctx.lineTo(230, -48);
    ctx.lineTo(230, 44);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(17, -3, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  if (ant.sugarSackTime > 0) {
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-36, -5); ctx.lineTo(-20, -5);
    ctx.moveTo(-40, 3); ctx.lineTo(-22, 3);
    ctx.stroke();
  }

  ctx.strokeStyle = palette.leg;
  ctx.lineWidth = 2.8;
  for (let i = -1; i <= 1; i++) {
    const sw = Math.sin(ant.step + i * 1.5) * 5.5;
    ctx.beginPath();
    ctx.moveTo(i * 7.5, 3);
    ctx.lineTo(i * 9.5 + sw, 13.5);
    ctx.stroke();
  }

  ctx.strokeStyle = palette.rim;
  ctx.lineWidth = 2.2;

  ctx.fillStyle = palette.bodyDark;
  ctx.beginPath(); ctx.ellipse(-12, 1, 10.2, 7.5, -0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  ctx.fillStyle = palette.bodyMid;
  ctx.beginPath(); ctx.ellipse(0, 1, 6.4, 5.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  ctx.fillStyle = palette.bodyDark;
  ctx.beginPath(); ctx.ellipse(10.8, -1, 7, 6.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  ctx.fillStyle = palette.eye;
  ctx.beginPath(); ctx.arc(12.8, -2.5, 2.2, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = palette.rim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(13.8, -5); ctx.quadraticCurveTo(20, -14, 23, -11);
  ctx.moveTo(12.8, -5); ctx.quadraticCurveTo(17, -15, 21, -14);
  ctx.stroke();

  if (ant.umbrellaShield && ant.umbrellas > 0) {
    ctx.strokeStyle = '#6b3e26';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(2, -5);
    ctx.lineTo(0, -24);
    ctx.stroke();

    ctx.save();
    ctx.translate(0, -28);
    ctx.rotate(-0.12);
    drawBananaLeafShape(ctx, 62, 18);
    ctx.restore();
  }

  ctx.restore();

  popups.forEach(p => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.font = '800 14px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(17, 58, 42, 0.92)';
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  });
}

function drawCountdown() {
  const showGo = startDelay <= 0 && elapsed < 0.7;
  if (startDelay <= 0 && !showGo) return;
  const font = (wt, px) => `${wt} ${px}px Fredoka, 'Trebuchet MS', system-ui, sans-serif`;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(8, 30, 20, 0.9)';
  if (startDelay > 0) {
    ctx.fillStyle = 'rgba(8, 30, 20, 0.35)';
    ctx.fillRect(0, 0, w, h);
    const title = `Level ${level}: ${cfg().name}`;
    ctx.font = font(700, 24);
    ctx.lineWidth = 5;
    ctx.strokeText(title, w / 2, h * 0.28);
    ctx.fillStyle = '#fef9c3';
    ctx.fillText(title, w / 2, h * 0.28);
    const sp = `Special: ${cfg().special}`;
    ctx.font = font(500, 15);
    ctx.lineWidth = 4;
    ctx.strokeText(sp, w / 2, h * 0.34, w * 0.92);
    ctx.fillStyle = '#bbf7d0';
    ctx.fillText(sp, w / 2, h * 0.34, w * 0.92);
    const n = Math.ceil(startDelay - 0.2);
    if (n > 0) {
      ctx.font = font(700, Math.round(110 * (1 + (startDelay % 1) * 0.3)));
      ctx.lineWidth = 8;
      ctx.strokeText(String(n), w / 2, h * 0.5);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(n), w / 2, h * 0.5);
    }
    const tip = 'Tap or Space = Jump  ·  Swipe down = Drop';
    ctx.font = font(500, 16);
    ctx.lineWidth = 4;
    ctx.strokeText(tip, w / 2, h * 0.6, w * 0.92);
    ctx.fillStyle = '#d1fae5';
    ctx.fillText(tip, w / 2, h * 0.6, w * 0.92);
  } else {
    ctx.globalAlpha = 1 - elapsed / 0.7;
    ctx.font = font(700, 96);
    ctx.lineWidth = 8;
    ctx.strokeText('GO!', w / 2, h * 0.45);
    ctx.fillStyle = '#fde047';
    ctx.fillText('GO!', w / 2, h * 0.45);
  }
  ctx.restore();
}

function drawRainOverlay() {
  if (!raining) return;

  ctx.fillStyle = 'rgba(15, 29, 48, 0.22)';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  rain.forEach(r => {
    ctx.moveTo(r.x, r.y);
    ctx.lineTo(r.x - 2.4, r.y + r.len);
  });
  ctx.stroke();
}

let prevNow = performance.now();
function frame(now) {
  const rawDt = (now - prevNow) / 1000;
  prevNow = now;
  const dt = Math.min(0.033, Math.max(0.001, Number.isFinite(rawDt) ? rawDt : 0.016));

  try {
    update(dt);
  } catch (_) {}

  try {
    ctx.clearRect(0, 0, w, h);
    if (shake > 0) shake = Math.max(0, shake - dt);
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * 12 * (shake / 0.35), (Math.random() - 0.5) * 12 * (shake / 0.35));
    if (activeGame) {
      drawStaticScene();
      drawEntities();
      drawRainOverlay();
      drawCountdown();
    }
    ctx.restore();
  } catch (_) {}

  requestAnimationFrame(frame);
}

resize();
initRain();
requestAnimationFrame(frame);
