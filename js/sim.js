// ---------------------------------------------------------------------------
// Game simulation (no DOM): map, towers, enemies, projectiles, waves, boss.
// The renderer only reads this state; `fx` and `events` are outputs for it.
// ---------------------------------------------------------------------------
if (typeof module !== "undefined" && typeof TILE === "undefined") {
  var D_ = require("./data.js");
  for (var k_ in D_) globalThis[k_] = D_[k_];
}

function dist2(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }

function Game(mapIdx, diffKey, save) {
  this.mapIdx = mapIdx;
  this.map = MAPS[mapIdx];
  this.diffKey = diffKey;
  this.diff = DIFFS[diffKey];
  this.cash = this.diff.cash;
  this.lives = this.diff.lives;
  this.wave = 0;
  this.waveActive = false;
  this.towers = [];
  this.enemies = [];
  this.projs = [];
  this.fx = [];
  this.events = [];
  this.queue = [];
  this.waveT = 0;
  this.time = 0;
  this.nextId = 1;
  this.over = false;
  this.won = false;
  this.autoWave = false;
  this.autoT = 0;
  this.shake = 0;
  this.stats = { kills: 0, leaked: 0 };
  this.buildMap();
  if (save) this.load(save);
}

Game.prototype.buildMap = function () {
  var P = this.map.path;
  this.wp = P.map(function (p) { return { x: p[0] * TILE + TILE / 2, y: p[1] * TILE + TILE / 2 }; });
  this.segLen = [];
  this.pathLen = 0;
  for (var i = 0; i < this.wp.length - 1; i++) {
    var l = Math.hypot(this.wp[i + 1].x - this.wp[i].x, this.wp[i + 1].y - this.wp[i].y);
    this.segLen.push(l);
    this.pathLen += l;
  }
  // tiles
  this.grid = [];
  for (var y = 0; y < ROWS; y++) { this.grid.push([]); for (var x = 0; x < COLS; x++) this.grid[y].push(0); }
  // 0 grass, 1 path, 2 decor, 3 castle
  for (i = 0; i < P.length - 1; i++) {
    var a = P[i], b = P[i + 1];
    var dx = Math.sign(b[0] - a[0]), dy = Math.sign(b[1] - a[1]);
    var cx = a[0], cy = a[1];
    while (true) {
      if (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS) this.grid[cy][cx] = 1;
      if (cx === b[0] && cy === b[1]) break;
      cx += dx; cy += dy;
    }
  }
  var end = P[P.length - 1];
  this.castle = { tx: end[0], ty: end[1] };
  this.grid[end[1]][end[0]] = 3;
  var start = P[0], s2 = P[1];
  this.portal = { tx: Math.max(0, start[0]), ty: start[1] };
  if (start[0] < 0) this.portal = { tx: 0, ty: start[1] };
  // decor, seeded, away from the path
  var R = rng(this.map.seed * 1013);
  this.decor = [];
  this.grassVar = [];
  for (y = 0; y < ROWS; y++) {
    this.grassVar.push([]);
    for (x = 0; x < COLS; x++) {
      this.grassVar[y].push(R() < 0.12 ? 2 : R() < 0.5 ? 1 : 0);
      if (this.grid[y][x] !== 0) continue;
      var near = false;
      for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
        var ny = y + oy, nx = x + ox;
        if (ny >= 0 && ny < ROWS && nx >= 0 && nx < COLS && this.grid[ny][nx] === 1) near = true;
      }
      if (!near && R() < 0.1) {
        this.grid[y][x] = 2;
        var r = R();
        this.decor.push({ tx: x, ty: y, kind: r < 0.5 ? "tree" : r < 0.75 ? "rock" : "bush" });
      }
    }
  }
};

