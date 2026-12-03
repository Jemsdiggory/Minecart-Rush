const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const W = canvas.width;
const H = canvas.height;

const FONT_UI = "'Rubik', sans-serif";
const FONT_TITLE = "'Black Ops One', cursive";
const TICK_MS = 1000 / 60;
const HITBOX_PADDING = 6;
const GOLD_SCORE = 15;
const MAX_LIVES = 3;

const STATE = {
  START: "START",
  LEVEL_SELECT: "LEVEL_SELECT",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  LEVEL_COMPLETE: "LEVEL_COMPLETE",
  GAME_OVER: "GAME_OVER",
  WIN: "WIN"
};

// ============= PEMUATAN ASET SPRITE & KOORDINAT CROP ============= //
const SPRITE_META = {
  bg:         { src: "images/Background.png",  sx: 0,   sy: 0,   sw: 900, sh: 1800 },
  rail:       { src: "images/Rel.png",         sx: 131, sy: 172, sw: 340, sh: 1027 },
  brokenRail: { src: "images/Relrusak.png",    sx: 123, sy: 642, sw: 340, sh: 542  },
  player:     { src: "images/Player.png",      sx: 162, sy: 120, sw: 472, sh: 548  },
  coin:       { src: "images/Koin.png",        sx: 174, sy: 134, sw: 274, sh: 288  },
  coin2:      { src: "images/Koin2.png",       sx: 204, sy: 208, sw: 190, sh: 154  },
  rock:       { src: "images/Obstacle2.png",   sx: 132, sy: 138, sw: 334, sh: 336  },
  heartFull:  { src: "images/nyawa.png",       sx: 150, sy: 122, sw: 300, sh: 258  },
  heartEmpty: { src: "images/nyawakosong.png", sx: 150, sy: 122, sw: 300, sh: 258  },
  display:    { src: "images/display.png",     sx: 56,  sy: 44,  sw: 812, sh: 590  },
  title:      { src: "images/judul.png",       sx: 62,  sy: 100, sw: 816, sh: 482  },
  gameover:   { src: "images/gameover.png",    sx: 72,  sy: 88,  sw: 800, sh: 494  },
  btnStart:   { src: "images/btnmulai.png",    sx: 242, sy: 238, sw: 440, sh: 214  },
  btnRestart: { src: "images/btnrestart.png",  sx: 242, sy: 238, sw: 440, sh: 214  }
};

const sprites = {};
Object.keys(SPRITE_META).forEach((key) => {
  const img = new Image();
  img.src = SPRITE_META[key].src;
  sprites[key] = img;
});

function isSpriteReady(key) {
  const img = sprites[key];
  return Boolean(img && img.complete && img.naturalWidth > 0);
}

function drawSprite(key, dx, dy, dw, dh) {
  if (!isSpriteReady(key)) return false;
  const m = SPRITE_META[key];
  ctx.drawImage(sprites[key], m.sx, m.sy, m.sw, m.sh, dx, dy, dw, dh);
  return true;
}

// Definisi 3 Jalur di tengah lorong tanah tambang (di antara dinding batu kiri & kanan)
const LANES = [185, 300, 415];
const TRACK_SCALE = 0.26;
const RAIL_DRAW_W = Math.round(SPRITE_META.rail.sw * TRACK_SCALE); // ~94px
const RAIL_TILE_H = Math.round(SPRITE_META.rail.sh * TRACK_SCALE); // ~267px
const BG_TILE_H = Math.round(W * (SPRITE_META.bg.sh / SPRITE_META.bg.sw)); // 1200px

let currentLane = 1; // 0: Kiri, 1: Tengah, 2: Kanan

// Konfigurasi Level
const LEVELS = {
  1: { target: 500, speed: 7, spawnRate: 60, name: "Level 1: Mulai Menggali" },
  2: { target: 750, speed: 10, spawnRate: 45, name: "Level 2: Lorong Berbahaya" },
  3: { target: 1000, speed: 14, spawnRate: 35, name: "Level 3: Inti Tambang" }
};

let currentLevel = 1;
let score = 0;
let levelStartScore = 0;
let goldCollected = 0;
let levelStartGold = 0;
let distance = 0;
let totalDistance = 0;
let levelStartTotalDistance = 0;
let lives = MAX_LIVES;
let highScore = Number(localStorage.getItem("highScore_minecart")) || 0;
const savedUnlockedLevel = Number.parseInt(localStorage.getItem("unlockedLevel_minecart") || "0", 10);
let unlockedLevel = Number.isNaN(savedUnlockedLevel) ? 0 : Math.min(3, Math.max(0, savedUnlockedLevel));
let gameState = STATE.START;
let muted = localStorage.getItem("muted_minecart") === "true";
let debugHitbox = false;
let frameCount = 0;
let trackOffset = 0;
let bgOffset = 0;
let accumulator = 0;
let lastTime = null;

// Kereta Pemain (ukuran mengikuti proporsi Player.png di atas rel)
const player = {
  x: LANES[1],
  y: H - 155,
  width: 68,
  height: 79,
  invulnerable: 0 // Waktu kedip setelah kena hit
};

let items = [];
let popups = [];
let sparks = []; // Partikel percikan roda
let uiButtons = [];

function isMenuState(state) {
  return state === STATE.START || state === STATE.LEVEL_SELECT;
}

function setState(newState) {
  gameState = newState;
  if (newState === STATE.PAUSED) {
    pauseBgm();
    stopMenuBgm();
  } else if (newState === STATE.PLAYING) {
    stopMenuBgm();
  } else if (newState === STATE.START) {
    stopBgm();
    startMenuBgm(false);
  } else if (newState === STATE.LEVEL_SELECT) {
    stopBgm();
    stopMenuBgm();
  } else {
    stopBgm();
    stopMenuBgm();
  }
}

function resetTimer() {
  accumulator = 0;
  lastTime = null;
}

// ============= AUDIO (SFX & BGM dari folder Sfx) ============= //
const AUDIO_META = {
  bgm:           { src: "Sfx/BGM.mp3",            volume: 0.45, loop: true },
  menuBgm:       { src: "Sfx/BGMenu.mp3",         volume: 0.45, loop: true },
  gold:          { src: "Sfx/Koin.mp3",           volume: 0.7,  pool: 4 },
  hit:           { src: "Sfx/NabrakObstacle.mp3", volume: 0.8,  pool: 3 },
  gameOver:      { src: "Sfx/GameOver.mp3",       volume: 0.8,  pool: 1 },
  levelComplete: { src: "Sfx/LevelSelesai.mp3",   volume: 0.8,  pool: 1 },
  click:         { src: "Sfx/ButtonClk.mp3",      volume: 0.6,  pool: 4 }
};

function createAudioInstance(meta) {
  const audio = new Audio(meta.src);
  audio.preload = "auto";
  audio.volume = meta.volume;
  audio.loop = Boolean(meta.loop);
  audio.muted = muted;
  return audio;
}

const bgmAudio = createAudioInstance(AUDIO_META.bgm);
const menuBgmAudio = createAudioInstance(AUDIO_META.menuBgm);
const sfxPools = {};
const sfxPoolIndex = {};

Object.keys(AUDIO_META).forEach((key) => {
  if (key === "bgm" || key === "menuBgm") return;
  const meta = AUDIO_META[key];
  const count = meta.pool || 1;
  sfxPools[key] = Array.from({ length: count }, () => createAudioInstance(meta));
  sfxPoolIndex[key] = 0;
});

