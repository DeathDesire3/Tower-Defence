// ---------------------------------------------------------------------------
// Canvas renderer. Logical resolution 320x192 (20x12 tiles of 16px),
// drawn at SC x so movement is smooth while pixels stay crisp.
// ---------------------------------------------------------------------------
var SC = 3;
var PATH_A_COLOR = "#ff6a5a", PATH_B_COLOR = "#5ab4ff";

function Renderer(canvas, atlas) {
  this.cv = canvas;
  this.ctx = canvas.getContext("2d");
  canvas.width = VIEW_W * SC;
  canvas.height = VIEW_H * SC;
  this.img = atlas;
  this.white = this.makeWhite(atlas);
  this.bgFor = null;
  this.bg = null;
  this.parts = [];
}

Renderer.prototype.makeWhite = function (img) {
  var c = document.createElement("canvas");
  c.width = img.width; c.height = img.height;
  var x = c.getContext("2d");
  x.drawImage(img, 0, 0);
  x.globalCompositeOperation = "source-in";
  x.fillStyle = "#fff";
  x.fillRect(0, 0, c.width, c.height);
  return c;
};

Renderer.prototype.spr = function (ctx, name, frame, cx, cy, opt) {
  var a = ATLAS[name];
  opt = opt || {};
  var f = ((frame | 0) % a.frames + a.frames) % a.frames;
  var s = opt.scale || 1, w = a.w * s, h = a.h * s;
  ctx.save();
  if (opt.alpha != null) ctx.globalAlpha = opt.alpha;
  ctx.translate(cx, cy);
  if (opt.flip) ctx.scale(-1, 1);
  ctx.drawImage(opt.white ? this.white : this.img, a.x + f * a.w, a.y, a.w, a.h, -w / 2, -h / 2, w, h);
  ctx.restore();
};

// Static background for a map (also used for menu thumbnails)
Renderer.prototype.buildBg = function (game) {
  var c = document.createElement("canvas");
  c.width = VIEW_W * SC; c.height = VIEW_H * SC;
  var x = c.getContext("2d");
  x.imageSmoothingEnabled = false;
  x.scale(SC, SC);
  var y, tx, g = game.grid;
  for (y = 0; y < ROWS; y++) for (tx = 0; tx < COLS; tx++) {
    var cx = tx * TILE + 8, cy = y * TILE + 8;
    if (g[y][tx] === 1 || g[y][tx] === 3) this.spr(x, "path", 0, cx, cy);
    else this.spr(x, "grass", game.grassVar[y][tx], cx, cy);
  }
  // path borders
  x.fillStyle = "#8a6a3e";
  var isPath = function (yy, xx) { return yy < 0 || xx < 0 || yy >= ROWS || xx >= COLS ? true : g[yy][xx] === 1 || g[yy][xx] === 3; };
  for (y = 0; y < ROWS; y++) for (tx = 0; tx < COLS; tx++) {
    if (!isPath(y, tx)) continue;
    var px = tx * TILE, py = y * TILE;
    if (!isPath(y - 1, tx)) x.fillRect(px, py, 16, 1);
    if (!isPath(y + 1, tx)) x.fillRect(px, py + 15, 16, 1);
    if (!isPath(y, tx - 1)) x.fillRect(px, py, 1, 16);
    if (!isPath(y, tx + 1)) x.fillRect(px + 15, py, 1, 16);
  }
  var self = this;
  game.decor.forEach(function (d) {
    x.fillStyle = "rgba(0,0,0,0.18)";
    x.beginPath(); x.ellipse(d.tx * TILE + 8, d.ty * TILE + 13, 6, 2, 0, 0, Math.PI * 2); x.fill();
    self.spr(x, d.kind, 0, d.tx * TILE + 8, d.ty * TILE + 8);
  });
  this.spr(x, "castle", 0, game.castle.tx * TILE + 8, game.castle.ty * TILE + 6);
  return c;
};

Renderer.prototype.thumb = function (game, w) {
  var bg = this.buildBg(game);
  var c = document.createElement("canvas");
  c.width = w; c.height = Math.round(w * VIEW_H / VIEW_W);
  var x = c.getContext("2d");
  x.imageSmoothingEnabled = false;
  x.drawImage(bg, 0, 0, c.width, c.height);
  return c;
};