Game.prototype.posAt = function (d) {
  if (d <= 0) return { x: this.wp[0].x, y: this.wp[0].y, dx: 1, dy: 0 };
  for (var i = 0; i < this.segLen.length; i++) {
    if (d <= this.segLen[i]) {
      var a = this.wp[i], b = this.wp[i + 1], t = d / this.segLen[i];
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dx: Math.sign(b.x - a.x), dy: Math.sign(b.y - a.y) };
    }
    d -= this.segLen[i];
  }
  var L = this.wp[this.wp.length - 1];
  return { x: L.x, y: L.y, dx: 1, dy: 0 };
};

// ------------------------------------------------------------------ towers
Game.prototype.price = function (c) { return Math.round(c * this.diff.cost / 5) * 5; };
Game.prototype.towerAt = function (tx, ty) {
  for (var i = 0; i < this.towers.length; i++) if (this.towers[i].tx === tx && this.towers[i].ty === ty) return this.towers[i];
  return null;
};
Game.prototype.canPlace = function (tx, ty) {
  return tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS && this.grid[ty][tx] === 0 && !this.towerAt(tx, ty);
};
Game.prototype.placeTower = function (type, tx, ty, free) {
  var cost = this.price(TOWERS[type].cost);
  if (!this.canPlace(tx, ty) || (!free && this.cash < cost)) return null;
  if (!free) this.cash -= cost;
  var t = { id: this.nextId++, type: type, tx: tx, ty: ty, x: tx * TILE + 8, y: ty * TILE + 8,
            a: 0, b: 0, spent: cost, mode: "first", cd: 0, flash: 0, face: 1, stunT: 0, smiteT: 0, dealt: 0, kills: 0 };
  t.s = towerStats(type, 0, 0);
  if (TOWERS[type].farm) { t.applesLeft = 0; t.appleT = 0; t.earned = 0; }
  this.towers.push(t);
  this.fx.push({ kind: "puff", x: t.x, y: t.y + 4, t: 0, dur: 0.35 });
  return t;
};
Game.prototype.upgradeInfo = function (t, p) {
  var tier = p === 0 ? t.a : t.b;
  if (tier >= 5) return { ok: false, reason: "MAX" };
  var na = p === 0 ? t.a + 1 : t.a, nb = p === 1 ? t.b + 1 : t.b;
  var up = TOWERS[t.type].paths[p].ups[tier];
  if (!canTier(na, nb)) return { ok: false, reason: "LOCKED", up: up };
  var cost = this.price(up.cost);
  return { ok: this.cash >= cost, reason: this.cash >= cost ? "" : "CASH", cost: cost, up: up };
};
Game.prototype.upgrade = function (t, p) {
  var info = this.upgradeInfo(t, p);
  if (!info.ok) return false;
  this.cash -= info.cost;
  t.spent += info.cost;
  if (p === 0) t.a++; else t.b++;
  t.s = towerStats(t.type, t.a, t.b);
  this.fx.push({ kind: "levelup", x: t.x, y: t.y, t: 0, dur: 0.6, tier: Math.max(t.a, t.b) });
  return true;
};
Game.prototype.sellValue = function (t) { return Math.floor(t.spent * 0.7); };
Game.prototype.sell = function (t) {
  this.cash += this.sellValue(t);
  this.towers.splice(this.towers.indexOf(t), 1);
  this.fx.push({ kind: "puff", x: t.x, y: t.y + 4, t: 0, dur: 0.35 });
};

// ------------------------------------------------------------------ waves
Game.prototype.startWave = function () {
  if (this.waveActive || this.over || this.wave >= this.diff.waves) return false;
  this.wave++;
  var W = makeWave(this.wave, this.diffKey);
  this.queue = W.spawns.slice();
  this.waveT = 0;
  this.waveActive = true;
  this.farmCash = 0;
  this.towers.forEach(function (t) {
    if (TOWERS[t.type].farm) { t.applesLeft = Math.round(t.s.apples); t.appleT = 0.8 + Math.random() * 1.5; }
  });
  this.events.push({ type: "waveStart", wave: this.wave, label: W.label });
  return true;
};