function getAudio() {
  // Memastikan status mute & BGM tersinkronisasi pada interaksi pertama (termasuk HP)
  bgmAudio.muted = muted;
  menuBgmAudio.muted = muted;
  if (muted) return;
  if (gameState === STATE.PLAYING && bgmAudio.paused) {
    bgmAudio.play().catch(() => {});
  } else if (gameState === STATE.START && menuBgmAudio.paused) {
    menuBgmAudio.play().catch(() => {});
  }
}

function playSfx(key) {
  if (muted) return;
  const pool = sfxPools[key];
  if (!pool || pool.length === 0) return;

  const idx = sfxPoolIndex[key];
  sfxPoolIndex[key] = (idx + 1) % pool.length;
  const audio = pool[idx];

  audio.muted = muted;
  audio.volume = AUDIO_META[key].volume;
  audio.currentTime = 0;
  audio.play().catch(() => {});
}

function startBgm(restart = true) {
  if (gameState !== STATE.PLAYING) {
    stopBgm();
    return;
  }
  stopMenuBgm();
  bgmAudio.muted = muted;
  bgmAudio.volume = AUDIO_META.bgm.volume;
  if (restart) {
    bgmAudio.currentTime = 0;
  }
  bgmAudio.play().catch(() => {});
}

function pauseBgm() {
  bgmAudio.pause();
}

function stopBgm() {
  bgmAudio.pause();
  bgmAudio.currentTime = 0;
}

function startMenuBgm(restart = false) {
  if (gameState !== STATE.START) {
    stopMenuBgm();
    return;
  }
  menuBgmAudio.muted = muted;
  menuBgmAudio.volume = AUDIO_META.menuBgm.volume;
  if (restart) {
    menuBgmAudio.currentTime = 0;
  }
  if (!muted && menuBgmAudio.paused) {
    menuBgmAudio.play().catch(() => {});
  }
}

function stopMenuBgm() {
  menuBgmAudio.pause();
  menuBgmAudio.currentTime = 0;
}

function pauseGame() {
  if (gameState !== STATE.PLAYING) return;
  setState(STATE.PAUSED);
}

function resumeGame() {
  if (gameState !== STATE.PAUSED) return;
  resetTimer();
  setState(STATE.PLAYING);
  startBgm(false);
}

function playGoldSound() {
  playSfx("gold");
}

function playHitSound() {
  playSfx("hit");
}

function playGameOverSound() {
  playSfx("gameOver");
}

function playLevelUpSound() {
  playSfx("levelComplete");
}

function playClickSound() {
  playSfx("click");
}

function runAction(action) {
  playClickSound();
  action();
}

function playWinSound() {
  playSfx("levelComplete");
}

function toggleMute() {
  muted = !muted;
  localStorage.setItem("muted_minecart", muted);
  bgmAudio.muted = muted;
  menuBgmAudio.muted = muted;
  Object.values(sfxPools).forEach((pool) => {
    pool.forEach((audio) => {
      audio.muted = muted;
    });
  });
  if (!muted) {
    if (gameState === STATE.PLAYING && bgmAudio.paused) {
      bgmAudio.play().catch(() => {});
    } else if (gameState === STATE.START && menuBgmAudio.paused) {
      menuBgmAudio.play().catch(() => {});
    }
  }
}

// ============= ALUR PERMAINAN ============= //

function unlockLevel(level) {
  const newUnlockedLevel = Math.min(3, Math.max(unlockedLevel, level));
  if (newUnlockedLevel === unlockedLevel) return;
  unlockedLevel = newUnlockedLevel;
  localStorage.setItem("unlockedLevel_minecart", unlockedLevel);
}

function newGame() {
  unlockLevel(1);
  score = 0;
  goldCollected = 0;
  totalDistance = 0;
  startLevel(1);
}

function openLevelSelect() {
  setState(STATE.LEVEL_SELECT);
}

function startFromLevel(level) {
  if (level > unlockedLevel || !LEVELS[level]) return;
  score = 0;
  goldCollected = 0;
  totalDistance = 0;
  startLevel(level);
}

function startLevel(level) {
  resetTimer();
  currentLevel = level;
  levelStartScore = score;
  levelStartGold = goldCollected;
  levelStartTotalDistance = totalDistance;
  currentLane = 1;
  player.x = LANES[currentLane];
  player.invulnerable = 0;

  distance = 0;
  lives = MAX_LIVES;

  items = [];
  popups = [];
  sparks = [];
  frameCount = 0;
  setState(STATE.PLAYING);

  startBgm();
}

function retryLevel() {
  score = levelStartScore;
  goldCollected = levelStartGold;
  totalDistance = levelStartTotalDistance;
  startLevel(currentLevel);
}

function nextLevel() {
  startLevel(currentLevel + 1);
}

function goToMenu() {
  stopBgm();
  items = [];
  popups = [];
  sparks = [];
  bgOffset = 0;
  trackOffset = 0;
  currentLane = 1;
  player.x = LANES[currentLane];
  player.invulnerable = 0;
  setState(STATE.START);
}

function endGame(state) {
  setState(state);
  stopBgm();

  if ((state === STATE.GAME_OVER || state === STATE.WIN) && score > highScore) {
    highScore = score;
    localStorage.setItem("highScore_minecart", highScore);
  }

  if (state === STATE.GAME_OVER) playGameOverSound();
  if (state === STATE.WIN) playWinSound();
}

function spawnItem() {
  const rate = LEVELS[currentLevel].spawnRate;
  if (frameCount % rate === 0) {
    const laneIdx = Math.floor(Math.random() * LANES.length);
    const x = LANES[laneIdx];
    const type = Math.random() < 0.4 ? "gold" : (Math.random() < 0.5 ? "rock" : "broken");

    if (type === "gold") {
      const isDoubleCoin = Math.random() < 0.35;
      items.push({
        x,
        y: -60,
        width: isDoubleCoin ? 54 : 50,
        height: isDoubleCoin ? 46 : 52,
        drawW: isDoubleCoin ? 54 : 50,
        drawH: isDoubleCoin ? 44 : 52,
        type,
        variant: isDoubleCoin ? "coin2" : "coin",
        scoreValue: isDoubleCoin ? GOLD_SCORE * 2 : GOLD_SCORE,
        goldCount: isDoubleCoin ? 2 : 1,
        markedForDeletion: false
      });
    } else if (type === "rock") {
      items.push({
        x,
        y: -70,
        width: 76,
        height: 76,
        drawW: 82,
        drawH: 82,
        type,
        markedForDeletion: false
      });
    } else {
      const brokenDrawH = Math.round(SPRITE_META.brokenRail.sh * TRACK_SCALE); // ~141px
      items.push({
        x,
        y: -90,
        width: 74,
        height: 118,
        drawW: RAIL_DRAW_W,
        drawH: brokenDrawH,
        type,
        markedForDeletion: false
      });
    }
  }
}

function getPlayerBox() {
  return {
    left: player.x - player.width / 2 + HITBOX_PADDING,
    right: player.x + player.width / 2 - HITBOX_PADDING,
    top: player.y + HITBOX_PADDING,
    bottom: player.y + player.height - HITBOX_PADDING
  };
}

