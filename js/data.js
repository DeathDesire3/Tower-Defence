// ---------------------------------------------------------------------------
// Game data: sprites, maps, difficulties, towers + upgrade paths, enemies, waves
// ---------------------------------------------------------------------------
var TILE = 16, COLS = 20, ROWS = 12, VIEW_W = COLS * TILE, VIEW_H = ROWS * TILE;

// Sprite atlas made in Aseprite (assets/atlas.png). w/h = one frame.
var ATLAS = {"boss":{"x":0,"y":0,"w":40,"h":40,"frames":3},"demonic_titan":{"x":121,"y":0,"w":28,"h":28,"frames":2},"brute_zombie":{"x":178,"y":0,"w":20,"h":20,"frames":2},"demonic_beast":{"x":0,"y":41,"w":20,"h":20,"frames":2},"soldier":{"x":41,"y":41,"w":16,"h":16,"frames":2},"cannon":{"x":74,"y":41,"w":16,"h":16,"frames":2},"warrior":{"x":107,"y":41,"w":16,"h":16,"frames":2},"glueman":{"x":140,"y":41,"w":16,"h":16,"frames":2},"zombie":{"x":173,"y":41,"w":16,"h":16,"frames":2},"fast_zombie":{"x":206,"y":41,"w":16,"h":16,"frames":2},"armored_zombie":{"x":0,"y":62,"w":16,"h":16,"frames":2},"imp":{"x":33,"y":62,"w":16,"h":16,"frames":2},"demon":{"x":66,"y":62,"w":16,"h":16,"frames":2},"explosion":{"x":99,"y":62,"w":16,"h":16,"frames":4},"slash":{"x":164,"y":62,"w":16,"h":16,"frames":3},"grass":{"x":0,"y":79,"w":16,"h":16,"frames":3},"path":{"x":49,"y":79,"w":16,"h":16,"frames":1},"tree":{"x":66,"y":79,"w":16,"h":16,"frames":1},"rock":{"x":83,"y":79,"w":16,"h":16,"frames":1},"bush":{"x":100,"y":79,"w":16,"h":16,"frames":1},"portal":{"x":117,"y":79,"w":16,"h":16,"frames":2},"castle":{"x":150,"y":79,"w":16,"h":16,"frames":1},"fireball":{"x":167,"y":79,"w":10,"h":10,"frames":2},"coin":{"x":188,"y":79,"w":8,"h":8,"frames":1},"heart":{"x":197,"y":79,"w":8,"h":8,"frames":1},"cannonball":{"x":206,"y":79,"w":6,"h":6,"frames":1},"glue_blob":{"x":213,"y":79,"w":6,"h":6,"frames":1},"acid_blob":{"x":220,"y":79,"w":6,"h":6,"frames":1},"apple_farm":{"x":0,"y":96,"w":16,"h":16,"frames":2},"apple":{"x":33,"y":96,"w":8,"h":8,"frames":1},"golden_apple":{"x":42,"y":96,"w":8,"h":8,"frames":1}};

// Maps: path waypoints in tile coords. First point is off-screen (spawn), last is the castle.
var MAPS = [
  { id: "meadow", name: "Meadow Loop", blurb: "Long winding road. Good for learning.",
    path: [[-1, 2], [16, 2], [16, 6], [3, 6], [3, 9], [18, 9]], seed: 3 },
  { id: "switchback", name: "Switchback", blurb: "Zig-zag valley with tight corners.",
    path: [[-1, 9], [4, 9], [4, 2], [10, 2], [10, 9], [15, 9], [15, 3], [18, 3]], seed: 7 },
  { id: "hellgate", name: "Hell's Gate", blurb: "Short path. The demons arrive fast.",
    path: [[-1, 5], [7, 5], [7, 1], [12, 1], [12, 10], [18, 10]], seed: 11 }
];

var DIFFS = {
  easy:   { name: "Easy",   waves: 40,  lives: 150, cash: 700, hp: 0.6, reward: 1.2, cost: 0.9, boss: 0.42 },
  medium: { name: "Medium", waves: 60,  lives: 100, cash: 650, hp: 0.8, reward: 1.05, cost: 1.0, boss: 0.34 },
  hard:   { name: "Hard",   waves: 100, lives: 50,  cash: 600, hp: 0.72, reward: 0.95, cost: 1.08, boss: 0.8 }
};