Game.prototype.spawn = function (type, hpMul, d) {
  var def = ENEMIES[type];
  var hp = def.hp * hpMul;
  var e = { id: this.nextId++, type: type, def: def, hp: hp, maxHp: hp, dist: d || 0, x: 0, y: 0, face: 1,
            armor: def.armor, slowT: 0, slow: 0, dotT: 0, dot: 0, shredT: 0, shred: 0, ampT: 0, amp: 0,
            burnT: 0, burn: 0, stunT: 0, freezeCd: 0, anim: Math.random() * 2, alive: true, hitT: 0 };
  if (def.boss) {
    e.fireT = 3; e.summonT = 6; e.castT = 0; e.enraged = false;
    e.final = this.wave >= this.diff.waves;
    e.armor = Math.round(2 + waveProgress(this.wave, this.diffKey) / 20);
    e.leakDmg = e.final ? 9999 : Math.ceil(this.diff.lives / 2);
    this.events.push({ type: "boss" });
    this.shake = 0.6;
  }
  var p = this.posAt(e.dist); e.x = p.x; e.y = p.y;
  this.enemies.push(e);
  return e;
};

// ------------------------------------------------------------------ combat
Game.prototype.damage = function (e, amount, pierce, tower, ignoreArmor) {
  if (!e.alive) return;
  var dmg = amount;
  if (e.ampT > 0) dmg *= 1 + e.amp;
  if (!ignoreArmor) {
    var armor = Math.max(0, e.armor - (e.shredT > 0 ? e.shred : 0) - (pierce || 0));
    dmg = Math.max(dmg * 0.2, dmg - armor);
  }
  e.hp -= dmg;
  if (!ignoreArmor) e.hitT = 0.06;
  if (tower) tower.dealt += dmg;
  if (e.hp <= 0) this.kill(e, tower);
};

Game.prototype.kill = function (e, tower) {
  e.alive = false;
  this.stats.kills++;
  if (tower) tower.kills++;
  var reward = Math.round(e.def.reward * this.diff.reward * (1 + this.wave * 0.02));
  this.cash += reward;
  this.fx.push({ kind: "death", x: e.x, y: e.y, t: 0, dur: 0.5, type: e.type, big: !!e.def.big });
  if (e.def.boss) {
    this.shake = 1.2;
    for (var i = 0; i < 10; i++) this.fx.push({ kind: "explosion", x: e.x + (Math.random() - 0.5) * 40, y: e.y + (Math.random() - 0.5) * 40, t: -i * 0.08, dur: 0.28 });
    this.events.push({ type: "bossDead", reward: reward });
  }
};

Game.prototype.stun = function (e, dur) {
  if (e.def.stunImmune || dur <= 0) return;
  e.stunT = Math.max(e.stunT, dur);
};

Game.prototype.inRange = function (t, range) {
  var r2 = range * range, out = [];
  for (var i = 0; i < this.enemies.length; i++) {
    var e = this.enemies[i];
    if (e.alive && e.dist > 0 && dist2(t.x, t.y, e.x, e.y) <= r2) out.push(e);
  }
  return out;
};

Game.prototype.pickTargets = function (t, n) {
  var list = this.inRange(t, t.s.range);
  if (!list.length) return list;
  var m = t.mode;
  list.sort(function (a, b) {
    if (m === "first") return b.dist - a.dist;
    if (m === "last") return a.dist - b.dist;
    if (m === "strong") return b.hp - a.hp || b.dist - a.dist;
    return dist2(t.x, t.y, a.x, a.y) - dist2(t.x, t.y, b.x, b.y);
  });
  return list.slice(0, n);
};

