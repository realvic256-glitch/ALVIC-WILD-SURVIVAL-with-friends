const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const GROUND = 400, END = 2900;

// water: [start, end]; animals: [type, x]; food: x positions
const LEVELS = [
  { name: "Pine Forest", sky: ["#6fa8c9", "#d9e8dc"], land: "#4b5d34", water: [[1300, 1550]],
    animals: [["wolf", 700], ["wolf", 1800], ["bear", 2450]], food: [450, 1100, 2100] },
  { name: "Crocodile River", sky: ["#8a9a6b", "#d8cfa0"], land: "#5c5030", water: [[500, 950], [1300, 1900], [2250, 2600]],
    animals: [["croc", 700], ["wolf", 1100], ["croc", 1500], ["croc", 1750], ["croc", 2400]], food: [300, 1150, 2050] },
  { name: "Frozen Peaks", sky: ["#4d6278", "#c5d3df"], land: "#dfe7ec", water: [[1000, 1300], [2000, 2200]], cold: true,
    animals: [["wolf", 600], ["wolf", 800], ["bear", 1600], ["croc", 2100], ["boss", 2450]], food: [350, 900, 1450, 2300] }
];
LEVELS.push({ name: "Lion Savanna", sky: ["#e08a4a", "#f7dc9a"], land: "#a8843c", water: [[1350, 1550]],
  animals: [["lion", 650], ["rhino", 1100], ["croc", 1450], ["lion", 1950], ["rhino", 2350], ["lion", 2550]], food: [300, 950, 1700, 2150] });
const TYPES = {
  wolf: { hp: 40, speed: 2.6, damage: 10, reach: 170, windup: 22, dash: 9, leap: -7, w: 60, h: 36, color: "#8fa3bd", sight: 320 },
  bear: { hp: 130, speed: 1.6, damage: 25, reach: 130, windup: 36, dash: 6, leap: 0, w: 90, h: 60, color: "#b0703c", sight: 280 },
  croc: { hp: 70, speed: 1.8, damage: 20, reach: 140, windup: 30, dash: 10, leap: 0, w: 95, h: 22, color: "#69b33c", sight: 260 }
};
TYPES.boss = { hp: 450, speed: 1.5, damage: 35, reach: 190, windup: 40, dash: 7, leap: -6, w: 140, h: 95, color: "#7a3030", sight: 420 };
TYPES.lion = { hp: 90, speed: 2.4, damage: 22, reach: 190, windup: 26, dash: 9, leap: -8, w: 80, h: 48, color: "#e0a13a", sight: 340 };
TYPES.rhino = { hp: 160, speed: 1.3, damage: 28, reach: 240, windup: 45, dash: 9, leap: 0, w: 110, h: 62, color: "#9a9aa6", sight: 300 };
const WEAPONS = {
  KeyJ: { name: "knife", damage: 14, range: 55, wait: 18, cost: 8 },
  KeyK: { name: "spear", damage: 28, range: 110, wait: 40, cost: 18 },
  KeyL: { name: "bow", damage: 22, wait: 35, cost: 12 }
};

const keys = {};
let audio, muted = false, freed = 0, cages = [], night = 0;