Renderer.prototype.burst = function (x, y, colors, n, speed, life, size) {
  for (var i = 0; i < n; i++) {
    var a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.8);
    this.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, life: life * (0.6 + Math.random() * 0.6),
                      t: 0, c: colors[(Math.random() * colors.length) | 0], s: size || 1, g: 120 });
  }
};

var DEATH_COLORS = {
  zombie: ["#7cbf5a", "#4a6fa8", "#4f8a3a"], fast_zombie: ["#7cbf5a", "#b83a3a"], armored_zombie: ["#9aa3b0", "#7cbf5a"],
  imp: ["#f06a2a", "#ffe45c"], brute_zombie: ["#6aa84f", "#5b3f6e"], demon: ["#c0392b", "#7e2218", "#ffe45c"],
  demonic_beast: ["#4a1a2a", "#ff8a2a"], demonic_titan: ["#9a2a2a", "#ff8a2a", "#3a3a48"], boss: ["#2e1a36", "#ff8a2a", "#e8e0cc", "#b02a2a"]
};

Renderer.prototype.draw = function (game, ui, dt) {
  var ctx = this.ctx, self = this;
  if (this.bgFor !== game) { this.bg = this.buildBg(game); this.bgFor = game; this.parts = []; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  var sx = 0, sy = 0;
  if (game.shake > 0 && !ui.reduceMotion) { var m = Math.min(3, game.shake * 6); sx = (Math.random() - 0.5) * m; sy = (Math.random() - 0.5) * m; }
  ctx.fillStyle = "#1a1020";
  ctx.fillRect(0, 0, this.cv.width, this.cv.height);
  ctx.setTransform(SC, 0, 0, SC, sx * SC, sy * SC);
  ctx.drawImage(this.bg, 0, 0, VIEW_W, VIEW_H);
  var T = game.time;

  // portal
  this.spr(ctx, "portal", Math.floor(T * 4), game.portal.tx * TILE + 8, game.portal.ty * TILE + 8);

  // ranges
  if (ui.selected && ui.selected.s.range) this.rangeCircle(ctx, ui.selected.x, ui.selected.y, ui.selected.s.range, "#ffffff");
  if (ui.ghost && TOWERS[ui.ghost.type].base.range) {
    var gs = towerStats(ui.ghost.type, 0, 0);
    var ok = game.canPlace(ui.ghost.tx, ui.ghost.ty) && game.cash >= game.price(TOWERS[ui.ghost.type].cost);
    this.rangeCircle(ctx, ui.ghost.tx * TILE + 8, ui.ghost.ty * TILE + 8, gs.range, ok ? "#ffffff" : "#ff4040");
  }

  // sort towers + enemies by y
  var list = [];
  game.towers.forEach(function (t) { list.push({ y: t.y, t: t }); });
  game.enemies.forEach(function (e) { list.push({ y: e.y + (e.def.big ? 2 : 0), e: e }); });
  list.sort(function (a, b) { return a.y - b.y; });
  list.forEach(function (o) { if (o.t) self.drawTower(ctx, o.t, T, ui); else self.drawEnemy(ctx, o.e, T); });

  // projectiles
  game.projs.forEach(function (p) {
    if (p.kind === "shell") self.spr(ctx, "cannonball", 0, p.x, p.y, { scale: p.big ? 1.5 : 1 });
    else if (p.kind === "glue") self.spr(ctx, "glue_blob", 0, p.x, p.y);
    else if (p.kind === "acid") self.spr(ctx, "acid_blob", 0, p.x, p.y);
    else if (p.kind === "fireball") self.spr(ctx, "fireball", Math.floor(T * 10), p.x, p.y, { scale: 1.3 });
  });

  // effects
  game.fx.forEach(function (f) { self.drawFx(ctx, f, T); });

  // particles
  for (var i = this.parts.length - 1; i >= 0; i--) {
    var p = this.parts[i];
    p.t += dt; if (p.t >= p.life) { this.parts.splice(i, 1); continue; }
    p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    ctx.globalAlpha = 1 - p.t / p.life;
    ctx.fillStyle = p.c;
    ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
  }
  ctx.globalAlpha = 1;

  // placement ghost
  if (ui.ghost) {
    var okg = game.canPlace(ui.ghost.tx, ui.ghost.ty);
    this.spr(ctx, TOWERS[ui.ghost.type].sprite, 0, ui.ghost.tx * TILE + 8, ui.ghost.ty * TILE + 8, { alpha: 0.75 });
    ctx.strokeStyle = okg ? "rgba(255,255,255,0.9)" : "rgba(255,60,60,0.95)";
    ctx.lineWidth = 1 / SC * 2;
    ctx.strokeRect(ui.ghost.tx * TILE + 0.5, ui.ghost.ty * TILE + 0.5, 15, 15);
  }

  // boss bar
  var boss = null;
  for (i = 0; i < game.enemies.length; i++) if (game.enemies[i].def.boss) { boss = game.enemies[i]; break; }
  if (boss) {
    var bw = 200, bx = (VIEW_W - bw) / 2, by = 4;
    ctx.fillStyle = "rgba(10,4,14,0.85)"; ctx.fillRect(bx - 2, by - 2, bw + 4, 13);
    ctx.fillStyle = "#3a0e14"; ctx.fillRect(bx, by + 6, bw, 4);
    ctx.fillStyle = boss.enraged ? "#ff3a2a" : "#c0392b";
    ctx.fillRect(bx, by + 6, bw * Math.max(0, boss.hp / boss.maxHp), 4);
    ctx.fillStyle = "#ffd04a";
    ctx.font = "bold 5px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "top";
    ctx.fillText((boss.final ? "" : "") + "DEMONIC BRUTE TITAN DEATH REAPER" + (boss.enraged ? " (ENRAGED)" : ""), VIEW_W / 2, by - 0.5);
  }
};

Renderer.prototype.rangeCircle = function (ctx, x, y, r, col) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = col === "#ffffff" ? "rgba(255,255,255,0.12)" : "rgba(255,60,60,0.15)";
  ctx.fill();
  ctx.strokeStyle = col === "#ffffff" ? "rgba(255,255,255,0.55)" : "rgba(255,60,60,0.7)";
  ctx.lineWidth = 1 / SC * 2;
  ctx.stroke();
};