Game.prototype.applyGlue = function (e, s) {
  e.slowT = Math.max(e.slowT, s.slowDur);
  e.slow = Math.max(e.slowT > 0 ? e.slow : 0, s.slow);
  if (s.dot) { e.dot = Math.max(e.dotT > 0 ? e.dot : 0, s.dot); e.dotT = s.slowDur; }
  if (s.shred) { e.shred = Math.max(e.shredT > 0 ? e.shred : 0, s.shred); e.shredT = s.slowDur; }
  if (s.amp) { e.amp = s.amp; e.ampT = s.slowDur; }
  if (s.freeze && !e.def.big && e.freezeCd <= 0) { this.stun(e, s.freeze); e.freezeCd = 3; }
};

Game.prototype.explode = function (x, y, s, tower, scale) {
  scale = scale || 1;
  var r = s.splash * scale, r2 = r * r;
  for (var i = 0; i < this.enemies.length; i++) {
    var e = this.enemies[i];
    if (!e.alive || dist2(x, y, e.x, e.y) > r2) continue;
    this.damage(e, s.dmg * scale, s.pierce, tower);
    if (s.stun) this.stun(e, s.stun * scale);
    if (s.burn && !e.def.fireImmune) { e.burn = Math.max(e.burnT > 0 ? e.burn : 0, s.burn); e.burnT = 3; e.burnSrc = tower; }
  }
  this.fx.push({ kind: "explosion", x: x, y: y, t: 0, dur: 0.28, scale: Math.max(0.6, r / 18) });
};

Game.prototype.towerAttack = function (t, targets) {
  var s = t.s, self = this;
  var tg = targets[0];
  t.face = tg.x < t.x ? -1 : 1;
  t.flash = 0.12;
  if (s.proj === "bullet") {
    targets.forEach(function (e) {
      var dmg = s.dmg, crit = s.crit && Math.random() < s.crit;
      if (crit) dmg *= s.critMult;
      self.damage(e, dmg, s.pierce, t);
      if (crit && s.critStun) self.stun(e, s.critStun);
      self.fx.push({ kind: "tracer", x: t.x + t.face * 7, y: t.y, x2: e.x, y2: e.y, t: 0, dur: 0.07, crit: crit, heavy: s.dmg > 40 });
    });
    this.events.push({ type: "sfx", name: s.dmg > 40 ? "snipe" : "shoot" });
  } else if (s.proj === "shell") {
    this.projs.push({ kind: "shell", x: t.x + t.face * 7, y: t.y - 2, tx: tg.x, ty: tg.y, target: tg, speed: 140, s: s, tower: t, big: s.big });
    this.events.push({ type: "sfx", name: "cannon" });
  } else if (s.proj === "melee") {
    targets.forEach(function (e) {
      var dmg = s.dmg * (e.def.demon && s.demonMult ? s.demonMult : 1);
      self.damage(e, dmg, s.pierce, t);
      if (s.stunChance && Math.random() < s.stunChance) self.stun(e, s.stunDur);
    });
    this.fx.push({ kind: "slash", x: t.x + t.face * 6, y: t.y, t: 0, dur: 0.18, flip: t.face < 0, big: targets.length > 3 });
    this.events.push({ type: "sfx", name: "slash" });
  } else if (s.proj === "glue") {
    targets.forEach(function (e) {
      self.projs.push({ kind: s.acid ? "acid" : "glue", x: t.x + t.face * 7, y: t.y, target: e, speed: 170, s: s, tower: t });
    });
    this.events.push({ type: "sfx", name: "glue" });
  }
};

Game.prototype.smite = function (t) {
  var sm = t.s.smite;
  var list = this.pickTargets(t, 1);
  if (!list.length) return false;
  var c = list[0], r2 = sm.r * sm.r;
  for (var i = 0; i < this.enemies.length; i++) {
    var e = this.enemies[i];
    if (!e.alive || dist2(c.x, c.y, e.x, e.y) > r2) continue;
    this.damage(e, sm.dmg * (e.def.demon ? 1.5 : 1), 99, t);
    this.stun(e, sm.stun);
  }
  this.fx.push({ kind: "smite", x: c.x, y: c.y, r: sm.r, t: 0, dur: 0.5 });
  this.events.push({ type: "sfx", name: "smite" });
  return true;
};