function sfx(freq, dur, type = "square", vol = 0.08, end = freq / 2) {
  if (!audio || muted) return;
  const t = audio.currentTime, g = audio.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  g.connect(audio.destination);
  let src;
  if (type === "noise") {
    const buf = audio.createBuffer(1, audio.sampleRate * dur, audio.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    src = audio.createBufferSource(); src.buffer = buf;
    const f = audio.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = freq;
    src.connect(f); f.connect(g);
  } else {
    src = audio.createOscillator(); src.type = type;
    src.frequency.setValueAtTime(freq, t); src.frequency.exponentialRampToValueAtTime(end, t + dur);
    src.connect(g);
  }
  src.start(t); src.stop(t + dur);
}
const SKILLS = ["Gun", "20 arrows", "Fast runner", "Easy dodge", "Great swimmer", "Self-healing", "Extra tough"];
const CAGES = [[900, 2200], [1050, 2100], [500, 1750], [800, 2150]];
let save = { unlocked: 0, stars: [0, 0, 0, 0] }, stuff = [], stars = 0;
try { save = JSON.parse(localStorage.getItem("alvicSave")) || save; } catch (e) {}
let p, level = 0, L, animals, food, arrows, cameraX, state, tick = 0;

function load(n) {
  level = n; L = LEVELS[n];
  p = { x: 60, y: GROUND - 80, vy: 0, face: 1, health: 100, stamina: 100, hunger: 100, air: 100,
        meat: 1, arrows: 10, ammo: 12, wait: 0, swing: 0, weapon: "knife", roll: 0, safe: 60, ground: true, step: 0 };
  animals = L.animals.map(([type, x]) => ({ ...TYPES[type], type: type === "boss" ? "bear" : type, boss: type === "boss", x, home: x, max: TYPES[type].hp, dir: -1, wait: 60, flash: 0, mode: "walk", time: 0, lift: 0, vy: 0, angry: 0, hit: false }));
  food = L.food.map(x => ({ x, taken: false }));
  arrows = []; cameraX = 0; state = "play";
  tick = 0; freed = 0; night = 0;
  cages = CAGES[n].map(x => ({ x, open: false }));
  p.wood = p.stone = p.torch = 0;
  p.trail = []; p.followers = []; p.talk = null;
  stuff = [250, 750, 1000, 1700, 2250, 2450].map((x, i) => ({ x, kind: i % 2 ? "stone" : "wood", taken: false }))
    .filter(r => !inWater(r.x));
  if (hero === 1) p.arrows = 20;
}

const inWater = x => L.water.some(([a, b]) => x > a && x < b);

function press(code) {
  if (!audio && typeof AudioContext !== "undefined") audio = new AudioContext();
  if (code === "KeyM") { muted = !muted; if (muted && typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); }
  if (state === "start") { state = "pick"; return; }
  if (state === "levels") {
    const n = Number(code.replace("Digit", "")) - 1;
    if (LEVELS[n] && n <= save.unlocked) { load(n); }
    if (code === "KeyC") state = "pick";
    return;
  }
  if (code === "KeyP") {
    if (state === "play") state = "paused";
    else if (state === "paused") state = "play";
    else if (state !== "pick") state = "levels";
    return;
  }
  if (state === "paused") { if (code === "KeyC") state = "levels"; return; }
  if (state === "play" && code === "KeyF" && p.wood && p.stone) { p.wood--; p.stone--; p.arrows += 5; sfx(700, 0.2, "triangle", 0.1, 900); }
  if (state === "play" && code === "KeyT" && p.wood >= 2 && !p.torch) { p.wood -= 2; p.torch = 1800; sfx(900, 0.5, "noise", 0.2); }
  if (state === "pick") {
    const n = Number(code.replace("Digit", "")) - 1;
    if (HEROES[n]) {
      hero = n; load(0); state = "levels";
      const gun = document.querySelector?.('[data-key="KeyG"]');
      if (gun) gun.hidden = hero !== 0;
    }
    return;
  }
  if (state !== "play") {
    if (code === "KeyC") state = "pick";
    if (code === "KeyR") load(state === "won" ? (level + 1) % LEVELS.length : level);
    return;
  }
  keys[code] = true;
  if (code === "KeyE" && p.meat > 0 && p.hunger < 100) {
    p.meat--; p.hunger = Math.min(100, p.hunger + 35); p.health = Math.min(100, p.health + 15);
  }
  if (code === "KeyI" && p.roll <= 0 && p.stamina >= (hero === 3 ? 10 : 25)) { p.roll = 18; p.safe = 24; p.stamina -= hero === 3 ? 10 : 25; }
  if (code === "KeyG" && hero === 0 && p.wait <= 0 && p.ammo > 0) {
    p.ammo--; sfx(1800, 0.2, "noise", 0.3); p.wait = 24; p.swing = 10; p.weapon = "gun";
    const y = p.y + 42;
    // aim at the closest animal in front, so low crocs can be hit too
    const t = animals.filter(a => a.hp > 0 && (a.x - p.x) * p.face > 0 && Math.abs(a.x - p.x) < 450)
      .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
    const vy = t ? (ay(t) + t.h / 2 - y) / Math.max(1, Math.abs(t.x - p.x) / 18) : 0;
    arrows.push({ x: p.x, y, vx: p.face * 18, vy, damage: 45, bullet: true, life: 35 });
  }
  const w = WEAPONS[code];
  if (!w || p.wait > 0 || p.stamina < w.cost || (w.name === "bow" && p.arrows < 1)) return;
  sfx(w.name === "bow" ? 600 : 300, 0.1, "triangle", 0.1); p.wait = w.wait; p.stamina -= w.cost; p.swing = 10; p.weapon = w.name;
  if (w.name === "bow") {
    p.arrows--;
    arrows.push({ x: p.x, y: p.y + 30, vx: p.face * 13, vy: -1.5, damage: w.damage });
  } else {
    const a = animals.find(a => {
      const gap = (a.x - p.x) * p.face;
      return a.hp > 0 && gap > -20 && gap < w.range + a.w / 2 && p.y + 80 > ay(a) - 10;
    });
    if (a) hurt(a, w.damage);
  }
}

const ay = a => (a.type === "croc" && inWater(a.x) ? GROUND - 8 : GROUND - a.h) + a.lift;

function hurt(a, damage) {
  a.hp -= damage; a.flash = 8; a.x += p.face * (a.type === "bear" ? 8 : 30);
  if (a.hp <= 0) { p.meat++; return; }
  a.angry = 300;
  a.wait = Math.min(a.wait, 15);
  if (a.type === "wolf") { a.mode = "walk"; a.lift = 0; } // a hit interrupts a wolf, not a bear or croc
}

function damagePlayer(n) {
  if (p.safe > 0) return;
  p.health -= hero === 6 ? n * 0.55 : n;
  sfx(180, 0.25, "sawtooth", 0.12, 60); p.safe = 60;
}

function update() {
  if (state === "paused") return;
  tick++;
  if (state !== "play") return;
  if (p.torch) p.torch--;
  if (p.talk) p.talk.time--;
  stuff.forEach(r => { if (!r.taken && Math.abs(r.x - p.x) < 30 && p.y + 80 >= GROUND - 10) { r.taken = true; p[r.kind]++; sfx(500, 0.1, "triangle", 0.1); } });
  if (level === 1 && tick % 12 === 0) sfx(3000, 0.25, "noise", 0.03);
  if (level === 2 && !p.torch) p.health -= 0.006; // snowstorm chill
  const wet = inWater(p.x) && p.y + 80 > GROUND;
  night = Math.max(0, -Math.cos(tick / 3600 * Math.PI * 2)); // one day = 60 seconds
  if (wet && !p.wasWet) sfx(900, 0.35, "noise", 0.25);
  p.wasWet = wet;
  if (Math.abs(p.x - (END - 195)) < 350 && Math.random() < 0.08) sfx(2500, 0.04, "noise", 0.08);
  cages.forEach((c, i) => {
    if (!c.open && !c.called && Math.abs(c.x - p.x) < 300) {
      c.called = true;
      say(LINES[(level * 2 + i) % 4][0], HEROES.filter((h, n) => n !== hero)[(level * 2 + i) % 6]);
    }
  });
  cages.forEach(c => {
    if (!c.open && Math.abs(c.x - p.x) < 35 && p.y + 80 >= GROUND - 10) {
      c.open = true; freed++; p.followers.push((level * 2 + cages.indexOf(c)) % 6);
      p.talk = { n: p.followers.length - 1, line: (level * 2 + cages.indexOf(c)) % 4, time: 260 };
      const friend = HEROES.filter((h, i) => i !== hero)[p.followers[p.followers.length - 1]];
      say(LINES[p.talk.line][1], friend);
      say(LINES[p.talk.line][2], HEROES[hero]); sfx(440, 0.4, "triangle", 0.15, 880);
    }
  });
  const move = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
  const running = keys.ShiftLeft && move && p.stamina > 1 && !wet;
  let speed = wet ? (hero === 4 ? 3.4 : 1.8) : running ? (hero === 2 ? 6.8 : 5.2) : 3;
  if (p.hunger <= 0) speed *= 0.6;
  if (move) { p.face = move; p.step += speed * 0.06; }
  p.x = Math.max(20, Math.min(END + 50, p.x + (p.roll > 0 ? p.face * 7 : move * speed)));
  p.stamina = Math.max(0, Math.min(100, p.stamina + (running ? -0.5 : p.hunger > 0 ? 0.35 : 0.1)));

  const jump = keys.Space || keys.ArrowUp || keys.KeyW;
  if (wet) {
    p.vy = Math.max(-3, Math.min(1.5, p.vy + (jump ? -0.5 : 0.15)));
  } else {
    if (jump && p.ground && p.stamina >= 10) { p.vy = -11; p.stamina -= 10; }
    p.vy += 0.55;
  }
  p.y += p.vy;
  // you can climb out from the surface onto the bank
  const floor = inWater(p.x) ? 500 - 80 : GROUND - 80;
  p.ground = p.y >= floor || (!inWater(p.x) && p.y >= GROUND - 85);
  if (p.y >= floor) { p.y = floor; p.vy = 0; }

  const under = wet && p.y + 8 > GROUND;
  p.air = Math.max(0, Math.min(100, p.air + (under ? (hero === 4 ? -0.1 : -0.35) : 2)));
  if (!p.air) p.health -= 0.3;
  p.hunger = Math.max(0, p.hunger - (L.cold ? 0.03 : 0.018));
  if (!p.hunger) p.health -= 0.03;
  if (hero === 5 && p.health > 0) p.health = Math.min(100, p.health + 0.025);
  if (L.cold && wet) p.health -= 0.06;

  food.forEach(f => {
    if (!f.taken && Math.abs(f.x - p.x) < 30 && p.y + 80 >= GROUND - 10) { f.taken = true; p.meat++; p.arrows += 3; if (hero === 0) p.ammo += 4; }
  });

  const last = p.trail[0];
  if (!last || Math.abs(last.x - p.x) > 0.5 || Math.abs(last.y - p.y) > 0.5) {
    p.trail.unshift({ x: p.x, y: p.y, face: p.face, step: p.step });
    if (p.trail.length > 60) p.trail.pop();
  }
  animals.forEach(a => {
    if (a.hp <= 0) return;
    const d = p.x - a.x, far = Math.abs(d);
    if (a.wait > 0) a.wait--;
    if (a.flash > 0) a.flash--;
    if (a.angry > 0) a.angry--;
    const rage = a.angry > 0 || a.hp < a.max / 2;
    const chasing = a.angry > 0 || (far < a.sight * (a.type === "wolf" ? 1 + night * 0.6 : 1) && (a.type !== "croc" || Math.abs(p.x - a.home) < 300));
    // land animals never enter water
    const step = v => { if (a.type === "croc" || !inWater(a.x + Math.sign(v) * a.w / 2)) a.x += v; };

    if (a.mode === "windup") {          // warning: crouch or rear up
      if (--a.time <= 0) { a.mode = "attack"; a.time = 22; a.vy = a.leap; a.hit = false; }
    } else if (a.mode === "attack") {   // pounce, swipe or snap
      a.time--;
      step(a.dir * a.dash);
      a.vy += 0.6;
      a.lift = Math.min(0, a.lift + a.vy);
      if (!a.hit && p.safe <= 0 && far < a.w / 2 + 20 && p.y + 80 > ay(a) && p.y < ay(a) + a.h) {
        a.hit = true;
        damagePlayer(a.damage);
        p.x += a.dir * (a.type === "bear" ? 90 : 40); // knocked back
        p.vy = -5;
      }
      if (a.time <= 0) { a.mode = "walk"; a.lift = 0; a.wait = rage ? 35 : 75; }
    } else {
      if (chasing) a.dir = Math.sign(d) || 1;
      else if (Math.abs(a.x - a.home) > 100) a.dir = Math.sign(a.home - a.x);
      let v = a.speed * (a.type === "wolf" ? 1 + night * 0.25 : 1) * (chasing ? (rage ? 1.3 : 1) : 0.4);
      if (a.type === "croc") v *= inWater(a.x) ? 1.3 : 0.6;
      if (!chasing || far > a.w / 2 + 25) step(a.dir * v);
      if (chasing && far < a.reach && a.wait <= 0) { a.mode = "windup"; a.time = a.windup; sfx(a.boss ? 90 : a.type === "wolf" ? 320 : 140, 0.5, "sawtooth", 0.1); }
    }
  });

  arrows.forEach(r => {
    r.x += r.vx; r.y += r.vy; if (!r.bullet) r.vy += 0.18;
    else if (--r.life <= 0) r.done = true;
    const a = animals.find(a => a.hp > 0 && Math.abs(a.x - r.x) < a.w / 2 && r.y > ay(a) - 8 && r.y < ay(a) + a.h);
    if (a) { hurt(a, r.damage); r.done = true; }
    if (r.y > GROUND) r.done = true;
  });
  arrows = arrows.filter(r => !r.done);

  ["wait", "swing", "roll", "safe"].forEach(k => { if (p[k] > 0) p[k]--; });
  cameraX = Math.max(0, Math.min(END + 100 - 900, p.x - 350));
  if (p.health <= 0) state = "dead";
  else if (p.x >= END - 190 && freed === 2 && !animals.some(a => a.boss && a.hp > 0)) {
    state = "won";
    stars = 1 + (p.health >= 60) + (tick < 5400); // finish, healthy, under 90 seconds
    save.stars[level] = Math.max(save.stars[level] || 0, stars);
    save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length - 1, level + 1));
    try { localStorage.setItem("alvicSave", JSON.stringify(save)); } catch (e) {}
  }
}