Renderer.prototype.drawTower = function (ctx, t, T, ui) {
  var tier = Math.max(t.a, t.b);
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath(); ctx.ellipse(t.x, t.y + 6.5, 6, 2, 0, 0, Math.PI * 2); ctx.fill();
  if (tier >= 5) {
    var pulse = 0.5 + 0.5 * Math.sin(T * 4);
    ctx.strokeStyle = t.a >= 5 ? "rgba(255,120,90," + (0.4 + pulse * 0.4) + ")" : "rgba(90,180,255," + (0.4 + pulse * 0.4) + ")";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(t.x, t.y + 6, 8 + pulse, 3 + pulse * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
    if (Math.random() < 0.15) this.parts.push({ x: t.x + (Math.random() - 0.5) * 12, y: t.y + 4, vx: 0, vy: -12, life: 0.6, t: 0, c: t.a >= 5 ? "#ffb07a" : "#9ad4ff", s: 1, g: 0 });
  }
  if (t.s.cleanse) {
    ctx.strokeStyle = "rgba(255,230,120,0.25)";
    ctx.beginPath(); ctx.arc(t.x, t.y, t.s.cleanse, 0, Math.PI * 2); ctx.stroke();
  }
  var stunned = t.stunT > 0;
  this.spr(ctx, TOWERS[t.type].sprite, t.flash > 0 ? 1 : 0, t.x, t.y, { flip: t.face < 0, alpha: stunned ? 0.6 : 1, scale: tier >= 5 ? 1.12 : 1 });
  if (stunned) {
    this.spr(ctx, "fireball", Math.floor(T * 10), t.x - 3, t.y - 6, { scale: 0.7 });
    this.spr(ctx, "fireball", Math.floor(T * 10) + 1, t.x + 4, t.y - 3, { scale: 0.6 });
  }
  // tier pips: path A from the left (red), path B from the right (blue)
  for (var i = 0; i < t.a; i++) { ctx.fillStyle = PATH_A_COLOR; ctx.fillRect(t.x - 7 + i * 2, t.y + 8, 1.5, 1.5); }
  for (i = 0; i < t.b; i++) { ctx.fillStyle = PATH_B_COLOR; ctx.fillRect(t.x + 5.5 - i * 2, t.y + 8, 1.5, 1.5); }
  if (ui.selected === t) {
    ctx.strokeStyle = "#ffe45c"; ctx.lineWidth = 2 / SC;
    ctx.strokeRect(t.tx * TILE + 0.5, t.ty * TILE + 0.5, 15, 15);
  }
};

Renderer.prototype.drawEnemy = function (ctx, e, T) {
  var a = ATLAS[e.type];
  var big = e.def.big;
  var bob = e.type === "imp" ? Math.sin(T * 8 + e.id) * 1.5 - 3 : 0;
  var cy = e.y - (a.h - 16) / 2 + bob;
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath(); ctx.ellipse(e.x, e.y + 6, a.w * 0.3, 2 + (big ? 1 : 0), 0, 0, Math.PI * 2); ctx.fill();
  var frame = Math.floor(e.anim * (3 + e.def.speed / 10));
  if (e.def.boss && e.castT > 0) frame = 2;
  else if (e.def.boss) frame = frame % 2;
  this.spr(ctx, e.type, frame, e.x, cy, { flip: e.face < 0 });
  if (e.hitT > 0) this.spr(ctx, e.type, frame, e.x, cy, { flip: e.face < 0, white: true, alpha: big ? 0.3 : 0.6 });
  var top = cy - a.h / 2;
  // status
  if (e.slowT > 0) {
    ctx.fillStyle = e.dotT > 0 ? "#8fe03a" : "#f3ecc8";
    ctx.fillRect(e.x - 4, e.y + 5, 2, 1.5); ctx.fillRect(e.x + 1, e.y + 6, 3, 1.5); ctx.fillRect(e.x - 1, e.y + 4, 1.5, 1);
  }
  if (e.burnT > 0 && Math.random() < 0.5) this.parts.push({ x: e.x + (Math.random() - 0.5) * a.w * 0.6, y: cy + (Math.random() - 0.2) * a.h * 0.4, vx: 0, vy: -18, life: 0.35, t: 0, c: Math.random() < 0.5 ? "#ff8a2a" : "#ffd04a", s: 1, g: 0 });
  if (e.dotT > 0 && Math.random() < 0.25) this.parts.push({ x: e.x + (Math.random() - 0.5) * a.w * 0.6, y: cy, vx: 0, vy: -10, life: 0.4, t: 0, c: "#8fe03a", s: 1, g: 0 });
  if (e.stunT > 0) {
    for (var i = 0; i < 3; i++) {
      var ang = T * 6 + i * 2.1;
      ctx.fillStyle = "#ffe45c";
      ctx.fillRect(e.x + Math.cos(ang) * 5 - 0.75, top - 2 + Math.sin(ang) * 1.5, 1.5, 1.5);
    }
  }
  // hp bar
  if (e.hp < e.maxHp && !e.def.boss) {
    var w = big ? 18 : 12;
    ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(e.x - w / 2 - 0.5, top - 3.5, w + 1, 2.5);
    ctx.fillStyle = e.hp / e.maxHp > 0.5 ? "#5ad45a" : e.hp / e.maxHp > 0.25 ? "#ffd04a" : "#ff4a3a";
    ctx.fillRect(e.x - w / 2, top - 3, w * Math.max(0, e.hp / e.maxHp), 1.5);
  }
};

Renderer.prototype.drawFx = function (ctx, f, T) {
  if (f.t < 0) return;
  var k = f.t / f.dur;
  switch (f.kind) {
    case "tracer":
      ctx.strokeStyle = f.crit ? "rgba(255,80,60," + (1 - k) + ")" : "rgba(255,240,140," + (1 - k) + ")";
      ctx.lineWidth = f.heavy || f.crit ? 1.2 : 0.6;
      ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x2, f.y2); ctx.stroke();
      break;
    case "explosion":
      this.spr(ctx, "explosion", Math.floor(k * 4), f.x, f.y, { scale: f.scale || 1 });
      break;
    case "slash":
      this.spr(ctx, "slash", Math.floor(k * 3), f.x, f.y, { flip: f.flip, scale: f.big ? 1.6 : 1.1 });
      break;
    case "splat":
      if (!f.done) { f.done = true; this.burst(f.x, f.y, f.acid ? ["#8fe03a", "#e2ff8a"] : ["#f3ecc8", "#ffffff"], 5, 30, 0.3); }
      break;
    case "death":
      if (!f.done) {
        f.done = true;
        this.burst(f.x, f.y - 2, DEATH_COLORS[f.type] || ["#fff"], f.big ? 26 : 9, f.big ? 70 : 45, 0.6, f.big ? 1.5 : 1);
      }
      break;
    case "puff":
      ctx.strokeStyle = "rgba(255,255,255," + (0.7 * (1 - k)) + ")"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(f.x, f.y, 4 + k * 8, 1.5 + k * 3, 0, 0, Math.PI * 2); ctx.stroke();
      break;
    case "levelup":
      if (!f.done) { f.done = true; this.burst(f.x, f.y, f.tier >= 5 ? ["#ffd04a", "#ffffff", "#ff8a2a"] : ["#ffd04a", "#ffffff"], f.tier >= 5 ? 30 : 12, 50, 0.7); }
      ctx.strokeStyle = "rgba(255,208,74," + (1 - k) + ")"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(f.x, f.y, 4 + k * 14, 0, Math.PI * 2); ctx.stroke();
      break;
    case "smite":
      ctx.fillStyle = "rgba(255,240,160," + (0.8 * (1 - k)) + ")";
      ctx.fillRect(f.x - 3 * (1 - k), 0, 6 * (1 - k), f.y);
      ctx.strokeStyle = "rgba(255,230,120," + (1 - k) + ")"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.4 + k * 0.6), 0, Math.PI * 2); ctx.stroke();
      if (!f.done) { f.done = true; this.burst(f.x, f.y, ["#fff2a0", "#ffffff"], 18, 60, 0.5); }
      break;
    case "apple":
      var ay = f.y - 14 * Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.6) - k * 6;
      this.spr(ctx, f.golden ? "golden_apple" : "apple", 0, f.x, ay, { alpha: k > 0.7 ? (1 - k) / 0.3 : 1 });
      ctx.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1;
      ctx.font = "bold 5px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      ctx.fillStyle = "#000"; ctx.fillText("+$" + f.val, f.x + 0.5, ay - 4.5);
      ctx.fillStyle = f.golden ? "#fff2a0" : "#ffd04a"; ctx.fillText("+$" + f.val, f.x, ay - 5);
      ctx.globalAlpha = 1;
      if (f.golden && !f.done) { f.done = true; this.burst(f.x, ay, ["#fff2a0", "#f2c23a"], 8, 30, 0.4); }
      break;
    case "shield":
      ctx.strokeStyle = "rgba(140,210,255," + (1 - k) + ")"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(f.x, f.y, 9 + k * 3, 0, Math.PI * 2); ctx.stroke();
      break;
    case "summon":
      ctx.strokeStyle = "rgba(200,80,255," + (1 - k) + ")"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(f.x, f.y + 6, 6 + k * 22, 2 + k * 7, 0, 0, Math.PI * 2); ctx.stroke();
      break;
  }
};

// Draw a single frame sprite into a small canvas (shop icons)
Renderer.prototype.icon = function (name, size, frame) {
  var a = ATLAS[name], c = document.createElement("canvas");
  c.width = size; c.height = size;
  var x = c.getContext("2d");
  x.imageSmoothingEnabled = false;
  var s = Math.floor(size / Math.max(a.w, a.h));
  x.drawImage(this.img, a.x + (frame || 0) * a.w, a.y, a.w, a.h, (size - a.w * s) / 2, (size - a.h * s) / 2, a.w * s, a.h * s);
  return c;
};