// ------------------------------------------------------------------ boss
Game.prototype.bossThink = function (e, dt) {
  var hpPct = e.hp / e.maxHp;
  if (!e.enraged && hpPct < 0.5) {
    e.enraged = true;
    this.events.push({ type: "message", text: "The Death Reaper is ENRAGED!" });
    this.shake = 0.5;
  }
  e.castT = Math.max(0, e.castT - dt);
  e.fireT -= dt;
  if (e.fireT <= 0) {
    e.fireT = e.enraged ? 3.2 : 5.5;
    var near = this.towers.filter(function (t) { return dist2(t.x, t.y, e.x, e.y) < 130 * 130; });
    if (!near.length) near = this.towers;
    var shots = e.enraged ? 2 : 1;
    for (var i = 0; i < shots && near.length; i++) {
      var tw = near[Math.floor(Math.random() * near.length)];
      this.projs.push({ kind: "fireball", x: e.x - 12, y: e.y - 22, tower: tw, speed: 95 });
    }
    e.castT = 0.6;
    this.events.push({ type: "sfx", name: "fireball" });
  }
  e.summonT -= dt;
  if (e.summonT <= 0) {
    e.summonT = e.enraged ? 7 : 10;
    var hpMul = hpScale(this.wave, this.diffKey) * 0.6;
    var kinds = this.wave >= this.diff.waves * 0.7 ? ["demon", "demonic_beast", "imp"] : ["imp", "demon", "imp"];
    for (var k = 0; k < 3; k++) this.spawn(kinds[k], hpMul, Math.max(1, e.dist - 6 - k * 6));
    this.fx.push({ kind: "summon", x: e.x, y: e.y, t: 0, dur: 0.6 });
    e.castT = 0.6;
  }
};

Game.prototype.dropApple = function (t, quiet) {
  var golden = Math.random() < t.s.golden;
  var val = Math.round(t.s.appleVal * (golden ? 5 : 1) * this.diff.reward);
  this.cash += val;
  this.farmCash = (this.farmCash || 0) + val;
  t.earned += val;
  t.applesLeft--;
  t.flash = 0.3;
  if (!quiet) {
    this.fx.push({ kind: "apple", x: t.x + (Math.random() - 0.5) * 8, y: t.y - 4, t: 0, dur: 0.9, golden: golden, val: val });
    this.events.push({ type: "sfx", name: golden ? "gold" : "coin" });
  }
};

Game.prototype.towerShielded = function (tw) {
  for (var i = 0; i < this.towers.length; i++) {
    var o = this.towers[i];
    if (o.s.cleanse && dist2(o.x, o.y, tw.x, tw.y) <= o.s.cleanse * o.s.cleanse) return true;
  }
  return false;
};