function box(color, x, y, w, h) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
function line(color, width, ...pts) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
}
function oval(color, x, y, rx, ry) { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill(); }

function shape(color, ...pts) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.fill();
}
function fade(x0, y0, y1, a, b) {
  const g = ctx.createLinearGradient(x0, y0, x0, y1);
  g.addColorStop(0, a); g.addColorStop(1, b);
  return g;
}
function pine(x, h, color) {
  box("#3b2a1e", x - 3, GROUND - 20, 6, 20);
  [0, 1, 2].forEach(k => {
    const top = GROUND - h + k * h * 0.24, half = h * (0.14 + k * 0.05);
    shape(color, x, top, x + half, top + h * 0.38, x - half, top + h * 0.38);
    if (L.cold) shape("#eef4f8", x, top, x + half * 0.4, top + h * 0.15, x - half * 0.4, top + h * 0.15);
  });
}

function drawScene() {
  box(fade(0, 0, GROUND, L.sky[0], L.sky[1]), 0, 0, 900, 500);
  oval("rgba(255,244,200,0.25)", 720, 85, 55, 55); oval("#fff3c4", 720, 85, 28, 28);
  for (let i = 0; i < 9; i++) { // drifting clouds
    const x = (i * 260 + tick * 0.15 - cameraX * 0.1 + 2400) % 1300 - 150, y = 50 + (i * 53) % 90;
    [[0, 0, 45], [35, -8, 38], [70, 3, 40]].forEach(([dx, dy, r]) => oval("rgba(255,255,255,0.45)", x + dx, y + dy, r, r * 0.4));
  }
  for (let i = 0; i < 8; i++) { // hazy mountains with snow caps
    const x = i * 270 - cameraX * 0.12, top = 140 + (i * 67) % 90;
    shape(fade(0, top, GROUND, "#5f7488", "#a9bcc4"), x - 220, GROUND, x, top, x + 220, GROUND);
    shape("#eef3f6", x, top, x + 40, top + 45, x + 15, top + 36, x, top + 52, x - 18, top + 36, x - 40, top + 45);
  }
  for (let i = 0; i < 40; i++) pine(i * 70 - cameraX * 0.3, 110 + (i * 37) % 50, "#587668");
  for (let i = 0; i < 30; i++) pine(i * 137 + (i * 53) % 60 - cameraX * 0.65, 150 + (i * 41) % 80, "#294a38");
  box(fade(0, GROUND, 500, L.land, "#2a2117"), 0, GROUND, 900, 100);
  for (let i = 0; i < 300; i++) { // grass and pebbles
    const x = i * 11 - cameraX;
    if (x < -10 || x > 910) continue;
    line(L.cold ? "#fff" : "#71893f", 1.5, x - 3, GROUND - 5 - i % 5, x, GROUND + 2, x + 4, GROUND - 4 - i % 7);
    if (i % 3 === 0) oval("rgba(150,140,125,0.6)", x, GROUND + 18 + (i * 29) % 70, 3 + i % 5, 3);
  }
  L.water.forEach(([a, b]) => box(fade(0, GROUND, 500, "#4f9ab5", "#0f3346"), a - cameraX, GROUND - 6, b - a, 106));
}