// ---------------------------------------------------------------------------
// Towers. Two upgrade paths, tiers 1-5. Crosspathing: one path can go to 5,
// the other only to 2 (5-2 / 2-5 like the classics).
// ---------------------------------------------------------------------------
var TOWERS = {
  soldier: {
    name: "Soldier", cost: 200, sprite: "soldier", desc: "Fast single-target rifle.",
    base: { range: 56, dmg: 6, rate: 1.8, pierce: 0, targets: 1, proj: "bullet" },
    paths: [
      { name: "Marksman", ups: [
        { name: "Long Rifle", cost: 150, desc: "+20% range", fx: function (s) { s.range *= 1.2; } },
        { name: "Hollow Points", cost: 300, desc: "+5 damage, pierces 2 armor", fx: function (s) { s.dmg += 5; s.pierce += 2; } },
        { name: "Sharpshooter", cost: 1100, desc: "x2.5 damage, 15% crits deal x3", fx: function (s) { s.dmg *= 2.5; s.crit = 0.15; s.critMult = 3; } },
        { name: "Elite Sniper", cost: 3400, desc: "+30 damage, huge range, pierces 8 armor", fx: function (s) { s.dmg += 30; s.pierce += 8; s.range += 40; s.rate *= 0.85; } },
        { name: "Legendary Deadeye", cost: 13500, desc: "x4 damage, 30% crits x4 that stun", fx: function (s) { s.dmg *= 4; s.crit = 0.3; s.critMult = 4; s.critStun = 0.4; s.rate *= 1.3; } }
      ]},
      { name: "Rapid Fire", ups: [
        { name: "Quick Hands", cost: 180, desc: "+35% attack speed", fx: function (s) { s.rate *= 1.35; } },
        { name: "Extended Mags", cost: 350, desc: "+35% attack speed", fx: function (s) { s.rate *= 1.35; } },
        { name: "Machine Gunner", cost: 1250, desc: "x2 attack speed, +2 damage", fx: function (s) { s.rate *= 2; s.dmg += 2; } },
        { name: "Heavy Gunner", cost: 3800, desc: "+8 damage, pierces 4 armor", fx: function (s) { s.dmg += 8; s.pierce += 4; s.rate *= 1.2; } },
        { name: "Minigun Commander", cost: 13000, desc: "x2.5 fire rate, +12 dmg, nearby towers attack 20% faster", fx: function (s) { s.rate *= 2.5; s.dmg += 12; s.buffAura = 0.2; } }
      ]}
    ]
  },
  cannon: {
    name: "Cannon", cost: 450, sprite: "cannon", desc: "Slow shells that blast groups.",
    base: { range: 52, dmg: 14, rate: 0.65, pierce: 2, targets: 1, splash: 20, proj: "shell" },
    paths: [
      { name: "Big Bombs", ups: [
        { name: "Bigger Shells", cost: 250, desc: "+30% blast radius", fx: function (s) { s.splash *= 1.3; } },
        { name: "Heavy Shells", cost: 450, desc: "+12 damage", fx: function (s) { s.dmg += 12; } },
        { name: "Demolisher", cost: 1500, desc: "x2 damage, blasts stun 0.3s", fx: function (s) { s.dmg *= 2; s.stun = 0.3; s.splash *= 1.15; } },
        { name: "Siege Mortar", cost: 4600, desc: "+50 damage, +40% range, bigger blast", fx: function (s) { s.dmg += 50; s.range *= 1.4; s.splash *= 1.25; } },
        { name: "Doom Cannon", cost: 16000, desc: "x3.5 damage, giant blast, stuns 0.8s", fx: function (s) { s.dmg *= 3.5; s.splash *= 1.4; s.stun = 0.8; s.pierce += 6; s.big = true; } }
      ]},
      { name: "Firestorm", ups: [
        { name: "Fast Reload", cost: 300, desc: "+30% attack speed", fx: function (s) { s.rate *= 1.3; } },
        { name: "Incendiary", cost: 550, desc: "Sets enemies on fire (4 dps)", fx: function (s) { s.burn = 4; } },
        { name: "Cluster Shells", cost: 1800, desc: "Blasts split into 4 bomblets, fire 10 dps", fx: function (s) { s.cluster = 4; s.burn = 10; } },
        { name: "Napalm", cost: 4200, desc: "Fire 40 dps, +30% attack speed", fx: function (s) { s.burn = 40; s.rate *= 1.3; } },
        { name: "Firestorm Battery", cost: 15000, desc: "x2 attack speed, fire 150 dps, 8 bomblets", fx: function (s) { s.rate *= 2; s.burn = 150; s.cluster = 8; } }
      ]}
    ]
  },
  warrior: {
    name: "Warrior", cost: 300, sprite: "warrior", desc: "Melee. Cleaves up to 3 enemies.",
    base: { range: 26, dmg: 10, rate: 1.2, pierce: 1, targets: 3, proj: "melee" },
    paths: [
      { name: "Berserker", ups: [
        { name: "Sharp Blade", cost: 200, desc: "+6 damage", fx: function (s) { s.dmg += 6; } },
        { name: "Fury", cost: 420, desc: "+40% attack speed", fx: function (s) { s.rate *= 1.4; } },
        { name: "Whirlwind", cost: 1400, desc: "Hits every enemy in range, +20% range", fx: function (s) { s.targets = 99; s.range *= 1.2; } },
        { name: "Warlord", cost: 4200, desc: "x2.5 damage, +40% attack speed", fx: function (s) { s.dmg *= 2.5; s.rate *= 1.4; } },
        { name: "Blood God", cost: 15500, desc: "x3 damage, +50% speed, +25% range", fx: function (s) { s.dmg *= 3; s.rate *= 1.5; s.range *= 1.25; } }
      ]},
      { name: "Paladin", ups: [
        { name: "Shield Bash", cost: 220, desc: "25% chance to stun for 0.6s", fx: function (s) { s.stunChance = 0.25; s.stunDur = 0.6; } },
        { name: "Holy Blade", cost: 450, desc: "x2 damage to demons", fx: function (s) { s.demonMult = 2; } },
        { name: "Crusader", cost: 1600, desc: "+15 damage, pierces 5 armor", fx: function (s) { s.dmg += 15; s.pierce += 5; } },
        { name: "Holy Champion", cost: 4500, desc: "Holy Smite every 5s: 150 area damage + stun", fx: function (s) { s.smite = { every: 5, dmg: 150, r: 40, stun: 1 }; } },
        { name: "Archangel", cost: 16000, desc: "Smite every 2s for 700. Shields nearby towers from fireballs", fx: function (s) { s.smite = { every: 2, dmg: 700, r: 52, stun: 1.2 }; s.dmg += 30; s.cleanse = 64; } }
      ]}
    ]
  },
  glueman: {
    name: "Glue Man", cost: 260, sprite: "glueman", desc: "Glue slows enemies down.",
    base: { range: 46, dmg: 2, rate: 1.0, pierce: 0, targets: 1, slow: 0.4, slowDur: 2.5, proj: "glue" },
    paths: [
      { name: "Sticky", ups: [
        { name: "Stickier Glue", cost: 180, desc: "Slows by 55%", fx: function (s) { s.slow = 0.55; } },
        { name: "Long Lasting", cost: 300, desc: "Glue lasts 4s", fx: function (s) { s.slowDur = 4; } },
        { name: "Glue Spray", cost: 1200, desc: "Glues 3 enemies at once", fx: function (s) { s.targets = 3; s.rate *= 1.2; } },
        { name: "Glue Storm", cost: 3800, desc: "Glues 6 enemies, slows by 65%", fx: function (s) { s.targets = 6; s.slow = 0.65; s.range *= 1.2; } },
        { name: "Glue Overlord", cost: 12500, desc: "Glues everything in range, 80% slow, freezes small fry 1s", fx: function (s) { s.targets = 99; s.slow = 0.8; s.freeze = 1; } }
      ]},
      { name: "Corrosive", ups: [
        { name: "Acid Mix", cost: 200, desc: "Glue burns for 5 dps", fx: function (s) { s.dot = 5; s.acid = true; } },
        { name: "Corrosion", cost: 380, desc: "Glued enemies lose 2 armor", fx: function (s) { s.shred = 2; } },
        { name: "Melting Glue", cost: 1300, desc: "Acid 15 dps, +20% attack speed", fx: function (s) { s.dot = 15; s.rate *= 1.2; } },
        { name: "Acid Rain", cost: 4300, desc: "Acid 60 dps, -5 armor, hits 2", fx: function (s) { s.dot = 60; s.shred = 5; s.targets = Math.max(s.targets, 2); } },
        { name: "Acid Overlord", cost: 14000, desc: "Acid 220 dps, hits 4, glued enemies take +25% damage", fx: function (s) { s.dot = 220; s.targets = Math.max(s.targets, 4); s.amp = 0.25; } }
      ]}
    ]
  }
};
TOWERS.apple_farm = {
  name: "Apple Farm", cost: 700, sprite: "apple_farm", desc: "Grows apples every wave. Apples = cash.", farm: true,
  base: { range: 0, dmg: 0, rate: 0, pierce: 0, targets: 0, proj: "farm", apples: 4, appleVal: 18, golden: 0, interest: 0, interestCap: 0, lifeRegen: 0 },
  paths: [
    { name: "Orchard", ups: [
      { name: "More Trees", cost: 300, desc: "+2 apples per wave", fx: function (s) { s.apples += 2; } },
      { name: "Fertilizer", cost: 600, desc: "Apples worth 50% more", fx: function (s) { s.appleVal *= 1.5; } },
      { name: "Apple Orchard", cost: 2200, desc: "+6 apples per wave", fx: function (s) { s.apples += 6; } },
      { name: "Cider Press", cost: 6000, desc: "Apples worth x2.2", fx: function (s) { s.appleVal *= 2.2; } },
      { name: "Apple Empire", cost: 18000, desc: "+10 apples worth x1.5, and +2 lives every wave", fx: function (s) { s.apples += 10; s.appleVal *= 1.5; s.lifeRegen = 2; } }
    ]},
    { name: "Market", ups: [
      { name: "Bigger Baskets", cost: 250, desc: "Apples worth 25% more", fx: function (s) { s.appleVal *= 1.25; } },
      { name: "Farm Stand", cost: 550, desc: "+1 apple, 10% are golden (worth x5)", fx: function (s) { s.apples += 1; s.golden = 0.1; } },
      { name: "Golden Grove", cost: 2400, desc: "25% golden apples", fx: function (s) { s.golden = 0.25; } },
      { name: "Apple Bank", cost: 5500, desc: "6% interest on your cash each wave (max $800)", fx: function (s) { s.interest = 0.06; s.interestCap = 800; } },
      { name: "Apple Tycoon", cost: 16000, desc: "40% golden apples, 10% interest (max $3000)", fx: function (s) { s.golden = 0.4; s.interest = 0.1; s.interestCap = 3000; } }
    ]}
  ]
};
var TOWER_ORDER = ["soldier", "cannon", "warrior", "glueman", "apple_farm"];