// ------------------------------------------------------------------ update
Game.prototype.update = function (dt) {
  if (this.over) return;
  this.time += dt;
  var i, j;
  if (this.shake > 0) this.shake = Math.max(0, this.shake - dt);

  // spawning
  if (this.waveActive) {
    this.waveT += dt;
    while (this.queue.length && this.queue[0].at <= this.waveT) {
      var q = this.queue.shift();
      this.spawn(q.type, q.hpMul, 0);
    }
  }

  // buffs from aura towers
  for (i = 0; i < this.towers.length; i++) this.towers[i].buff = 0;
  for (i = 0; i < this.towers.length; i++) {
    var src = this.towers[i];
    if (!src.s.buffAura) continue;
    for (j = 0; j < this.towers.length; j++) {
      var o = this.towers[j];
      if (o !== src && dist2(o.x, o.y, src.x, src.y) <= src.s.range * src.s.range) o.buff = Math.max(o.buff, src.s.buffAura);
    }
  }

  // towers
  for (i = 0; i < this.towers.length; i++) {
    var t = this.towers[i];
    t.flash = Math.max(0, t.flash - dt);
    if (t.stunT > 0) { t.stunT -= dt; continue; }
    if (t.s.proj === "farm") {
      if (this.waveActive && t.applesLeft > 0) {
        t.appleT -= dt;
        if (t.appleT <= 0) { this.dropApple(t); t.appleT = 2.2; }
      }
      continue;
    }
    if (t.s.smite) {
      t.smiteT += dt;
      if (t.smiteT >= t.s.smite.every && this.smite(t)) t.smiteT = 0;
    }
    t.cd -= dt * (1 + t.buff);
    if (t.cd <= 0) {
      var targets = this.pickTargets(t, t.s.targets);
      if (targets.length) { this.towerAttack(t, targets); t.cd += 1 / t.s.rate; if (t.cd < 0) t.cd = 0; }
      else t.cd = 0;
    }
  }

  // projectiles
  for (i = this.projs.length - 1; i >= 0; i--) {
    var p = this.projs[i];
    var tx, ty;
    if (p.kind === "fireball") { tx = p.tower.x; ty = p.tower.y; }
    else if (p.kind === "shell") { if (p.target.alive) { p.tx = p.target.x; p.ty = p.target.y; } tx = p.tx; ty = p.ty; }
    else { if (!p.target.alive) { this.projs.splice(i, 1); continue; } tx = p.target.x; ty = p.target.y; }
    var dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy), step = p.speed * dt;
    if (d <= step + 1) {
      if (p.kind === "shell") {
        this.explode(tx, ty, p.s, p.tower, 1);
        if (p.s.cluster) for (var c = 0; c < p.s.cluster; c++) {
          var ang = (c / p.s.cluster) * Math.PI * 2 + Math.random();
          var rr = p.s.splash * (0.8 + Math.random() * 0.6);
          this.explode(tx + Math.cos(ang) * rr, ty + Math.sin(ang) * rr, p.s, p.tower, 0.45);
        }
        this.events.push({ type: "sfx", name: "boom" });
        if (p.big) this.shake = Math.max(this.shake, 0.15);
      } else if (p.kind === "fireball") {
        if (this.towers.indexOf(p.tower) >= 0) {
          if (this.towerShielded(p.tower)) this.fx.push({ kind: "shield", x: p.tower.x, y: p.tower.y, t: 0, dur: 0.5 });
          else { p.tower.stunT = 3; this.fx.push({ kind: "explosion", x: tx, y: ty, t: 0, dur: 0.28, scale: 0.8 }); }
        }
        this.events.push({ type: "sfx", name: "boom" });
      } else {
        this.damage(p.target, p.s.dmg, p.s.pierce, p.tower);
        this.applyGlue(p.target, p.s);
        this.fx.push({ kind: "splat", x: tx, y: ty, t: 0, dur: 0.25, acid: p.kind === "acid" });
      }
      this.projs.splice(i, 1);
    } else {
      p.x += dx / d * step; p.y += dy / d * step;
    }
  }

  // enemies
  for (i = 0; i < this.enemies.length; i++) {
    var e = this.enemies[i];
    if (!e.alive) continue;
    e.hitT = Math.max(0, e.hitT - dt);
    e.freezeCd -= dt;
    if (e.dotT > 0) { e.dotT -= dt; this.damage(e, e.dot * dt, 0, null, true); }
    if (e.burnT > 0 && e.alive) { e.burnT -= dt; this.damage(e, e.burn * dt, 0, e.burnSrc, true); }
    if (!e.alive) continue;
    if (e.slowT > 0) e.slowT -= dt;
    if (e.shredT > 0) e.shredT -= dt;
    if (e.ampT > 0) e.ampT -= dt;
    if (e.def.boss) this.bossThink(e, dt);
    var spd = e.def.speed * (e.def.boss && e.enraged ? 1.35 : 1);
    if (e.slowT > 0) spd *= 1 - e.slow * (1 - (e.def.slowResist || 0));
    if (e.stunT > 0) { e.stunT -= dt; spd = 0; }
    e.dist += spd * dt;
    e.anim += dt * (spd > 0 ? 1 : 0);
    var pos = this.posAt(e.dist);
    e.x = pos.x; e.y = pos.y;
    if (pos.dx) e.face = pos.dx;
    if (e.dist >= this.pathLen) {
      e.alive = false;
      var ld = e.leakDmg || e.def.dmg;
      this.lives -= ld;
      this.stats.leaked++;
      this.events.push({ type: "leak", dmg: ld, boss: !!e.def.boss });
      this.shake = Math.max(this.shake, 0.2);
      if (this.lives <= 0) {
        this.lives = 0; this.over = true;
        this.events.push({ type: "lose" });
        return;
      }
    }
  }
  this.enemies = this.enemies.filter(function (e) { return e.alive; });

  // fx aging
  for (i = this.fx.length - 1; i >= 0; i--) {
    this.fx[i].t += dt;
    if (this.fx[i].t >= this.fx[i].dur) this.fx.splice(i, 1);
  }

  // wave end
  if (this.waveActive && !this.queue.length && !this.enemies.length) {
    this.waveActive = false;
    var bonus = Math.round((100 + this.wave * 10) * this.diff.reward);
    var self2 = this, farms = this.towers.filter(function (t) { return t.s.proj === "farm"; });
    farms.forEach(function (t) { while (t.applesLeft > 0) self2.dropApple(t, true); });
    this.cash += bonus;
    var interest = 0, cashNow = this.cash;
    farms.forEach(function (t) {
      if (t.s.interest) { var g = Math.min(t.s.interestCap, Math.floor(cashNow * t.s.interest)); interest += g; t.earned += g; }
      if (t.s.lifeRegen) self2.lives += t.s.lifeRegen;
    });
    this.cash += interest;
    this.events.push({ type: "waveEnd", wave: this.wave, bonus: bonus, farm: this.farmCash + interest });
    if (this.wave >= this.diff.waves) {
      this.over = true; this.won = true;
      this.events.push({ type: "win" });
      return;
    }
    this.autoT = 1.5;
  }
  if (!this.waveActive && this.autoWave && !this.over) {
    this.autoT -= dt;
    if (this.autoT <= 0) this.startWave();
  }
};

