// ---------------------------------------------------------------------------
// UI, input, sound, saving and the main loop.
// ---------------------------------------------------------------------------
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var SAVE_KEY = "td-save-v1", REC_KEY = "td-records-v1", PREF_KEY = "td-prefs-v1";
  var STEP = 1 / 60;

  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  var game = null, R = null, atlas = new Image();
  var ui = { selected: null, placing: null, ghost: null, reduceMotion: false };
  var speed = 1, paused = false, acc = 0, last = 0;
  var prefs = store.get(PREF_KEY) || { sound: false, map: 0, diff: "easy" };
  var menuChoice = { map: prefs.map || 0, diff: prefs.diff || "easy" };
  try { ui.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

  // ---------------------------------------------------------------- sound
  var AC = null, noiseBuf = null, lastSfx = {};
  function audio() {
    if (!AC) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      AC = new C();
      noiseBuf = AC.createBuffer(1, AC.sampleRate * 0.5, AC.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (AC.state === "suspended") AC.resume();
    return AC;
  }
  function tone(type, f1, f2, dur, vol, delay) {
    var a = audio(); if (!a) return;
    var t0 = a.currentTime + (delay || 0);
    var o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol, freq, type) {
    var a = audio(); if (!a) return;
    var s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t0 = a.currentTime;
    s.buffer = noiseBuf; f.type = type || "lowpass"; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(a.destination); s.start(t0); s.stop(t0 + dur);
  }
  function sfx(name) {
    if (!prefs.sound) return;
    var now = performance.now();
    if (lastSfx[name] && now - lastSfx[name] < 70) return;
    lastSfx[name] = now;
    switch (name) {
      case "shoot": tone("square", 900, 420, 0.05, 0.025); break;
      case "snipe": tone("square", 1400, 180, 0.12, 0.04); break;
      case "cannon": noise(0.12, 0.08, 900); break;
      case "boom": noise(0.3, 0.12, 500); break;
      case "slash": noise(0.07, 0.05, 3000, "highpass"); break;
      case "glue": tone("sine", 320, 140, 0.09, 0.05); break;
      case "smite": tone("triangle", 600, 1400, 0.35, 0.06); break;
      case "fireball": tone("sawtooth", 260, 80, 0.35, 0.05); break;
      case "leak": tone("square", 220, 90, 0.25, 0.05); break;
      case "place": tone("triangle", 400, 600, 0.1, 0.05); break;
      case "coin": tone("square", 1100, 1700, 0.07, 0.025); break;
      case "gold": tone("triangle", 1300, 2100, 0.12, 0.05); tone("triangle", 1700, 2600, 0.12, 0.04, 0.07); break;
      case "upgrade": tone("triangle", 500, 700, 0.1, 0.05); tone("triangle", 750, 1000, 0.12, 0.05, 0.08); break;
      case "wave": tone("triangle", 392, 392, 0.1, 0.05); tone("triangle", 523, 523, 0.14, 0.05, 0.1); break;
      case "roar": tone("sawtooth", 110, 45, 1.2, 0.09); noise(1.0, 0.08, 300); break;
      case "win": [523, 659, 784, 1046].forEach(function (f, i) { tone("triangle", f, f, 0.25, 0.06, i * 0.15); }); break;
      case "lose": [392, 330, 262, 196].forEach(function (f, i) { tone("square", f, f, 0.3, 0.04, i * 0.2); }); break;
    }
  }

  // ---------------------------------------------------------------- banners
  var bannerT = null, toastT = null;
  function banner(html, cls, ms) {
    var b = $("banner");
    b.className = "show " + (cls || "");
    b.innerHTML = html;
    clearTimeout(bannerT);
    bannerT = setTimeout(function () { b.className = cls || ""; }, ms || 1800);
  }
  function toast(text) {
    var t = $("toast");
    t.textContent = text; t.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove("show"); }, 1600);
  }
  function fmt(n) {
    n = Math.floor(n);
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + "M";
    if (n >= 1e4) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + "k";
    return String(n);
  }

  // ---------------------------------------------------------------- layout
  function fit() {
    var st = $("stage"), cv = $("cv");
    var portrait = window.matchMedia("(orientation: portrait)").matches;
    var w = st.clientWidth - 12, h = st.clientHeight - 12;
    if (portrait) {
      w = document.documentElement.clientWidth - 12;
      h = Math.min(window.innerHeight * 0.55, w * VIEW_H / VIEW_W);
    }
    var s = Math.max(1, Math.min(w / VIEW_W, h / VIEW_H));
    cv.style.width = Math.floor(VIEW_W * s) + "px";
    cv.style.height = Math.floor(VIEW_H * s) + "px";
  }

  // ---------------------------------------------------------------- shop
  var shopIcons = {};
  function buildShop() {
    var el = $("shop");
    el.innerHTML = "";
    TOWER_ORDER.forEach(function (type, i) {
      var T = TOWERS[type];
      var b = document.createElement("button");
      b.className = "shop-item";
      b.dataset.type = type;
      b.title = T.name + " - " + T.desc + " (key " + (i + 1) + ")";
      var ic = R.icon(T.sprite, 48);
      shopIcons[type] = ic;
      b.appendChild(ic);
      var lab = document.createElement("span");
      lab.className = "label";
      lab.innerHTML = "<span>" + T.name + "</span><span class='price'></span>";
      b.appendChild(lab);
      b.addEventListener("click", function () { startPlacing(type); });
      el.appendChild(b);
    });
  }
  function refreshShop() {
    var items = $("shop").children;
    for (var i = 0; i < items.length; i++) {
      var type = items[i].dataset.type, cost = game.price(TOWERS[type].cost);
      items[i].querySelector(".price").textContent = "$" + cost;
      items[i].classList.toggle("poor", game.cash < cost);
      items[i].classList.toggle("sel", ui.placing === type);
    }
  }

  function startPlacing(type) {
    audio();
    if (ui.placing === type) { cancelPlacing(); return; }
    ui.placing = type; ui.selected = null; ui.ghost = null;
    infoKey = ""; renderInfo();
  }
  function cancelPlacing() { ui.placing = null; ui.ghost = null; infoKey = ""; renderInfo(); }

  // ---------------------------------------------------------------- tower info panel
  var infoKey = "";
  function renderInfo() {
    var el = $("info");
    if (ui.placing) {
      var T = TOWERS[ui.placing];
      var key = "p" + ui.placing;
      if (key === infoKey) return; infoKey = key;
      el.innerHTML = "<div class='hint'><b>" + T.name + "</b>: " + T.desc +
        "<br>Tap a grass tile to see it, tap again to build. <button class='btn' id='btnCancel'>Cancel</button></div>";
      $("btnCancel").onclick = cancelPlacing;
      return;
    }
    var t = ui.selected;
    if (!t) {
      var k0 = "none" + (game.wave === 0);
      if (k0 === infoKey) return; infoKey = k0;
      el.innerHTML = game.wave === 0
        ? "<div class='hint'>Pick a tower from the shop and place it next to the path, then start the wave. <b>Tap any tower</b> to upgrade it.</div>"
        : "<div class='hint'>Tap a tower on the map to upgrade or sell it.</div>";
      return;
    }
    var ia = game.upgradeInfo(t, 0), ib = game.upgradeInfo(t, 1);
    var key2 = [t.id, t.a, t.b, t.mode, ia.ok, ib.ok, game.cash >= (ia.cost || 0), Math.floor(t.dealt / 500), t.kills, Math.floor((t.earned || 0) / 50)].join("|");
    if (key2 === infoKey) return; infoKey = key2;
    var Tt = TOWERS[t.type], s = t.s, stats;
    if (Tt.farm) {
      stats = "APPLES <b>" + Math.round(s.apples) + "/wave</b> · <b>$" + Math.round(s.appleVal * game.diff.reward) + "</b> each";
      if (s.golden) stats += " · GOLDEN <b>" + Math.round(s.golden * 100) + "%</b>";
      if (s.interest) stats += " · INTEREST <b>" + Math.round(s.interest * 100) + "%</b> (max $" + s.interestCap + ")";
      if (s.lifeRegen) stats += " · <b>+" + s.lifeRegen + " lives</b>/wave";
      stats += "<br>Earned <b>$" + fmt(t.earned || 0) + "</b>";
    } else {
      stats = "DMG <b>" + fmt(s.dmg) + "</b> · RATE <b>" + s.rate.toFixed(1) + "/s</b> · RANGE <b>" + Math.round(s.range) + "</b>";
      if (s.splash) stats += " · BLAST <b>" + Math.round(s.splash) + "</b>";
      if (s.slow) stats += " · SLOW <b>" + Math.round(s.slow * 100) + "%</b>";
      if (s.pierce) stats += " · PIERCE <b>" + s.pierce + "</b>";
      stats += "<br>Damage dealt <b>" + fmt(t.dealt) + "</b> · Kills <b>" + t.kills + "</b>";
    }
    var html = "<div class='tinfo'><div class='thead'><span id='tIcon'></span><div class='grow'><div class='tname'>" + Tt.name +
      "</div><div class='ttier'>" + t.a + "-" + t.b + "</div></div>" + (Tt.farm ? "" : "<button class='btn' id='btnMode' title='Targeting'>" +
      ({ first: "First", last: "Last", strong: "Strong", close: "Close" })[t.mode] + "</button>") + "</div>" +
      "<div class='tstats'>" + stats + "</div><div class='paths'>";
    [0, 1].forEach(function (p) {
      var info = p === 0 ? ia : ib, tier = p === 0 ? t.a : t.b, P = Tt.paths[p];
      html += "<div class='path " + (p ? "pb" : "pa") + "'><div class='pname'>" + P.name + "</div><div class='pips'>";
      for (var i = 0; i < 5; i++) html += "<span class='pip" + (i < tier ? " on" : "") + "'></span>";
      html += "</div>";
      if (info.reason === "MAX") html += "<button class='upg max' disabled><span class='uname'>" + P.ups[4].name + "</span><span class='udesc'>Maxed out!</span></button>";
      else if (info.reason === "LOCKED") html += "<button class='upg locked' disabled><span class='uname'>" + info.up.name + "</span><span class='udesc'>Path closed: the other path is past tier 2.</span></button>";
      else html += "<button class='upg" + (info.ok ? "" : " poor") + (tier === 4 ? " t5" : "") + "' data-p='" + p + "'><span class='uname'>" + info.up.name +
        "</span><span class='udesc'>" + info.up.desc + "</span><span class='ucost'>$" + info.cost + "</span></button>";
      html += "</div>";
    });
    html += "</div><div class='trow'><button class='btn sell' id='btnSell'>Sell $" + game.sellValue(t) + "</button><button class='btn' id='btnClose'>Close</button></div></div>";
    el.innerHTML = html;
    $("tIcon").appendChild(R.icon(Tt.sprite, 48));
    el.querySelectorAll(".upg[data-p]").forEach(function (b) {
      b.onclick = function () {
        if (game.upgrade(t, +b.dataset.p)) { sfx("upgrade"); infoKey = ""; renderInfo(); }
        else toast("Not enough cash");
      };
    });
    if ($("btnMode")) $("btnMode").onclick = function () {
      var order = ["first", "last", "strong", "close"];
      t.mode = order[(order.indexOf(t.mode) + 1) % 4]; infoKey = ""; renderInfo();
    };
    $("btnSell").onclick = function () {
      game.sell(t); ui.selected = null; infoKey = ""; renderInfo(); toast("Sold");
    };
    $("btnClose").onclick = function () { ui.selected = null; infoKey = ""; renderInfo(); };
  }

  // ---------------------------------------------------------------- HUD
  var hudCache = {};
  function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
  function updateHud() {
    setText("lives", String(game.lives));
    setText("cash", fmt(game.cash));
    setText("wave", String(game.wave));
    setText("waves", String(game.diff.waves));
    var bw = $("btnWave");
    var label = game.over ? "Game over" : game.waveActive ? "Wave " + game.wave + " in progress" :
      "▶ Start wave " + (game.wave + 1) + (isBossWave(game.wave + 1, game.diffKey) ? " (BOSS)" : "");
    if (hudCache.waveBtn !== label) { hudCache.waveBtn = label; bw.textContent = label; }
    bw.disabled = game.waveActive || game.over;
    $("chkAuto").checked = game.autoWave;
    refreshShop();
    renderInfo();
  }

  // ---------------------------------------------------------------- input
  function toTile(ev) {
    var r = $("cv").getBoundingClientRect();
    var x = (ev.clientX - r.left) / r.width * VIEW_W, y = (ev.clientY - r.top) / r.height * VIEW_H;
    return { tx: Math.floor(x / TILE), ty: Math.floor(y / TILE) };
  }
  function onPointerMove(ev) {
    if (!game || !ui.placing || ev.pointerType !== "mouse") return;
    var p = toTile(ev);
    if (p.tx >= 0 && p.ty >= 0 && p.tx < COLS && p.ty < ROWS) ui.ghost = { type: ui.placing, tx: p.tx, ty: p.ty };
  }
  function onPointerUp(ev) {
    if (!game || game.over) return;
    audio();
    var p = toTile(ev);
    if (p.tx < 0 || p.ty < 0 || p.tx >= COLS || p.ty >= ROWS) return;
    if (ui.placing) {
      var same = ui.ghost && ui.ghost.tx === p.tx && ui.ghost.ty === p.ty;
      if (same || ev.pointerType === "mouse") {
        if (!game.canPlace(p.tx, p.ty)) { toast("Can't build there"); return; }
        var cost = game.price(TOWERS[ui.placing].cost);
        if (game.cash < cost) { toast("Need $" + cost); return; }
        var t = game.placeTower(ui.placing, p.tx, p.ty);
        if (t) {
          sfx("place");
          var keep = ev.shiftKey;
          var type = ui.placing;
          ui.placing = keep ? type : null; ui.ghost = null;
          ui.selected = keep ? null : t;
          infoKey = ""; renderInfo();
        }
      } else {
        ui.ghost = { type: ui.placing, tx: p.tx, ty: p.ty };
      }
      return;
    }
    var tw = game.towerAt(p.tx, p.ty);
    ui.selected = tw && tw !== ui.selected ? tw : null;
    infoKey = ""; renderInfo();
  }

  function setSpeed(s) { speed = s; $("btnSpeed").textContent = s + "x"; $("btnSpeed").classList.toggle("on", s > 1); }
  function setPaused(p) {
    paused = p;
    $("btnPause").textContent = p ? "▶" : "II";
    $("btnPause").classList.toggle("on", p);
    $("pauseNote").classList.toggle("hidden", !p || !game || game.over);
  }

  // ---------------------------------------------------------------- events from the sim
  function handleEvents() {
    var evs = game.events;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      switch (e.type) {
        case "sfx": sfx(e.name); break;
        case "waveStart":
          banner("WAVE " + e.wave + (e.label ? "<span class='small'>" + e.label + "</span>" : ""), "", 1500);
          sfx("wave"); break;
        case "boss":
          banner("THE DEMONIC BRUTE TITAN\nDEATH REAPER\n<span class='small'>has risen. Fireballs incoming.</span>", "boss", 3200);
          sfx("roar"); break;
        case "bossDead":
          banner("REAPER DEFEATED!<span class='small'>+$" + e.reward + "</span>", "", 2500); break;
        case "message": banner(e.text, "boss", 2000); sfx("roar"); break;
        case "leak":
          sfx("leak");
          var st = $("stLives"); st.classList.add("flash"); setTimeout(function () { st.classList.remove("flash"); }, 300);
          break;
        case "waveEnd":
          toast("Wave " + e.wave + " cleared  +$" + e.bonus + (e.farm ? "  \uD83C\uDF4E +$" + e.farm : ""));
          if (!game.over) store.set(SAVE_KEY, game.serialize());
          break;
        case "win": endGame(true); break;
        case "lose": endGame(false); break;
      }
    }
    game.events.length = 0;
  }

  // ---------------------------------------------------------------- records + end
  function recKey(m, d) { return MAPS[m].id + "-" + d; }
  function records() { return store.get(REC_KEY) || {}; }
  function saveRecord(won) {
    var r = records(), k = recKey(game.mapIdx, game.diffKey), cur = r[k] || { best: 0, won: false };
    cur.best = Math.max(cur.best, won ? game.diff.waves : Math.max(0, game.wave - 1));
    cur.won = cur.won || won;
    r[k] = cur; store.set(REC_KEY, r);
  }
  function endGame(won) {
    saveRecord(won);
    store.del(SAVE_KEY);
    sfx(won ? "win" : "lose");
    setPaused(false);
    var best = game.towers.slice().sort(function (a, b) { return b.dealt - a.dealt; })[0];
    $("endCard").innerHTML = "<h1 class='" + (won ? "win" : "lose") + "'>" + (won ? "VICTORY!" : "DEFEAT") + "</h1>" +
      "<p class='sub'>" + (won ? "The Demonic Brute Titan Death Reaper is no more." : "The horde broke through on wave " + game.wave + ".") + "</p>" +
      "<div class='end-stats'><div>Map<br><b>" + game.map.name + "</b></div><div>Difficulty<br><b>" + game.diff.name + "</b></div>" +
      "<div>Waves<br><b>" + (won ? game.wave : game.wave - 1) + " / " + game.diff.waves + "</b></div><div>Kills<br><b>" + fmt(game.stats.kills) + "</b></div>" +
      (best ? "<div>MVP tower<br><b>" + TOWERS[best.type].name + " " + best.a + "-" + best.b + "</b></div><div>MVP damage<br><b>" + fmt(best.dealt) + "</b></div>" : "") +
      "</div><div class='end-row'><button class='big' id='btnAgain'>Play again</button><button class='big' id='btnToMenu' style='background:#4a3a5c'>Menu</button></div>";
    setTimeout(function () { $("endScreen").classList.remove("hidden"); }, 900);
    $("btnAgain").onclick = function () { $("endScreen").classList.add("hidden"); newGame(game.mapIdx, game.diffKey, null); };
    $("btnToMenu").onclick = function () { $("endScreen").classList.add("hidden"); showMenu(); };
  }

  // ---------------------------------------------------------------- menu
  var thumbs = {};
  function showMenu(live) {
    live = live === true;
    setPaused(true);
    $("pauseNote").classList.add("hidden");
    if (game && !game.over && game.wave > 0) store.set(SAVE_KEY, game.serialize());
    var save = store.get(SAVE_KEY);
    var cb = $("continueBox");
    cb.innerHTML = "";
    if (live && game && !game.over && (game.wave > 0 || game.towers.length)) {
      var rb = document.createElement("button");
      rb.className = "big";
      rb.innerHTML = "Resume: " + game.map.name + " · " + game.diff.name + " · wave " + game.wave;
      rb.onclick = function () { hideMenu(); setPaused(false); };
      cb.appendChild(rb);
    } else if (save && MAPS[save.map] && DIFFS[save.diff]) {
      var b = document.createElement("button");
      b.className = "big";
      b.innerHTML = "Continue: " + MAPS[save.map].name + " · " + DIFFS[save.diff].name + " · wave " + (save.wave + 1);
      b.onclick = function () { hideMenu(); newGame(save.map, save.diff, save); };
      cb.appendChild(b);
    }
    var recs = records();
    var ml = $("mapList"); ml.innerHTML = "";
    MAPS.forEach(function (m, i) {
      var b = document.createElement("button");
      b.className = "card-btn" + (menuChoice.map === i ? " sel" : "");
      if (!thumbs[i]) thumbs[i] = R.thumb(new Game(i, "easy"), 160);
      var c = document.createElement("canvas");
      c.width = thumbs[i].width; c.height = thumbs[i].height;
      c.getContext("2d").drawImage(thumbs[i], 0, 0);
      b.appendChild(c);
      var t = document.createElement("div");
      t.innerHTML = "<div class='cname'>" + m.name + "</div><div class='cdesc'>" + m.blurb + "</div>";
      b.appendChild(t);
      b.onclick = function () { menuChoice.map = i; showMenuChoices(); };
      ml.appendChild(b);
    });
    showMenuChoices();
    $("menu").classList.remove("hidden");
  }
  function showMenuChoices() {
    var ml = $("mapList").children;
    for (var i = 0; i < ml.length; i++) ml[i].classList.toggle("sel", i === menuChoice.map);
    var recs = records();
    var dl = $("diffList"); dl.innerHTML = "";
    ["easy", "medium", "hard"].forEach(function (d) {
      var D = DIFFS[d], r = recs[recKey(menuChoice.map, d)];
      var b = document.createElement("button");
      b.className = "card-btn" + (menuChoice.diff === d ? " sel" : "");
      b.innerHTML = "<div class='cname'>" + D.name + "</div><div class='cdesc'>" + D.waves + " waves · " + D.lives + " lives<br>$" + D.cash + " to start</div>" +
        "<div class='rec'>" + (r ? (r.won ? "★ Beaten" : "Best: wave " + r.best) : "&nbsp;") + "</div>";
      b.onclick = function () { menuChoice.diff = d; showMenuChoices(); };
      dl.appendChild(b);
    });
  }
  function hideMenu() { $("menu").classList.add("hidden"); }

  function newGame(mapIdx, diffKey, save) {
    game = new Game(mapIdx, diffKey, save);
    ui.selected = null; ui.placing = null; ui.ghost = null;
    infoKey = ""; hudCache = {};
    prefs.map = mapIdx; prefs.diff = diffKey; store.set(PREF_KEY, prefs);
    if (!save) store.del(SAVE_KEY);
    setSpeed(1); setPaused(false);
    banner(game.map.name + "<span class='small'>" + game.diff.name + " · " + game.diff.waves + " waves</span>", "", 1800);
    updateHud();
    fit();
  }

  // ---------------------------------------------------------------- loop
  function frame(now) {
    var dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    if (game) {
      if (!paused && !game.over) {
        acc += dt * speed;
        var steps = 0;
        while (acc >= STEP && steps < 12) { game.update(STEP); acc -= STEP; steps++; }
        if (steps >= 12) acc = 0;
      }
      handleEvents();
      if (ui.selected && game.towers.indexOf(ui.selected) < 0) { ui.selected = null; infoKey = ""; }
      R.draw(game, ui, paused || game.over ? 0 : dt * speed);
      updateHud();
    }
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------- wiring
  function init() {
    R = new Renderer($("cv"), atlas);
    buildShop();
    $("cv").addEventListener("pointermove", onPointerMove);
    $("cv").addEventListener("pointerup", onPointerUp);
    $("cv").addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") ui.ghost = null; });
    $("cv").addEventListener("contextmenu", function (e) { e.preventDefault(); cancelPlacing(); ui.selected = null; });
    $("btnWave").onclick = function () { audio(); if (game.startWave()) { ui.ghost = ui.placing ? ui.ghost : null; } };
    $("chkAuto").onchange = function () { game.autoWave = this.checked; };
    $("btnSpeed").onclick = function () { setSpeed(speed === 1 ? 2 : speed === 2 ? 3 : 1); };
    $("btnPause").onclick = function () { setPaused(!paused); };
    $("btnSound").onclick = function () {
      prefs.sound = !prefs.sound; store.set(PREF_KEY, prefs);
      $("btnSound").innerHTML = prefs.sound ? "&#128266;" : "&#128263;";
      if (prefs.sound) { audio(); sfx("place"); }
    };
    $("btnSound").innerHTML = prefs.sound ? "&#128266;" : "&#128263;";
    $("btnMenu").onclick = function () { showMenu(true); };
    // fullscreen (Android/desktop; iPhone Safari has no page fullscreen, use Add to Home Screen)
    var root = document.documentElement;
    var canFull = !!(root.requestFullscreen || root.webkitRequestFullscreen);
    var standalone = window.matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches || navigator.standalone;
    if (!canFull || standalone) $("btnFull").classList.add("hidden");
    function isFull() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
    $("btnFull").onclick = function () {
      if (isFull()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
      var p = (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: "hide" });
      if (p && p.then) p.then(function () {
        try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(function () {}); } catch (e) {}
      }).catch(function () { toast("Fullscreen not allowed here"); });
    };
    function onFull() { $("btnFull").classList.toggle("on", isFull()); setTimeout(fit, 150); }
    document.addEventListener("fullscreenchange", onFull);
    document.addEventListener("webkitfullscreenchange", onFull);
    $("btnStart").onclick = function () { audio(); hideMenu(); newGame(menuChoice.map, menuChoice.diff, null); };
    document.addEventListener("keydown", function (e) {
      if (!game || !$("menu").classList.contains("hidden")) return;
      if (e.key >= "1" && e.key <= "5") startPlacing(TOWER_ORDER[+e.key - 1]);
      else if (e.key === "Escape") { cancelPlacing(); ui.selected = null; infoKey = ""; }
      else if (e.key === " ") { e.preventDefault(); game.startWave(); }
      else if (e.key === "f" || e.key === "F") $("btnSpeed").click();
      else if (e.key === "p" || e.key === "P") setPaused(!paused);
    });
    document.addEventListener("visibilitychange", function () { if (document.hidden && game && !game.over) setPaused(true); });
    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", function () { setTimeout(fit, 200); });
    // a game in the background while the menu is up
    game = new Game(menuChoice.map, menuChoice.diff, null);
    fit();
    showMenu();
    requestAnimationFrame(frame);
  }

  // handy for debugging from the browser console: TD.game()
  window.TD = { game: function () { return game; }, ui: ui };

  atlas.onload = init;
  atlas.onerror = function () { document.body.innerHTML = "<p style='padding:20px'>Could not load assets/atlas.png</p>"; };
  atlas.src = "assets/atlas.png";
})();