function getItemBox(item) {
  const padding = item.type === "gold" ? 0 : HITBOX_PADDING;
  return {
    left: item.x - item.width / 2 + padding,
    right: item.x + item.width / 2 - padding,
    top: item.y - item.height / 2 + padding,
    bottom: item.y + item.height / 2 - padding
  };
}

function isColliding(box1, box2) {
  return (
    box1.left < box2.right &&
    box1.right > box2.left &&
    box1.top < box2.bottom &&
    box1.bottom > box2.top
  );
}

function update() {
  if (gameState !== STATE.PLAYING) return;

  frameCount++;
  const speed = LEVELS[currentLevel].speed;

  distance += speed / 30;
  totalDistance += speed / 30;

  bgOffset = (bgOffset + speed) % BG_TILE_H;
  trackOffset = (trackOffset + speed) % RAIL_TILE_H;

  // Gerakan Smooth & Efek Percikan Saat Pindah Jalur
  const diffX = LANES[currentLane] - player.x;
  player.x += diffX * 0.16;

  if (Math.abs(diffX) > 3) {
    sparks.push({
      x: player.x + (diffX > 0 ? -player.width / 2 + 6 : player.width / 2 - 6),
      y: player.y + player.height - 16,
      vx: (Math.random() - 0.5) * 2 - Math.sign(diffX) * 2.8,
      vy: Math.random() * 3 + 1.2,
      life: Math.random() * 14 + 10,
      color: Math.random() > 0.45 ? "#FFD54F" : "#FF8F00"
    });
  }

  sparks.forEach((s) => {
    s.x += s.vx;
    s.y += s.vy;
    s.life--;
  });
  sparks = sparks.filter((s) => s.life > 0);

  if (player.invulnerable > 0) player.invulnerable--;

  spawnItem();

  items.forEach((item) => {
    item.y += speed;

    if (item.y > H + 100) {
      item.markedForDeletion = true;
    }

    if (!item.markedForDeletion && isColliding(getPlayerBox(), getItemBox(item))) {
      if (item.type === "gold") {
        const pts = item.scoreValue || GOLD_SCORE;
        score += pts;
        goldCollected += item.goldCount || 1;
        playGoldSound();
        popups.push({ x: item.x, y: player.y - 16, text: `+${pts}`, life: 30, color: "#FFD54F" });
        item.markedForDeletion = true;
      } else if (!item.hit && player.invulnerable === 0) {
        item.hit = true;
        lives--;
        playHitSound();
        player.invulnerable = 60;

        if (lives <= 0) {
          endGame(STATE.GAME_OVER);
        }
      }
    }
  });

  items = items.filter((i) => !i.markedForDeletion);
  popups.forEach((p) => { p.y -= 2; p.life--; });
  popups = popups.filter((p) => p.life > 0);

  const target = LEVELS[currentLevel].target;
  if (distance >= target) {
    if (currentLevel < 3) {
      unlockLevel(currentLevel + 1);
      setState(STATE.LEVEL_COMPLETE);
      playLevelUpSound();
      stopBgm();
    } else {
      endGame(STATE.WIN);
    }
  }
}

// ============= FUNGSI MENGGAMBAR (DRAW) ============= //

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackground(showRails = true) {
  ctx.fillStyle = "#362E26";
  ctx.fillRect(0, 0, W, H);

  // 1. Gambar lorong tambang (Background.png) scrolling mulus
  if (isSpriteReady("bg")) {
    const offset = showRails ? Math.floor(bgOffset) : 0;
    const startY = offset - BG_TILE_H;
    for (let y = startY; y < H; y += BG_TILE_H) {
      ctx.drawImage(sprites.bg, 0, 0, SPRITE_META.bg.sw, SPRITE_META.bg.sh, 0, y, W, BG_TILE_H + 1);
    }
  }

  if (!showRails) return;

  // 2. Gambar 3 jalur rel (Rel.png)
  // Jika ada rintangan "broken" (Relrusak) di jalur tersebut, potong area rel utuh
  // tepat di posisi patahan supaya tanah tambang terlihat di sela rel yang putus.
  LANES.forEach((lx) => {
    const brokenOnLane = items.filter((it) => it.type === "broken" && Math.abs(it.x - lx) < 5);

    ctx.save();
    if (brokenOnLane.length > 0) {
      ctx.beginPath();
      ctx.rect(lx - RAIL_DRAW_W / 2 - 8, 0, RAIL_DRAW_W + 16, H);
      brokenOnLane.forEach((br) => {
        const cutTop = br.y - br.drawH / 2 - 2;
        const cutH = br.drawH + 4;
        ctx.rect(lx - RAIL_DRAW_W / 2 - 8, cutTop, RAIL_DRAW_W + 16, cutH);
      });
      ctx.clip("evenodd");
    }

    if (isSpriteReady("rail")) {
      const startY = Math.floor(trackOffset) - RAIL_TILE_H;
      for (let y = startY; y < H; y += RAIL_TILE_H) {
        drawSprite("rail", lx - RAIL_DRAW_W / 2, y, RAIL_DRAW_W, RAIL_TILE_H + 1);
      }
    } else {
      ctx.fillStyle = "#4A3219";
      for (let y = (trackOffset % 60) - 60; y < H; y += 60) {
        ctx.fillRect(lx - 38, y, 76, 14);
      }
      ctx.strokeStyle = "#8C8C8C";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(lx - 24, 0); ctx.lineTo(lx - 24, H);
      ctx.moveTo(lx + 24, 0); ctx.lineTo(lx + 24, H);
      ctx.stroke();
    }
    ctx.restore();
  });
}

function drawCaveLighting() {
  // Vignette halus di pinggir lorong tambang agar suasana bawah tanah lebih terasa
  const gradTop = ctx.createLinearGradient(0, 0, 0, 130);
  gradTop.addColorStop(0, "rgba(8, 6, 5, 0.45)");
  gradTop.addColorStop(1, "rgba(8, 6, 5, 0)");
  ctx.fillStyle = gradTop;
  ctx.fillRect(0, 0, W, 130);

  const gradBottom = ctx.createLinearGradient(0, H - 90, 0, H);
  gradBottom.addColorStop(0, "rgba(8, 6, 5, 0)");
  gradBottom.addColorStop(1, "rgba(8, 6, 5, 0.42)");
  ctx.fillStyle = gradBottom;
  ctx.fillRect(0, H - 90, W, 90);
}