function drawCamp() {
  const x = END - cameraX;
  [[-200, "#8a6a3f"], [30, "#5f7350"]].forEach(([dx, c]) => { // tents
    shape(c, x + dx - 55, GROUND, x + dx, GROUND - 100, x + dx + 55, GROUND);
    shape("#2a2018", x + dx - 18, GROUND, x + dx, GROUND - 60, x + dx + 18, GROUND);
  });
  // campfire
  const f = Math.sin(tick * 0.2) * 5, fx = x - 195;
  oval("rgba(255,150,40,0.18)", fx, GROUND - 12, 50, 35);
  shape("#f0621e", fx - 13, GROUND - 4, fx + f, GROUND - 42, fx + 13, GROUND - 4);
  shape("#ffd23f", fx - 7, GROUND - 4, fx - f / 2, GROUND - 26, fx + 7, GROUND - 4);
  line("#4a2f1b", 6, fx - 18, GROUND, fx + 14, GROUND - 7); line("#4a2f1b", 6, fx + 18, GROUND, fx - 14, GROUND - 7);
  // everyone except the chosen survivor waits here
  const { step, swing } = p;
  p.step = p.swing = 0;
  HEROES.filter((h, i) => i !== hero).filter((h, i) => {
    const caged = i === (level * 2) % 6 || i === (level * 2 + 1) % 6;
    return caged ? state === "won" : i < level * 2;
  }).forEach((h, i) => {
    ctx.save();
    ctx.translate(x - 150 + i * 38, GROUND - 80 + (state === "won" ? -Math.abs(Math.sin(tick * 0.15 + i)) * 12 : 0));
    ctx.scale(-1, 1);
    drawHero(h);
    ctx.restore();
  });
  p.step = step; p.swing = swing;
}

// [cry from the cage, thanks, rescuer's reply]
const LINES = [
  ["Help! Over here!", "Thank you! I thought I was done for.", "You're safe now. Stay close!"],
  ["Please get me out!", "You came for me!", "I never leave a friend behind."],
  ["Is anyone there?", "Finally! My legs are so stiff.", "Then stretch and let's move!"],
  ["I hear animals!", "That was too scary!", "Stick with me. Camp is ahead."]
];

function bubble(text, x, y) {
  ctx.font = "bold 13px Arial"; ctx.textAlign = "center";
  const w = ctx.measureText(text).width + 16;
  x = Math.max(w / 2 + 4, Math.min(896 - w / 2, x)); // keep on screen
  box("#fff", x - w / 2, y - 18, w, 24);
  shape("#fff", x - 6, y + 5, x + 6, y + 5, x, y + 13);
  ctx.fillStyle = "#222"; ctx.fillText(text, x, y - 1);
  ctx.textAlign = "left";
}

function drawTalk() {
  const t = p.talk;
  if (!t || t.time <= 0 || state !== "play") return;
  if (t.time > 130) {
    const f = p.trail[Math.min(p.trail.length - 1, (t.n + 1) * 14)] || p;
    bubble(LINES[t.line][1], f.x - cameraX, f.y - 22);
  } else bubble(LINES[t.line][2], p.x - cameraX, p.y - 22);
}

// uses the voices built into the browser; higher pitch for girls, lower for boys
function say(text, h) {
  if (muted || typeof speechSynthesis === "undefined") return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en";
  u.pitch = h.girl ? 1.5 : h.fat ? 0.6 : 0.9;
  speechSynthesis.speak(u); // lines wait their turn
}