function canTier(a, b) { return a <= 5 && b <= 5 && !(a > 2 && b > 2); }

function towerStats(type, a, b) {
  var T = TOWERS[type], s = {};
  for (var k in T.base) s[k] = T.base[k];
  for (var i = 0; i < a; i++) T.paths[0].ups[i].fx(s);
  for (var j = 0; j < b; j++) T.paths[1].ups[j].fx(s);
  return s;
}

// ---------------------------------------------------------------------------
// Enemies
// ---------------------------------------------------------------------------
var ENEMIES = {
  zombie:         { name: "Zombie", hp: 22, speed: 20, armor: 0, reward: 4, dmg: 1, cost: 1 },
  fast_zombie:    { name: "Fast Zombie", hp: 15, speed: 40, armor: 0, reward: 4, dmg: 1, cost: 1.2 },
  armored_zombie: { name: "Armored Zombie", hp: 36, speed: 17, armor: 3, reward: 6, dmg: 2, cost: 2.2 },
  imp:            { name: "Fire Imp", hp: 20, speed: 34, armor: 0, reward: 5, dmg: 1, cost: 2, demon: true, fireImmune: true },
  brute_zombie:   { name: "Brute Zombie", hp: 130, speed: 13, armor: 1, reward: 14, dmg: 4, cost: 6 },
  demon:          { name: "Demon", hp: 80, speed: 23, armor: 2, reward: 10, dmg: 3, cost: 5, demon: true },
  demonic_beast:  { name: "Demonic Beast", hp: 130, speed: 29, armor: 2, reward: 18, dmg: 5, cost: 9, demon: true },
  demonic_titan:  { name: "Demonic Titan", hp: 1000, speed: 10, armor: 6, reward: 60, dmg: 15, cost: 45, demon: true, stunImmune: true, slowResist: 0.5, big: true },
  boss:           { name: "Demonic Brute Titan Death Reaper", hp: 8000, speed: 6, armor: 8, reward: 1000, dmg: 9999, demon: true, stunImmune: true, slowResist: 0.7, big: true, boss: true }
};
// [type, equivalent wave (out of 100) when it starts appearing, base weight]
var UNLOCK = [["zombie", 1, 1], ["fast_zombie", 3, 0.6], ["armored_zombie", 6, 0.7], ["imp", 8, 0.6],
              ["brute_zombie", 11, 0.7], ["demon", 15, 0.8], ["demonic_beast", 21, 0.7], ["demonic_titan", 30, 0.15]];