function drawSparks() {
  sparks.forEach((s) => {
    ctx.save();
    ctx.fillStyle = s.color;
    ctx.globalAlpha = Math.max(0, s.life / 24);
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

function drawPlayer() {
  if (player.invulnerable > 0 && Math.floor(frameCount / 5) % 2 === 0) return;

  ctx.save();
  ctx.translate(player.x, player.y);

  // Efek miring halus saat berpindah rel
  const diffX = LANES[currentLane] - player.x;
  const tilt = diffX * 0.0035;
  ctx.rotate(tilt);

  // Sorot lampu helm penambang ke arah depan rel
  const beamGrad = ctx.createLinearGradient(0, 22, 0, -115);
  beamGrad.addColorStop(0, "rgba(255, 226, 115, 0.28)");
  beamGrad.addColorStop(1, "rgba(255, 210, 80, 0)");
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(-10, 22);
  ctx.lineTo(10, 22);
  ctx.lineTo(44, -115);
  ctx.lineTo(-44, -115);
  ctx.closePath();
  ctx.fill();

  // Bayangan bawah kereta
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.ellipse(0, player.height / 2 + 4, player.width * 0.44, player.height * 0.46, 0, 0, Math.PI * 2);
  ctx.fill();

  if (!drawSprite("player", -player.width / 2, 0, player.width, player.height)) {
    roundRect(-player.width / 2, 0, player.width, player.height, 8);
    ctx.fillStyle = "#5C4033";
    ctx.fill();
  }

  ctx.restore();
}

function drawItems() {
  // Gambar rel rusak terlebih dahulu di lapisan rel, lalu batu & koin di atasnya
  const ordered = [
    ...items.filter((i) => i.type === "broken"),
    ...items.filter((i) => i.type !== "broken")
  ];

  ordered.forEach((item) => {
    ctx.save();
    ctx.translate(item.x, item.y);

    if (item.type === "broken") {
      if (!drawSprite("brokenRail", -item.drawW / 2, -item.drawH / 2, item.drawW, item.drawH)) {
        ctx.fillStyle = "#E63946";
        ctx.fillRect(-item.width / 2, -8, item.width, 16);
      }
    } else if (item.type === "rock") {
      // Bayangan batu di tanah
      ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
      ctx.beginPath();
      ctx.ellipse(2, 6, item.drawW * 0.44, item.drawH * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();

      if (!drawSprite("rock", -item.drawW / 2, -item.drawH / 2, item.drawW, item.drawH)) {
        ctx.fillStyle = "#606060";
        ctx.beginPath();
        ctx.arc(0, 0, item.width / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (item.type === "gold") {
      const bob = Math.sin((frameCount + item.x) * 0.1) * 2;
      const coinSprite = item.variant === "coin2" ? "coin2" : "coin";
      ctx.shadowColor = "rgba(255, 204, 0, 0.45)";
      ctx.shadowBlur = 10;

      if (!drawSprite(coinSprite, -item.drawW / 2, -item.drawH / 2 + bob, item.drawW, item.drawH)) {
        ctx.fillStyle = "#FFD700";
        ctx.beginPath();
        ctx.arc(0, 0, item.width / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  });
}

function drawHitboxes() {
  ctx.save();
  ctx.lineWidth = 2;

  const playerBox = getPlayerBox();
  ctx.strokeStyle = "#00FF00";
  ctx.strokeRect(
    playerBox.left,
    playerBox.top,
    playerBox.right - playerBox.left,
    playerBox.bottom - playerBox.top
  );

  ctx.strokeStyle = "#FF0000";
  items.forEach((item) => {
    const itemBox = getItemBox(item);
    ctx.strokeRect(
      itemBox.left,
      itemBox.top,
      itemBox.right - itemBox.left,
      itemBox.bottom - itemBox.top
    );
  });

  ctx.restore();
}

function drawRivet(cx, cy, r = 4) {
  ctx.save();
  ctx.fillStyle = "#7D7873";
  ctx.strokeStyle = "#1B1715";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawHUD() {
  ctx.save();

  // Papan HUD kayu tambang dengan lis besi di bagian atas layar
  const hudH = 58;
  const woodGrad = ctx.createLinearGradient(0, 0, 0, hudH);
  woodGrad.addColorStop(0, "rgba(58, 35, 19, 0.95)");
  woodGrad.addColorStop(0.82, "rgba(34, 20, 11, 0.95)");
  woodGrad.addColorStop(1, "rgba(22, 13, 8, 0.98)");
  ctx.fillStyle = woodGrad;
  ctx.fillRect(0, 0, W, hudH);

  // Lis besi bawah HUD
  ctx.fillStyle = "#5C5854";
  ctx.fillRect(0, hudH - 5, W, 3);
  ctx.fillStyle = "#171311";
  ctx.fillRect(0, hudH - 2, W, 2);

  drawRivet(10, 10, 3.5);
  drawRivet(W - 10, 10, 3.5);
  drawRivet(10, hudH - 12, 3.5);
  drawRivet(W - 10, hudH - 12, 3.5);

  // Kiri: Level & Jarak + Progress Bar
  const target = LEVELS[currentLevel].target;
  const ratio = Math.min(1, Math.max(0, distance / target));

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = "900 13px " + FONT_UI;
  ctx.fillStyle = "#FFC928";
  ctx.fillText(`LV.${currentLevel}`, 22, 19);

  ctx.font = "bold 14px " + FONT_UI;
  ctx.fillStyle = "#F5EAD6";
  ctx.fillText(`${Math.floor(distance)} / ${target}m`, 64, 19);

  // Bar progres jarak lorong
  const barX = 22;
  const barY = 33;
  const barW = 166;
  const barH = 10;
  roundRect(barX, barY, barW, barH, 5);
  ctx.fillStyle = "#160E08";
  ctx.fill();
  ctx.strokeStyle = "#6E4A2C";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (ratio > 0) {
    roundRect(barX + 1.5, barY + 1.5, Math.max(6, (barW - 3) * ratio), barH - 3, 4);
    const barGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    barGrad.addColorStop(0, "#FF9800");
    barGrad.addColorStop(1, "#FFE047");
    ctx.fillStyle = barGrad;
    ctx.fill();
  }

  // Tengah: Indikator Nyawa menggunakan sprite nyawa.png & nyawakosong.png
  const heartW = 30;
  const heartH = 26;
  const heartGap = 8;
  const totalHeartsW = MAX_LIVES * heartW + (MAX_LIVES - 1) * heartGap;
  const startHeartX = W / 2 - totalHeartsW / 2;
  const heartY = (hudH - 4 - heartH) / 2;

  for (let i = 0; i < MAX_LIVES; i++) {
    const hx = startHeartX + i * (heartW + heartGap);
    const spriteKey = i < lives ? "heartFull" : "heartEmpty";
    if (!drawSprite(spriteKey, hx, heartY, heartW, heartH)) {
      ctx.fillStyle = i < lives ? "#E63946" : "#4A1C1C";
      ctx.font = "20px " + FONT_UI;
      ctx.textAlign = "center";
      ctx.fillText("♥", hx + heartW / 2, hudH / 2);
    }
  }

  // Kanan: Ikon Koin + Skor
  const scoreText = `${score}`;
  ctx.font = "900 20px " + FONT_UI;
  ctx.textAlign = "right";
  ctx.fillStyle = "#FFD54F";
  ctx.shadowColor = "rgba(0, 0, 0, 0.7)";
  ctx.shadowBlur = 3;
  ctx.fillText(scoreText, W - 22, 28);
  ctx.shadowBlur = 0;

  const scoreWidth = ctx.measureText(scoreText).width;
  ctx.font = "bold 11px " + FONT_UI;
  ctx.fillStyle = "#C9B396";
  ctx.fillText("SKOR", W - 22 - scoreWidth - 8, 22);

  drawSprite("coin", W - 22 - scoreWidth - 38, 15, 25, 26);

  ctx.restore();
}

function drawPopups() {
  ctx.save();
  ctx.font = "bold 22px " + FONT_TITLE;
  ctx.textAlign = "center";
  popups.forEach((p) => {
    ctx.fillStyle = p.color;
    ctx.shadowColor = "#000";
    ctx.shadowBlur = 4;
    ctx.fillText(p.text, p.x, p.y);
  });
  ctx.restore();
}

const pointerState = {
  x: -999,
  y: -999,
  down: false,
  downBtnId: null,
  clickBtnId: null,
  clickTimer: 0,
  pendingAction: null
};

const BUTTON_CLICK_ANIM_MS = 85;

function isPointInRect(px, py, x, y, w, h) {
  return px >= x && px <= x + w && py >= y && py <= y + h;
}

function getButtonAnimState(btnId, hitX, hitY, hitW, hitH) {
  const isPressed =
    pointerState.downBtnId === btnId ||
    (pointerState.clickBtnId === btnId && pointerState.clickTimer > 0);
  const isHovered = !isPressed && isPointInRect(pointerState.x, pointerState.y, hitX, hitY, hitW, hitH);
  return {
    isPressed,
    isHovered,
    scale: isPressed ? 0.94 : isHovered ? 1.03 : 1,
    offsetY: isPressed ? 3 : isHovered ? -1 : 0
  };
}

function registerUiButton(id, x, y, w, h, action) {
  uiButtons.push({ id, x, y, w, h, rawAction: action, action: () => runAction(action) });
}

function triggerUiButton(button) {
  if (!button || pointerState.pendingAction) return;
  pointerState.clickBtnId = button.id;
  pointerState.clickTimer = BUTTON_CLICK_ANIM_MS;
  pointerState.pendingAction = button.rawAction;
}

// Menggambar tombol dengan sprite asli (btnmulai.png / btnrestart.png) atau papan kayu senada
function drawMineButton(x, y, w, h, button) {
  const { text, spriteKey, variant = "gold", action } = button;
  const btnId = `${gameState}:${spriteKey || text}:${Math.round(x)}:${Math.round(y)}`;
  const { isPressed, isHovered, scale, offsetY } = getButtonAnimState(btnId, x, y, w, h);
  const cx = x + w / 2;
  const cy = y + h / 2;

  if (spriteKey && isSpriteReady(spriteKey)) {
    ctx.save();
    ctx.translate(cx, cy + offsetY);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);
    if (isHovered) {
      ctx.filter = "brightness(1.08)";
    } else if (isPressed) {
      ctx.filter = "brightness(0.9)";
    }
    drawSprite(spriteKey, x, y, w, h);
    ctx.restore();
    registerUiButton(btnId, x, y, w, h, action);
    return;
  }

  ctx.save();
  ctx.translate(cx, cy + offsetY);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);

  // Bayangan bawah papan tombol (mengecil saat ditekan)
  roundRect(x, y + (isPressed ? 1.5 : 4), w, h, 10);
  ctx.fillStyle = isPressed ? "rgba(0, 0, 0, 0.25)" : "rgba(0, 0, 0, 0.45)";
  ctx.fill();

  // Badan papan kayu tambang
  roundRect(x, y, w, h, 10);
  const plankGrad = ctx.createLinearGradient(0, y, 0, y + h);
  if (variant === "red") {
    plankGrad.addColorStop(0, "#A93326");
    plankGrad.addColorStop(0.8, "#7D2319");
    plankGrad.addColorStop(1, "#54160F");
  } else if (variant === "slate") {
    plankGrad.addColorStop(0, "#5B4634");
    plankGrad.addColorStop(0.8, "#3F2F22");
    plankGrad.addColorStop(1, "#2A1F16");
  } else {
    plankGrad.addColorStop(0, "#8B572A");
    plankGrad.addColorStop(0.8, "#673E1C");
    plankGrad.addColorStop(1, "#452810");
  }
  ctx.fillStyle = plankGrad;
  ctx.fill();

  // Efek kilau saat hover atau redup tipis saat ditekan
  if (isHovered || isPressed) {
    roundRect(x, y, w, h, 10);
    ctx.fillStyle = isPressed ? "rgba(0, 0, 0, 0.16)" : "rgba(255, 240, 200, 0.10)";
    ctx.fill();
  }

  ctx.lineWidth = 3;
  ctx.strokeStyle = "#221308";
  roundRect(x, y, w, h, 10);
  ctx.stroke();

  // Lis besi bagian bawah papan (menyerupai btnmulai.png & btnrestart.png)
  ctx.fillStyle = "#7E7872";
  ctx.fillRect(x + 4, y + h - 10, w - 8, 3);

  // Paku keling di 4 sudut tombol
  drawRivet(x + 11, y + 11, 3.5);
  drawRivet(x + w - 11, y + 11, 3.5);
  drawRivet(x + 11, y + h - 15, 3.5);
  drawRivet(x + w - 11, y + h - 15, 3.5);

  // Teks tombol bergaya tebal kontras
  ctx.font = "900 18px " + FONT_UI;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#140B05";
  ctx.strokeText(text, x + w / 2, y + h / 2 - 2);
  ctx.fillStyle = variant === "slate" ? "#F5EAD6" : "#FFD54F";
  ctx.fillText(text, x + w / 2, y + h / 2 - 2);

  ctx.restore();
  registerUiButton(btnId, x, y, w, h, action);
}

function getPrimaryAction() {
  if (gameState === STATE.START || gameState === STATE.WIN) return newGame;
  if (gameState === STATE.LEVEL_COMPLETE) return nextLevel;
  if (gameState === STATE.GAME_OVER) return retryLevel;
  return null;
}

function drawDisplayBoard(x, y, w, h) {
  if (!drawSprite("display", x, y, w, h)) {
    roundRect(x, y, w, h, 16);
    ctx.fillStyle = "#29190A";
    ctx.fill();
    ctx.strokeStyle = "#6E4526";
    ctx.lineWidth = 8;
    ctx.stroke();
  }
  // Mengembalikan area dalam papan gelap tempat teks & tombol aman ditempatkan
  return {
    left: x + w * 0.1,
    right: x + w * 0.9,
    top: y + h * 0.175,
    bottom: y + h * 0.9,
    width: w * 0.8,
    height: h * 0.725
  };
}

function drawHighScoreBadge() {
  ctx.save();
  const label = `🏆 High Score: ${highScore}`;
  ctx.font = "bold 16px " + FONT_UI;
  const textW = ctx.measureText(label).width;
  const x = 18;
  const y = 18;
  const w = Math.max(210, textW + 46);
  const h = 42;

  // Bayangan bawah
  roundRect(x, y + 3, w, h, 8);
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.fill();

  // Badan papan kayu gelap
  roundRect(x, y, w, h, 8);
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, "#3A2210");
  grad.addColorStop(1, "#241409");
  ctx.fillStyle = grad;
  ctx.fill();

  // Bingkai samping kayu lebih terang (menyerupai plakat kayu)
  ctx.fillStyle = "#6B4223";
  ctx.fillRect(x + 2, y + 2, 10, h - 4);
  ctx.fillRect(x + w - 12, y + 2, 10, h - 4);

  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#180C05";
  roundRect(x, y, w, h, 8);
  ctx.stroke();

  drawRivet(x + 7, y + h / 2, 2.3);
  drawRivet(x + w - 7, y + h / 2, 2.3);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#FFF4DD";
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.restore();
}

function drawStartOverlay() {
  ctx.fillStyle = "rgba(10, 7, 5, 0.25)";
  ctx.fillRect(0, 0, W, H);

  drawHighScoreBadge();

  ctx.save();
  // Logo judul.png di bagian atas
  const logoW = 410;
  const logoH = Math.round(logoW * (SPRITE_META.title.sh / SPRITE_META.title.sw)); // ~242px
  const logoX = W / 2 - logoW / 2;
  const logoY = 82;
  if (!drawSprite("title", logoX, logoY, logoW, logoH)) {
    ctx.fillStyle = "#FFD54F";
    ctx.font = "bold 42px " + FONT_TITLE;
    ctx.textAlign = "center";
    ctx.fillText("MINECART RUSH", W / 2, logoY + 120);
  }

  // Papan display.png di bawah logo untuk tombol Mulai & Level
  const boardW = 430;
  const boardH = 310;
  const boardX = W / 2 - boardW / 2;
  const boardY = 342;
  const inner = drawDisplayBoard(boardX, boardY, boardW, boardH);

  // Tombol MULAI menggunakan sprite btnmulai.png
  const startBtnW = 224;
  const startBtnH = Math.round(startBtnW * (SPRITE_META.btnStart.sh / SPRITE_META.btnStart.sw)); // ~109px
  const levelBtnW = 224;
  const levelBtnH = 66;
  const btnGap = 16;
  const totalBtnsH = startBtnH + btnGap + levelBtnH;
  const startBtnY = inner.top + (inner.height - totalBtnsH) / 2;

  drawMineButton(W / 2 - startBtnW / 2, startBtnY, startBtnW, startBtnH, {
    text: "MULAI!",
    spriteKey: "btnStart",
    action: newGame
  });

  // Tombol LEVEL papan kayu senada
  drawMineButton(W / 2 - levelBtnW / 2, startBtnY + startBtnH + btnGap, levelBtnW, levelBtnH, {
    text: "LEVEL",
    variant: "gold",
    action: openLevelSelect
  });

  ctx.restore();
}

function drawLevelCard(x, y, w, h, levelNum) {
  const lvl = LEVELS[levelNum];
  const difficulties = { 1: "Mudah", 2: "Sedang", 3: "Sulit" };

  ctx.save();
  // Bayangan bawah kartu
  roundRect(x, y + 5, w, h, 16);
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.fill();

  // Badan kartu emas/kayu tambang
  roundRect(x, y, w, h, 16);
  const cardGrad = ctx.createLinearGradient(0, y, 0, y + h);
  cardGrad.addColorStop(0, "#D9A83B");
  cardGrad.addColorStop(0.55, "#B98A28");
  cardGrad.addColorStop(1, "#8A6017");
  ctx.fillStyle = cardGrad;
  ctx.fill();

  ctx.lineWidth = 3;
  ctx.strokeStyle = "#2A1608";
  ctx.stroke();

  // Garis highlight bagian atas dalam kartu
  roundRect(x + 4, y + 4, w - 8, h - 8, 12);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(255, 240, 190, 0.35)";
  ctx.stroke();

  // Paku keling di 4 sudut kartu
  drawRivet(x + 12, y + 12, 3);
  drawRivet(x + w - 12, y + 12, 3);
  drawRivet(x + 12, y + h - 12, 3);
  drawRivet(x + w - 12, y + h - 12, 3);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Judul "LEVEL X"
  ctx.font = "900 20px " + FONT_UI;
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#231206";
  ctx.strokeText(`LEVEL ${levelNum}`, x + w / 2, y + h * 0.36);
  ctx.fillStyle = "#FFF5D6";
  ctx.fillText(`LEVEL ${levelNum}`, x + w / 2, y + h * 0.36);

  // Target jarak
  ctx.font = "bold 14px " + FONT_UI;
  ctx.fillStyle = "#2B1708";
  ctx.fillText(`Target ${lvl.target}m`, x + w / 2, y + h * 0.60);

  // Label tingkat kesulitan
  ctx.font = "bold 12px " + FONT_UI;
  ctx.fillStyle = "#4A2B0E";
  ctx.fillText(difficulties[levelNum] || "", x + w / 2, y + h * 0.77);

  if (levelNum > unlockedLevel) {
    roundRect(x, y, w, h, 16);
    ctx.fillStyle = "rgba(18, 12, 7, 0.68)";
    ctx.fill();

    const lockX = x + w / 2;
    const lockY = y + h * 0.48;
    ctx.beginPath();
    ctx.arc(lockX, lockY, 10, Math.PI, 0);
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#D8C9AE";
    ctx.stroke();
    roundRect(lockX - 14, lockY, 28, 22, 4);
    ctx.fillStyle = "#D8C9AE";
    ctx.fill();

    ctx.font = "bold 12px " + FONT_UI;
    ctx.fillStyle = "#FFF5D6";
    ctx.fillText("TERKUNCI", lockX, y + h * 0.88);
  } else {
    registerUiButton(`level:${levelNum}`, x, y, w, h, () => startFromLevel(levelNum));
  }

  ctx.restore();
}

function drawLevelSelectOverlay() {
  ctx.fillStyle = "rgba(10, 7, 5, 0.32)";
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  // Papan display.png besar di tengah layar untuk pemilihan level
  const boardW = 540;
  const boardH = 395;
  const boardX = W / 2 - boardW / 2;
  const boardY = 160;
  const inner = drawDisplayBoard(boardX, boardY, boardW, boardH);

  // Judul panel
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 28px " + FONT_TITLE;
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#120A04";
  ctx.strokeText("PILIH LEVEL", W / 2, inner.top + 26);
  ctx.fillStyle = "#FFD54F";
  ctx.fillText("PILIH LEVEL", W / 2, inner.top + 26);

  // 3 kartu level sejajar horizontal di dalam papan
  const levelKeys = [1, 2, 3];
  const cardGap = 14;
  const padX = 8;
  const cardW = Math.floor((inner.width - padX * 2 - cardGap * 2) / 3);
  const cardH = 172;
  const totalCardsW = cardW * 3 + cardGap * 2;
  const startX = W / 2 - totalCardsW / 2;
  const cardY = inner.top + 64;

  levelKeys.forEach((lvlNum, idx) => {
    const cx = startX + idx * (cardW + cardGap);
    drawLevelCard(cx, cardY, cardW, cardH, lvlNum);
  });

  ctx.font = "bold 13px " + FONT_UI;
  ctx.textAlign = "center";
  ctx.fillStyle = "#F5EAD6";
  ctx.fillText(
    unlockedLevel === 0 ? "Mainkan dulu untuk membuka level" : "Pilih level yang sudah terbuka",
    W / 2,
    inner.bottom - 10
  );

  // Tombol KEMBALI di bawah papan
  const backBtnW = 220;
  const backBtnH = 62;
  drawMineButton(W / 2 - backBtnW / 2, boardY + boardH + 34, backBtnW, backBtnH, {
    text: "KEMBALI",
    variant: "gold",
    action: goToMenu
  });

  ctx.restore();
}

function drawGameOverOverlay() {
  ctx.fillStyle = "rgba(12, 6, 5, 0.72)";
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  // Header gameover.png ("KECELAKAAN!") di bagian atas
  const goW = 415;
  const goH = Math.round(goW * (SPRITE_META.gameover.sh / SPRITE_META.gameover.sw)); // ~256px
  if (!drawSprite("gameover", W / 2 - goW / 2, 42, goW, goH)) {
    ctx.fillStyle = "#EF473A";
    ctx.font = "bold 40px " + FONT_TITLE;
    ctx.textAlign = "center";
    ctx.fillText("KECELAKAAN!", W / 2, 175);
  }

  // Papan display.png untuk statistik & tombol aksi
  const boardW = 472;
  const boardH = 398;
  const inner = drawDisplayBoard(W / 2 - boardW / 2, 294, boardW, boardH);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#F5EAD6";
  ctx.font = "bold 16px " + FONT_UI;
  ctx.fillText(`Jarak Level Ini: ${Math.floor(distance)}m`, W / 2, inner.top + 24);
  ctx.fillText(`Total Emas: ${goldCollected}   |   Skor: ${score}`, W / 2, inner.top + 50);

  ctx.fillStyle = "#FFD54F";
  ctx.font = "bold 15px " + FONT_UI;
  ctx.fillText(`🏆 High Score: ${highScore}`, W / 2, inner.top + 78);

  // Tombol ULANG LEVEL menggunakan sprite btnrestart.png
  const restartW = 192;
  const restartH = Math.round(restartW * (SPRITE_META.btnRestart.sh / SPRITE_META.btnRestart.sw)); // ~98px
  const restartY = inner.top + 102;
  drawMineButton(W / 2 - restartW / 2, restartY, restartW, restartH, {
    text: "ULANG LEVEL",
    spriteKey: "btnRestart",
    variant: "red",
    action: retryLevel
  });

  // Tombol MENU UTAMA papan kayu senada
  const menuW = 192;
  const menuH = 54;
  drawMineButton(W / 2 - menuW / 2, restartY + restartH + 10, menuW, menuH, {
    text: "MENU UTAMA",
    variant: "slate",
    action: goToMenu
  });

  ctx.restore();
}

function drawBoardModal(title, titleColor, lines, buttons) {
  ctx.fillStyle = "rgba(10, 7, 5, 0.72)";
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  const boardW = 484;
  const boardH = buttons.length >= 3 ? 470 : 410;
  const boardY = H / 2 - boardH / 2 - 10;
  const inner = drawDisplayBoard(W / 2 - boardW / 2, boardY, boardW, boardH);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Judul modal
  ctx.font = "bold 32px " + FONT_TITLE;
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#120A04";
  ctx.strokeText(title, W / 2, inner.top + 30);
  ctx.fillStyle = titleColor;
  ctx.fillText(title, W / 2, inner.top + 30);

  // Baris statistik
  ctx.font = "bold 15px " + FONT_UI;
  lines.forEach((line, idx) => {
    ctx.fillStyle = idx === lines.length - 1 && line.includes("High") ? "#FFD54F" : "#F5EAD6";
    ctx.fillText(line, W / 2, inner.top + 72 + idx * 24);
  });

  // Susun tombol dari bawah area dalam papan ke atas agar proporsional
  let cursorY = inner.bottom - 10;
  for (let i = buttons.length - 1; i >= 0; i--) {
    const btn = buttons[i];
    const bw = btn.spriteKey ? 184 : 216;
    const bh = btn.spriteKey
      ? Math.round(bw * (SPRITE_META.btnRestart.sh / SPRITE_META.btnRestart.sw))
      : 52;
    cursorY -= bh;
    drawMineButton(W / 2 - bw / 2, cursorY, bw, bh, btn);
    cursorY -= 10;
  }

  ctx.restore();
}

function drawCornerPlaque(x, y, w, h, label, activeAlert, action) {
  const pad = 8;
  const btnId = `corner:${Math.round(x)}:${Math.round(y)}`;
  const { isPressed, isHovered, scale, offsetY } = getButtonAnimState(btnId, x - pad, y - pad, w + pad * 2, h + pad * 2);
  const cx = x + w / 2;
  const cy = y + h / 2;

  ctx.save();
  ctx.translate(cx, cy + offsetY);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);

  roundRect(x, y, w, h, 7);
  ctx.fillStyle = activeAlert ? "rgba(184, 37, 24, 0.92)" : "rgba(38, 23, 13, 0.9)";
  ctx.fill();

  if (isHovered || isPressed) {
    roundRect(x, y, w, h, 7);
    ctx.fillStyle = isPressed ? "rgba(0, 0, 0, 0.2)" : "rgba(255, 240, 200, 0.1)";
    ctx.fill();
  }

  ctx.strokeStyle = isHovered ? "#D9C7B0" : "#8C8782";
  ctx.lineWidth = 1.8;
  roundRect(x, y, w, h, 7);
  ctx.stroke();

  drawRivet(x + 8, y + h / 2, 2.4);
  drawRivet(x + w - 8, y + h / 2, 2.4);

  ctx.fillStyle = "#F5EAD6";
  ctx.font = "bold 13px " + FONT_UI;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + w / 2, y + h / 2);
  ctx.restore();

  // Area sentuh diperluas sedikit agar nyaman ditekan di layar HP
  registerUiButton(btnId, x - pad, y - pad, w + pad * 2, h + pad * 2, action);
}

function drawMuteBtn() {
  drawCornerPlaque(W - 136, H - 48, 122, 36, muted ? "🔇 Suara OFF" : "🔊 Suara ON", muted, toggleMute);
}

function drawPauseBtn() {
  drawCornerPlaque(14, H - 48, 110, 36, "⏸ Pause", false, pauseGame);
}

function draw() {
  uiButtons = [];
  const inMenu = isMenuState(gameState);
  drawBackground(!inMenu);

  if (!inMenu) {
    drawSparks();
    drawItems();
    drawPlayer();
  }
  drawCaveLighting();

  if ([STATE.PLAYING, STATE.PAUSED, STATE.LEVEL_COMPLETE, STATE.GAME_OVER, STATE.WIN].includes(gameState)) {
    if (debugHitbox) drawHitboxes();
    drawHUD();
    drawPopups();
  }

  if (gameState === STATE.START) {
    drawStartOverlay();
  } else if (gameState === STATE.LEVEL_SELECT) {
    drawLevelSelectOverlay();
  } else if (gameState === STATE.PAUSED) {
    drawBoardModal(
      "PAUSE",
      "#FFD54F",
      [
        `${LEVELS[currentLevel].name}`,
        `Jarak: ${Math.floor(distance)} / ${LEVELS[currentLevel].target}m   |   Skor: ${score}`
      ],
      [
        { text: "ULANG LEVEL", spriteKey: "btnRestart", variant: "red", action: retryLevel },
        { text: "LANJUT", variant: "gold", action: resumeGame },
        { text: "MENU UTAMA", variant: "slate", action: goToMenu }
      ]
    );
  } else if (gameState === STATE.LEVEL_COMPLETE) {
    drawBoardModal(
      `LEVEL ${currentLevel} SELESAI`,
      "#FFD54F",
      [
        `Jarak Level Ini: ${Math.floor(distance)}m`,
        `Total Emas: ${goldCollected}   |   Skor: ${score}`
      ],
      [
        { text: "LEVEL BERIKUTNYA", variant: "gold", action: nextLevel },
        { text: "MENU UTAMA", variant: "slate", action: goToMenu }
      ]
    );
  } else if (gameState === STATE.GAME_OVER) {
    drawGameOverOverlay();
  } else if (gameState === STATE.WIN) {
    drawBoardModal(
      "TAMAT!",
      "#FFE047",
      [
        `Total Jarak Tambang: ${Math.floor(totalDistance)}m`,
        `Total Emas: ${goldCollected}   |   Skor: ${score}`,
        `🏆 High Score: ${highScore}`
      ],
      [
        { text: "MAIN LAGI", variant: "gold", action: newGame },
        { text: "MENU UTAMA", variant: "slate", action: goToMenu }
      ]
    );
  }

  drawMuteBtn();
  if (gameState === STATE.PLAYING) drawPauseBtn();
}

function gameLoop(timestamp) {
  if (lastTime === null) lastTime = timestamp;
  const delta = Math.min(timestamp - lastTime, 250);
  lastTime = timestamp;
  accumulator += delta;

  if (pointerState.clickTimer > 0) {
    pointerState.clickTimer = Math.max(0, pointerState.clickTimer - delta);
    if (pointerState.clickTimer === 0) {
      pointerState.clickBtnId = null;
      if (pointerState.pendingAction) {
        const actionToRun = pointerState.pendingAction;
        pointerState.pendingAction = null;
        runAction(actionToRun);
      }
    }
  }

  while (accumulator >= TICK_MS) {
    if (gameState === STATE.PLAYING) update();
    accumulator -= TICK_MS;
  }

  draw();
  requestAnimationFrame(gameLoop);
}

function moveLane(direction) {
  const nextLane = currentLane + direction;
  if (nextLane >= 0 && nextLane < LANES.length) currentLane = nextLane;
}

window.addEventListener("keydown", (e) => {
  getAudio();
  const key = e.key.toLowerCase();
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key) || e.code === "Space") {
    e.preventDefault();
  }

  if (gameState === STATE.LEVEL_SELECT && !e.repeat) {
    if (e.key === "Escape" || e.key === "Backspace" || key === "q") {
      runAction(goToMenu);
      return;
    }
  }

  if ([STATE.START, STATE.LEVEL_SELECT].includes(gameState) && !e.repeat && /^[1-3]$/.test(e.key)) {
    const level = Number(e.key);
    if (level <= unlockedLevel) runAction(() => startFromLevel(level));
    return;
  }

  if (gameState === STATE.PLAYING && !e.repeat) {
    if (e.key === "ArrowLeft" || key === "a") {
      moveLane(-1);
    } else if (e.key === "ArrowRight" || key === "d") {
      moveLane(1);
    }
  }
  if (!e.repeat && (key === "p" || e.key === "Escape")) {
    if (gameState === STATE.PLAYING) runAction(pauseGame);
    else if (gameState === STATE.PAUSED) runAction(resumeGame);
  }
  if (gameState === STATE.PAUSED && !e.repeat) {
    if (key === "r") runAction(retryLevel);
    if (key === "q") runAction(goToMenu);
  }
  if ((e.key === "Enter" || e.code === "Space") && !e.repeat) {
    const action = getPrimaryAction();
    if (action) runAction(action);
    else if (e.key === "Enter" && gameState === STATE.PAUSED) runAction(resumeGame);
  }
  if (key === "r" && gameState === STATE.GAME_OVER && !e.repeat) runAction(retryLevel);
  if (key === "q" && [STATE.LEVEL_COMPLETE, STATE.GAME_OVER, STATE.WIN].includes(gameState)) runAction(goToMenu);
  if (key === "m") toggleMute();
  if (key === "h" && !e.repeat) debugHitbox = !debugHitbox;
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && gameState === STATE.PLAYING) pauseGame();
});

window.addEventListener("blur", () => {
  if (gameState === STATE.PLAYING) pauseGame();
});

function getCanvasCoords(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left) * (W / rect.width),
    y: (clientY - rect.top) * (H / rect.height)
  };
}

function findUiButton(x, y) {
  for (const button of uiButtons) {
    if (x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h) {
      return button;
    }
  }
  return null;
}

function handlePointer(x, y) {
  const button = findUiButton(x, y);
  if (button) {
    triggerUiButton(button);
    return;
  }

  if (gameState === STATE.PLAYING) {
    moveLane(x < W / 2 ? -1 : 1);
  }
}

canvas.addEventListener("mousemove", (e) => {
  const { x, y } = getCanvasCoords(e.clientX, e.clientY);
  pointerState.x = x;
  pointerState.y = y;
  canvas.style.cursor = findUiButton(x, y) ? "pointer" : "default";
});

canvas.addEventListener("mouseleave", () => {
  pointerState.x = -999;
  pointerState.y = -999;
});

canvas.addEventListener("mousedown", (e) => {
  if (e.button !== 0) return;
  const { x, y } = getCanvasCoords(e.clientX, e.clientY);
  pointerState.x = x;
  pointerState.y = y;

  const button = findUiButton(x, y);
  if (button) {
    pointerState.down = true;
    pointerState.downBtnId = button.id;
  } else if (gameState === STATE.PLAYING) {
    moveLane(x < W / 2 ? -1 : 1);
  }
  getAudio();
});

window.addEventListener("mouseup", (e) => {
  if (!pointerState.down) return;
  const pressedId = pointerState.downBtnId;
  pointerState.down = false;
  pointerState.downBtnId = null;

  if (e.button !== 0 || !pressedId) return;
  const { x, y } = getCanvasCoords(e.clientX, e.clientY);
  const button = findUiButton(x, y);
  if (button && button.id === pressedId) {
    triggerUiButton(button);
  }
});

// Dukungan layar sentuh HP: mendukung Geser (Swipe kiri/kanan) MAUPUN Tap sisi layar
const SWIPE_THRESHOLD = 32;
const touchState = {
  active: false,
  startX: 0,
  startY: 0,
  swiped: false
};

canvas.addEventListener("touchstart", (e) => {
  e.preventDefault();
  getAudio(); // Aktifkan audio pada interaksi sentuhan pertama di browser HP
  const touch = e.changedTouches[0];
  const { x, y } = getCanvasCoords(touch.clientX, touch.clientY);
  touchState.active = true;
  touchState.startX = x;
  touchState.startY = y;
  touchState.swiped = false;

  const btnAtStart = findUiButton(x, y);
  if (btnAtStart) {
    pointerState.down = true;
    pointerState.downBtnId = btnAtStart.id;
  }
}, { passive: false });

canvas.addEventListener("touchmove", (e) => {
  e.preventDefault();
  if (!touchState.active || touchState.swiped || gameState !== STATE.PLAYING) return;

  const touch = e.changedTouches[0];
  const { x, y } = getCanvasCoords(touch.clientX, touch.clientY);
  const dx = x - touchState.startX;
  const dy = y - touchState.startY;

  if (Math.abs(dx) >= SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
    moveLane(dx > 0 ? 1 : -1);
    touchState.swiped = true;
    pointerState.down = false;
    pointerState.downBtnId = null;
  }
}, { passive: false });

canvas.addEventListener("touchend", (e) => {
  e.preventDefault();
  pointerState.down = false;
  pointerState.downBtnId = null;
  if (!touchState.active) return;

  const touch = e.changedTouches[0];
  const { x, y } = getCanvasCoords(touch.clientX, touch.clientY);

  if (!touchState.swiped) {
    // Jika bukan swipe (hanya tap), cek tombol UI atau tap sisi kiri/kanan layar
    const btnAtStart = findUiButton(touchState.startX, touchState.startY);
    if (btnAtStart) {
      triggerUiButton(btnAtStart);
    } else {
      handlePointer(x, y);
    }
  }

  touchState.active = false;
  touchState.swiped = false;
}, { passive: false });

canvas.addEventListener("touchcancel", () => {
  pointerState.down = false;
  pointerState.downBtnId = null;
  touchState.active = false;
  touchState.swiped = false;
});

startMenuBgm();
gameLoop();