function drawCages() {
  const others = HEROES.filter((h, i) => i !== hero);
  cages.forEach((c, i) => {
    if (c.open) return;
    const x = c.x - cameraX, { step, swing } = p;
    p.step = p.swing = 0;
    ctx.save(); ctx.translate(x, GROUND - 80); drawHero(others[(level * 2 + i) % 6]); ctx.restore();
    p.step = step; p.swing = swing;
    for (let k = -28; k <= 28; k += 14) line("#555", 3, x + k, GROUND - 92, x + k, GROUND);
    line("#333", 6, x - 30, GROUND - 92, x + 30, GROUND - 92);
    bubble(LINES[(level * 2 + i) % 4][0], x, GROUND - 110);
  });
}

function drawNight() {
  if (night <= 0) return;
  const x = p.x - cameraX, g = ctx.createRadialGradient(x, p.y + 40, p.torch ? 150 : 50, x, p.y + 40, p.torch ? 480 : 320);
  g.addColorStop(0, "rgba(5,10,35,0)"); g.addColorStop(1, `rgba(5,10,35,${night * 0.82})`);
  box(g, 0, 0, 900, 500);
  oval(`rgba(255,160,60,${night * 0.25})`, END - 195 - cameraX, GROUND - 20, 80, 55);
}

function drawAnimal(a) {
  if (a.hp <= 0) return;
  ctx.save();
  ctx.translate(a.x - cameraX, ay(a));
  ctx.scale(a.dir, 1);
  if (a.mode === "windup") {
    if (a.type === "bear") { ctx.translate(0, a.h); ctx.rotate(-0.55); ctx.translate(0, -a.h); }
    else ctx.translate(Math.sin(tick) * 3, a.type === "wolf" ? 6 : 0);
  }
  const c = a.flash ? "#fff" : a.color, w = a.w, h = a.h, s = Math.sin(tick * 0.15) * 6;
  const dark = "#2b1d14", cream = "#f6e3c1", open = a.mode !== "walk";
  const blob = (color, x, y, rx, ry) => { oval(dark, x, y, rx + 2.5, ry + 2.5); oval(color, x, y, rx, ry); };
  const eye = (x, y, r) => {
    blob("#fff", x, y, r, r * 1.2);
    oval(dark, x + 2, y + 1, r * 0.55, r * 0.7);
    oval("#fff", x + 3.5, y - 2, r * 0.2, r * 0.2);
    if (open || a.angry) line(dark, 3, x - r, y - r - 5, x + r, y - r); // angry brow
  };
  const fangs = (x, y, n) => { for (let k = 0; k < n; k++) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(x + k * 7, y); ctx.lineTo(x + k * 7 + 5, y); ctx.lineTo(x + k * 7 + 2.5, y + 6); ctx.fill(); } };

  if (a.type === "croc") {
    line(dark, 17, -w / 2 - 28, 4 + s, -w / 2, h * 0.7, -w / 4, h * 0.6);
    line(c, 12, -w / 2 - 28, 4 + s, -w / 2, h * 0.7, -w / 4, h * 0.6);
    for (let k = -3; k < 3; k++) blob("#3f7d25", k * 13, 1, 6, 7); // back spikes
    [-28, 18].forEach(x => blob(c, x, h, 9, 7));
    blob(c, -5, h * 0.55, w / 2 - 8, h * 0.6);
    oval("#e4eb8a", -5, h * 0.8, w / 3, h * 0.25);
    const gape = open ? 11 : 2;
    blob("#e4eb8a", w / 2 + 12, 14 + gape, 27, 6);
    if (open) oval("#b32d3f", w / 2 + 12, 11, 24, 8);
    blob(c, w / 2 + 14, 5, 31, 9);
    fangs(w / 2 - 2, 11, 6);
    oval(dark, w / 2 + 38, 0, 2.5, 2.5);
    eye(w / 3 - 4, -8, 8); eye(w / 3 + 11, -7, 7);
  } else {
    const bear = a.type === "bear" || a.type === "lion" || a.type === "rhino";
    const hx = w * 0.42, hy = h * 0.1, r = bear ? h * 0.45 : 20;
    if (a.type === "wolf" || a.type === "lion") { // tail
      line(dark, 18, -w * 0.4, h * 0.4, -w * 0.72, h * 0.05 + s);
      line(c, 13, -w * 0.4, h * 0.4, -w * 0.72, h * 0.05 + s);
      oval(cream, -w * 0.72, h * 0.05 + s, 6, 6);
    }
    [-0.32, -0.14, 0.14, 0.32].forEach((f, k) => {
      const foot = f * w + (k % 2 ? s : -s);
      line(dark, w / 7 + 4, f * w, h * 0.55, foot, h - 5);
      line(c, w / 7, f * w, h * 0.55, foot, h - 5);
      blob(c, foot + 3, h - 4, w / 13, 4);
    });
    blob(c, 0, h * 0.45, w * 0.45, h * 0.37);
    oval(cream, 3, h * 0.6, w * 0.28, h * 0.18);
    if (a.type === "lion") blob("#8a4b1c", hx - 3, hy, r * 1.45, r * 1.45); // mane
    [-1, 1].forEach(side => {
      const ex = hx + side * r * 0.7;
      if (bear) { blob(c, ex, hy - r * 0.75, 10, 10); oval("#e8a58c", ex, hy - r * 0.75, 5, 5); }
      else {
        ctx.fillStyle = c; ctx.strokeStyle = dark; ctx.lineWidth = 3; ctx.beginPath();
        ctx.moveTo(ex - 9, hy - 10); ctx.lineTo(ex + side * 5, hy - r - 16); ctx.lineTo(ex + 9, hy - 10);
        ctx.fill(); ctx.stroke();
      }
    });
    blob(c, hx, hy, r, r * 0.95);
    const mx = hx + r * 0.55, my = hy + r * 0.4;
    blob(cream, mx, my, r * 0.65, r * 0.45);
    if (open) { oval("#b32d3f", mx, my + 4, r * 0.4, r * 0.35); fangs(mx - 8, my - 1, 3); }
    else line(dark, 2, mx - 7, my + 4, mx + 2, my + 7, mx + 9, my + 3);
    oval(dark, mx + r * 0.4, my - r * 0.25, 6, 4.5);
    if (a.type === "rhino") { shape("#f1e6cc", mx + 2, my - 8, mx + 26, my - 38, mx + 18, my - 4); shape("#f1e6cc", mx - 14, my - 12, mx - 6, my - 28, mx - 1, my - 10); }
    eye(hx - r * 0.25, hy - r * 0.2, r * 0.27); eye(hx + r * 0.4, hy - r * 0.2, r * 0.25);
  }
  ctx.restore();
  if (a.mode === "windup") { ctx.fillStyle = "#ff2a1a"; ctx.font = "bold 24px Arial"; ctx.fillText("!", a.x - cameraX - 3, ay(a) - 48); ctx.font = "bold 12px Arial"; }
  if (a.mode === "attack" && a.type === "bear") line("#fff", 3, a.x - cameraX + a.dir * 55, ay(a) + 5, a.x - cameraX + a.dir * 75, ay(a) + 35);
  box("#222", a.x - cameraX - 30, ay(a) - 36, 60, 6);
  box("#d33", a.x - cameraX - 30, ay(a) - 36, 60 * a.hp / a.max, 6);
}