function rng(seed) {
  var t = seed >>> 0;
  return function () {
    t += 0x6D2B79F5;
    var r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function hpScale(w, diffKey) {
  return (1 + 0.05 * (w - 1) + 0.0032 * (w - 1) * (w - 1)) * DIFFS[diffKey].hp;
}

function isBossWave(w, diffKey) {
  var N = DIFFS[diffKey].waves;
  return w === N || w === Math.round(N / 2);
}

// Returns { spawns: [{type, at(seconds), hpMul}], label }
// "e" is progress on a 1-100 scale so every difficulty meets every enemy type.
function waveProgress(w, diffKey) {
  return Math.min(100, w * Math.pow(100 / DIFFS[diffKey].waves, 0.45));
}
function makeWave(w, diffKey) {
  var D = DIFFS[diffKey], N = D.waves;
  var e = waveProgress(w, diffKey);
  var R = rng(w * 977 + N * 31 + 5);
  var hpMul = hpScale(w, diffKey);
  var rush = w % 10 === 0 && w !== N && w !== Math.round(N / 2);
  var boss = isBossWave(w, diffKey);
  var label = rush ? "RUSH WAVE" : boss ? (w === N ? "FINAL BOSS" : "BOSS WAVE") : "";
  var avail = [];
  UNLOCK.forEach(function (u) {
    if (e < u[1]) return;
    var wt = u[2];
    if (u[0] === "zombie") wt = Math.max(0.15, 1 - e / 55);
    if ((u[0] === "fast_zombie" || u[0] === "armored_zombie") && e > 70) wt *= 0.5;
    if (u[0] === "demonic_titan") wt = 0.06 + e / 600;
    if (rush && !(u[0] === "fast_zombie" || u[0] === "imp" || u[0] === "demonic_beast")) wt = 0;
    if (rush && u[0] === "demonic_beast") wt = e / 160;
    if (u[1] > e - 4 && u[0] !== "zombie") wt *= 1.25; // new enemy: show it off
    if (wt > 0) avail.push([u[0], wt]);
  });
  var count = Math.round((9 + e * 0.5) * (rush ? 1.5 : 1) * (boss ? 0.6 : 1));
  var titans = 0, maxTitans = Math.max(1, Math.floor(e / 22));
  var gap = Math.max(0.3, 1.0 - e * 0.0068) * (rush ? 0.55 : 1);
  var spawns = [], t = 0;
  while (spawns.length < count) {
    var tot = 0; avail.forEach(function (a) { tot += a[1]; });
    var r = R() * tot, pick = avail[0][0];
    for (var i = 0; i < avail.length; i++) { r -= avail[i][1]; if (r <= 0) { pick = avail[i][0]; break; } }
    if (pick === "demonic_titan" && titans >= maxTitans) continue;
    var n = pick === "demonic_titan" ? 1 : 3 + Math.floor(R() * 5);
    for (var k = 0; k < n && spawns.length < count; k++) {
      if (pick === "demonic_titan") titans++;
      spawns.push({ type: pick, at: t, hpMul: hpMul });
      t += gap * (ENEMIES[pick].big ? 2.5 : ENEMIES[pick].cost >= 5 ? 1.4 : 1);
    }
    t += gap * 1.5;
  }
  if (boss) spawns.push({ type: "boss", at: t + 2, hpMul: hpMul * D.boss * (w === N ? 1 : 0.35) });
  return { spawns: spawns, label: label };
}

if (typeof module !== "undefined") {
  module.exports = { TILE: TILE, COLS: COLS, ROWS: ROWS, VIEW_W: VIEW_W, VIEW_H: VIEW_H, ATLAS: ATLAS, MAPS: MAPS, DIFFS: DIFFS,
    TOWERS: TOWERS, TOWER_ORDER: TOWER_ORDER, canTier: canTier, towerStats: towerStats, ENEMIES: ENEMIES,
    UNLOCK: UNLOCK, rng: rng, waveProgress: waveProgress, hpScale: hpScale, makeWave: makeWave, isBossWave: isBossWave };
}