// ------------------------------------------------------------------ save/load
Game.prototype.serialize = function () {
  return { v: 1, map: this.mapIdx, diff: this.diffKey, wave: this.wave, cash: this.cash, lives: this.lives,
    auto: this.autoWave, stats: this.stats,
    towers: this.towers.map(function (t) { return { type: t.type, tx: t.tx, ty: t.ty, a: t.a, b: t.b, spent: t.spent, mode: t.mode, dealt: Math.round(t.dealt), kills: t.kills, earned: t.earned || 0 }; }) };
};
Game.prototype.load = function (s) {
  this.wave = s.wave; this.cash = s.cash; this.lives = s.lives; this.autoWave = !!s.auto;
  if (s.stats) this.stats = s.stats;
  var self = this;
  s.towers.forEach(function (d) {
    var t = self.placeTower(d.type, d.tx, d.ty, true);
    if (!t) return;
    t.a = d.a; t.b = d.b; t.spent = d.spent; t.mode = d.mode || "first"; t.dealt = d.dealt || 0; t.kills = d.kills || 0;
    if (TOWERS[t.type].farm) t.earned = d.earned || 0;
    t.s = towerStats(t.type, t.a, t.b);
  });
  this.fx = [];
};

if (typeof module !== "undefined") module.exports = { Game: Game };