// hair: afro, spikes, locs, puff (bow), bun
const HEROES = [
  { name: "Alvic", hair: "afro", top: "#2f4f7a", shirt: "#fff", pants: "#35679a", shoe: "#c0392b" },
  { name: "Jasper", hair: "afro", top: "#2e7d46", stripe: "#fff", pants: "#4a4a4a", shoe: "#eee", big: true },
  { name: "Amos", hair: "spikes", top: "#c0392b", pants: "#b59a6a", shoe: "#222", hood: true },
  { name: "Sha Abi", hair: "locs", top: "#8e44ad", girl: true, dress: 62, stripe: "#f5c218", shoe: "#8e44ad" },
  { name: "Naki", hair: "puff", top: "#f5c218", girl: true, dress: 66, shoe: "#f5c218" },
  { name: "Chleeeooo", hair: "bun", top: "#e8559a", girl: true, dress: 72, dots: true, shoe: "#fff" },
  { name: "Bwakea", hair: "afro", top: "#e67e22", stripe: "#fff", pants: "#2f4f7a", shoe: "#222", fat: true }
];
let hero = 0;

function drawHero(h) {
  const s = Math.sin(p.step) * 9, skin = "#8a5434", hair = "#1c120d", dark = "#2b1d14";
  const blob = (c, x, y, rx, ry) => { oval(dark, x, y, rx + 1.5, ry + 1.5); oval(c, x, y, rx, ry); };
  const limb = (c, w, ...pts) => { line(dark, w + 3, ...pts); line(c, w, ...pts); };
  // legs and sneakers
  [s, -s].forEach(f => {
    limb(h.girl ? skin : h.pants, h.fat ? 11 : 6, f / 3 + (h.fat ? Math.sign(f) * 4 : 0), 56, f, 74);
    blob(h.shoe, f + 3, 76, 7, 3.5);
  });
  // hair behind the head
  if (h.hair === "locs") for (let k = 0; k < 6; k++) limb(hair, 5, -12 + k * 2, 8, -22 + k * 4, 40);
  if (h.hair === "afro") blob(hair, -2, 10, h.big ? 23 : 20, h.big ? 21 : 18);
  // body
  if (h.dress) {
    const hem = h.dress, wide = hem - 46; // longer dresses flare more
    ctx.fillStyle = h.top; ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.beginPath();
    ctx.moveTo(-8, 34); ctx.lineTo(8, 34); ctx.lineTo(wide, hem); ctx.lineTo(-wide, hem);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (h.stripe) { line(h.stripe, 3, -10, 47, 10, 47); line(h.stripe, 3, 3 - wide, hem - 4, wide - 3, hem - 4); }
    if (h.dots) [[-4, 42], [4, 50], [-9, 58], [2, 63], [13, 67], [-16, 68]].forEach(([x, y]) => oval("#fff", x, y, 2, 2));
  } else if (h.fat) {
    blob(h.pants, 0, 55, 18, 9);
    blob(h.top, 1, 45, 20, 15);
    line(h.stripe, 3, -18, 45, 20, 45);
  } else {
    blob(h.top, 0, 45, 10, 12);
    if (h.shirt) box(h.shirt, -1, 36, 8, 17);
    if (h.stripe) { line(h.stripe, 2.5, -8, 42, 8, 42); line(h.stripe, 2.5, -9, 49, 9, 49); }
    if (h.hood) { blob(h.top, -8, 34, 7, 6); line("#fff", 1.5, 3, 35, 3, 44); }
  }
  // head and face
  blob(skin, 1, 18, 16, 16);
  if (h.hair === "spikes") for (let k = -3; k < 4; k++) limb(hair, 5, k * 4, 7, k * 5 - 2, -8 + Math.abs(k));
  oval(hair, -2, 7, 15, 8);
  if (h.hair === "puff") { blob(hair, -2, -1, 12, 9); line("#f5c218", 5, -13, 7, 14, 7); blob("#f5c218", 9, 1, 6, 4); }
  if (h.hair === "bun") blob(hair, -7, -1, 9, 8);
  if (h.hair === "locs") blob(hair, 0, 4, 11, 6);
  [2, 12].forEach(x => { oval("#fff", x, 19, 3.8, 4.5); oval(dark, x + 1, 20, 2.4, 3); oval("#fff", x + 2, 18.5, 1, 1); });
  line(dark, 1.5, 5, 28, 8, 30, 12, 28);
  // arm and weapon
  const reach = p.swing ? 24 : 9;
  limb(h.dress ? skin : h.top, h.fat ? 8 : 5, -1, 40, 6, 48, reach, p.swing ? 42 : 56);
  oval(skin, reach, p.swing ? 42 : 56, 3.5, 3.5);
  if (h.name === "Alvic" && (!p.swing || p.weapon === "gun")) {
    const gy = p.swing ? 42 : 56;
    line("#111", 5, reach, gy - 2, reach + 15, gy - 2);
    line("#111", 4, reach + 2, gy - 1, reach, gy + 5);
    if (p.swing > 6) oval("#ffd23f", reach + 21, gy - 2, 6, 4); // muzzle flash
  }
  if (p.swing) {
    if (p.weapon === "knife") line("#ddd", 3, reach, 42, reach + 17, 38);
    if (p.weapon === "spear") { line("#8b5a2b", 4, -5, 44, 80, 42); line("#ccc", 6, 80, 42, 92, 42); }
    if (p.weapon === "bow") line("#8b5a2b", 3, reach, 24, reach + 12, 42, reach, 60, reach, 24);
  }
}

function drawFollowers() {
  if (state === "won") return; // they are now standing at the camp
  const others = HEROES.filter((h, i) => i !== hero), { step, swing } = p;
  p.swing = 0;
  for (let i = p.followers.length - 1; i >= 0; i--) {
    const t = p.trail[Math.min(p.trail.length - 1, (i + 1) * 14)];
    if (!t) continue;
    p.step = t.step;
    ctx.save(); ctx.translate(t.x - cameraX, t.y); ctx.scale(t.face, 1); drawHero(others[p.followers[i]]); ctx.restore();
  }
  p.step = step; p.swing = swing;
}

function drawPlayer() {
  if (p.safe % 10 > 6) return;
  ctx.save();
  ctx.translate(p.x - cameraX, p.y);
  ctx.scale(p.face, 1);
  if (p.roll) { ctx.translate(0, 55); ctx.rotate(p.roll); ctx.translate(0, -45); }
  drawHero(HEROES[hero]);
  ctx.restore();
}

function drawPicker() {
  box("#243b2f", 0, 0, 900, 500);
  ctx.textAlign = "center"; ctx.fillStyle = "#f5c542"; ctx.font = "bold 30px Arial";
  ctx.fillText("Choose your survivor", 450, 80);
  HEROES.forEach((h, i) => {
    const x = 65 + i * 128.33;
    box("rgba(255,255,255,0.12)", x - 60, 140, 120, 230);
    ctx.save(); ctx.translate(x, 180); ctx.scale(1.7, 1.7); drawHero(h); ctx.restore();
    ctx.fillStyle = "#fff"; ctx.font = "bold 18px Arial"; ctx.fillText((i + 1) + ". " + h.name, x, 340);
    ctx.font = "13px Arial"; ctx.fillText(SKILLS[i], x, 360);
  });
  ctx.font = "16px Arial"; ctx.fillText("Tap a character or press 1–7", 450, 420);
  ctx.textAlign = "left";
}

function bar(label, value, color, y) {
  ctx.fillStyle = "#fff"; ctx.fillText(label, 22, y + 9);
  box("#333", 90, y, 130, 10); box(color, 90, y, 1.3 * Math.max(0, value), 10);
}

function title(t, y, size = 30, color = "#fff") { ctx.fillStyle = color; ctx.font = `bold ${size}px Arial`; ctx.fillText(t, 450, y); }

function drawMenu() {
  box("#243b2f", 0, 0, 900, 500);
  ctx.textAlign = "center";
  if (state === "start") {
    title("ALVIC: WILD SURVIVAL", 90, 42, "#f5c542");
    ["Move: arrows   Jump/swim: Space   Run: Shift", "Knife J   Spear K   Bow L   Gun G (Alvic)   Dodge I",
     "Eat E   Craft arrows F (wood + stone)   Torch T (2 wood)", "Pause P   Mute M", "Free your friends and reach the camp"]
      .forEach((t, i) => title(t, 170 + i * 42, 19));
    title("Press any key or tap to start", 430, 22, "#f5c542");
  } else {
    title("Choose a level", 90, 32, "#f5c542");
    LEVELS.forEach((l, i) => {
      const x = 112 + i * 225, open = i <= save.unlocked;
      box(open ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.35)", x - 100, 170, 200, 150);
      ctx.fillStyle = "#fff"; ctx.font = "bold 18px Arial";
      ctx.fillText((i + 1) + ". " + l.name, x, 220);
      ctx.fillStyle = "#f5c542"; ctx.font = "26px Arial";
      ctx.fillText(open ? "★".repeat(save.stars[i] || 0) + "☆".repeat(3 - (save.stars[i] || 0)) : "Locked", x, 275);
    });
    title("Tap a level or press 1–4   |   C: change character", 400, 18);
  }
  ctx.textAlign = "left";
}

function draw() {
  if (state === "start" || state === "levels") return drawMenu();
  if (state === "pick") return drawPicker();
  drawScene();
  food.forEach(f => { if (!f.taken) { oval("#a33", f.x - cameraX, GROUND - 9, 12, 8); line("#eee", 4, f.x - cameraX + 9, GROUND - 13, f.x - cameraX + 18, GROUND - 18); } });
  drawCamp();
  drawCages();
  stuff.forEach(r => {
    if (r.taken) return;
    const x = r.x - cameraX;
    if (r.kind === "wood") { line("#7a4a25", 9, x - 14, GROUND - 5, x + 14, GROUND - 9); line("#9a6a3a", 6, x - 10, GROUND - 11, x + 10, GROUND - 3); }
    else oval("#8d9096", x, GROUND - 7, 13, 9);
  });
  animals.forEach(drawAnimal);
  drawFollowers();
  drawPlayer();
  arrows.forEach(r => line(r.bullet ? "#ffd23f" : "#3a2a18", 3, r.x - cameraX, r.y, r.x - cameraX - r.vx * 2, r.y - r.vy * 2));
  L.water.forEach(([a, b]) => {
    box("rgba(40,110,145,0.4)", a - cameraX, GROUND + 2, b - a, 98);
    for (let x = a + 10; x < b - 25; x += 45) {
      const w = Math.sin(tick * 0.05 + x) * 8;
      line("rgba(255,255,255,0.5)", 2, x + w - cameraX, GROUND - 3, x + w + 18 - cameraX, GROUND - 3);
    }
  });
  if (level === 1 || level === 2) for (let i = 0; i < 90; i++) {
    const x = (i * 97 + tick * (level === 1 ? 2 : 4)) % 900, y = (i * 61 + tick * (level === 1 ? 14 : 3)) % 500;
    if (level === 1) line("rgba(200,220,255,0.5)", 1, x, y, x - 3, y + 14);
    else oval("rgba(255,255,255,0.85)", x, y, 2.5, 2.5);
  }
  drawNight();
  drawTalk();
  const boss = animals.find(a => a.boss && a.hp > 0 && Math.abs(a.x - p.x) < 600);
  if (boss) { box("#222", 300, 45, 300, 14); box("#d33", 300, 45, 300 * boss.hp / boss.max, 14); ctx.fillStyle = "#fff"; ctx.font = "bold 14px Arial"; ctx.fillText("GIANT BEAR", 408, 76); }
  ctx.fillStyle = "#fff"; ctx.font = "bold 14px Arial";
  ctx.fillText(`Wood ${p.wood}  Stone ${p.stone}${p.torch ? "  |  Torch lit" : ""}`, 620, 66);
  ctx.fillText(`Friends freed: ${freed}/2  |  ${night > 0 ? "Night" : "Day"}`, 620, 46);
  box("rgba(10,15,20,0.75)", 12, 12, 220, 108);
  ctx.font = "bold 12px Arial"; ctx.textAlign = "left";
  bar("Health", p.health, "#c0392b", 22); bar("Stamina", p.stamina, "#d4a017", 38);
  bar("Food", p.hunger, "#8a5a2b", 54); bar("Air", p.air, "#3498db", 70);
  ctx.fillStyle = "#fff";
  ctx.fillText(`${HEROES[hero].name}  |  Meat ${p.meat}  |  Arrows ${p.arrows}${hero === 0 ? "  |  Ammo " + p.ammo : ""}`, 22, 104);
  ctx.fillText(`Level ${level + 1}: ${L.name} — find your friends at camp`, 620, 26);
  if (state === "paused") {
    box("rgba(0,0,0,0.65)", 0, 0, 900, 500); ctx.textAlign = "center";
    title("Paused", 230); title("P to resume   |   C for level menu", 280, 18);
    ctx.textAlign = "left";
  } else if (state !== "play") {
    box(state === "won" ? "rgba(0,0,0,0.75)" : "rgba(0,0,0,0.8)", 0, 0, 900, state === "won" ? 290 : 500);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.font = "bold 34px Arial";
    ctx.fillText(state === "dead" ? HEROES[hero].name + " did not survive" : level === LEVELS.length - 1 ? "You survived the wild together!" : "You found your friends!", 450, 180);
    ctx.font = "18px Arial"; ctx.fillText((state === "won" ? "★".repeat(stars) + "  " : "") + "R or tap: continue  |  P: levels  |  C: character", 450, state === "won" ? 230 : 280);
  }
}

document.addEventListener("keydown", e => {
  if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
  if (!e.repeat) press(e.code);
});
document.addEventListener("keyup", e => keys[e.code] = false);
canvas.addEventListener("pointerdown", e => {
  const box = canvas.getBoundingClientRect();
  if (state === "pick") press("Digit" + (Math.floor((e.clientX - box.left) / box.width * 7) + 1));
  else if (state === "start") press("Enter");
  else if (state === "levels") press("Digit" + (Math.floor((e.clientX - box.left) / box.width * 4) + 1));
  else if (state === "paused") press("KeyP");
  else if (state !== "play") press("KeyR");
});
// Hold-to-use touch buttons for jump, run and game actions.
document.querySelectorAll("#mobileControls button").forEach(b => {
  const code = b.dataset.key;
  let held = false;
  const release = () => {
    if (code === "Space" || code === "ShiftLeft") keys[code] = false;
    held = false;
    b.classList.remove("pressed");
  };
  b.addEventListener("pointerdown", e => {
    e.preventDefault();
    if (b.setPointerCapture) b.setPointerCapture(e.pointerId);
    b.classList.add("pressed");
    if (code === "Space" || code === "ShiftLeft") {
      if (!held) press(code);
      held = true;
      keys[code] = true;
    } else press(code);
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(t => b.addEventListener(t, release));
  b.addEventListener("contextmenu", e => e.preventDefault());
});

// Analogue joystick: horizontal movement and upward tilt for jump/swim.
const joystick = document.getElementById("moveJoystick");
const knob = document.getElementById("joystickKnob");
if (joystick && knob) {
  let joystickPointer = null;
  const deadZone = 0.24;
  function resetJoystick() {
    joystickPointer = null;
    keys.ArrowLeft = false; keys.ArrowRight = false; keys.Space = false;
    knob.style.transform = "translate(0px, 0px)";
    joystick.classList.remove("active");
  }
  function updateJoystick(e) {
    const r = joystick.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const max = r.width * 0.32;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const distance = Math.hypot(dx, dy);
    if (distance > max) { dx = dx / distance * max; dy = dy / distance * max; }
    const nx = dx / max, ny = dy / max;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    keys.ArrowLeft = nx < -deadZone;
    keys.ArrowRight = nx > deadZone;
    keys.Space = ny < -0.62;
  }
  joystick.addEventListener("pointerdown", e => {
    e.preventDefault(); joystickPointer = e.pointerId;
    joystick.setPointerCapture(e.pointerId); joystick.classList.add("active"); updateJoystick(e);
  });
  joystick.addEventListener("pointermove", e => {
    if (e.pointerId === joystickPointer) { e.preventDefault(); updateJoystick(e); }
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(type => joystick.addEventListener(type, e => {
    if (e.pointerId === joystickPointer) resetJoystick();
  }));
  joystick.addEventListener("contextmenu", e => e.preventDefault());
}

let last = performance.now(), lag = 0;
function loop(now) {
  lag += Math.min(100, now - last); last = now;
  while (lag >= 1000 / 60) { update(); lag -= 1000 / 60; }
  draw();
  requestAnimationFrame(loop);
}
load(0);
state = "start";
requestAnimationFrame(loop);