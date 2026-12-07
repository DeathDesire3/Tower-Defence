# Tower Defence

A pixel-art tower defence game that runs in the browser. It works on phones (portrait or landscape) and on computers, and it's a static site, so it can be hosted on GitHub Pages.

**Play:** open `index.html`, or enable GitHub Pages for this repo (see below).

## The game

- **5 towers**, each with **two upgrade paths, tiers 1–5**. Crosspathing works like the classics: one path can go to tier 5 and the other only to tier 2 (5-2 or 2-5).

| Tower | Path 1 | Path 2 |
|---|---|---|
| **Soldier**: fast rifle | Marksman → Legendary Deadeye (huge crits that stun) | Rapid Fire → Minigun Commander (speeds up nearby towers) |
| **Cannon**: splash damage | Big Bombs → Doom Cannon (giant stunning blasts) | Firestorm → Firestorm Battery (bomblets + napalm) |
| **Warrior**: melee cleave | Berserker → Blood God | Paladin → Archangel (holy smite, blocks boss fireballs) |
| **Glue Man**: slows | Sticky → Glue Overlord (glues everything in range) | Corrosive → Acid Overlord (acid, armor melt, +25% damage taken) |
| **Apple Farm**: makes cash every wave | Orchard → Apple Empire (tons of apples + 2 lives a wave) | Market → Apple Tycoon (golden apples + interest on your cash) |

- **Enemies:** zombie, fast zombie, armored zombie, fire imp, brute zombie, demon, demonic beast, demonic titan.
- **Boss:** the **Demonic Brute Titan Death Reaper**. It throws fireballs that knock towers out for 3 s, summons demons, and enrages at half health. It shows up halfway through each game and again as the final boss.
- **Difficulties:** Easy (waves 1–40), Medium (waves 1–60), Hard (waves 1–100). Every 10th wave is a rush wave.
- **3 maps:** Meadow Loop, Switchback, Hell's Gate.
- **Saves after every wave** (in the browser's localStorage), so you can stop and continue later. Best results are saved for each map and difficulty.
- 1x / 2x / 3x speed, auto-start waves, and auto-pause when you switch tabs. Sound is off by default.
- Keys: `1`–`5` pick a tower, `Space` starts the next wave, `F` changes speed, `P` pauses, `Esc` cancels.
- On touch screens: tap a tower in the shop, tap a tile to preview it, then tap the same tile again to build.

## Host it on GitHub Pages

Settings → Pages → Source: **Deploy from a branch** → Branch: `main`, folder `/ (root)` → Save.
After about a minute it's live at `https://deathdesire3.github.io/tower-defence/`.

## Files

```
index.html            page + menus
style.css             layout (desktop, phone portrait, phone landscape)
js/data.js            towers, upgrades, enemies, waves, maps, difficulty numbers
js/sim.js             game logic (runs without a browser too)
js/render.js          canvas drawing, effects, particles
js/main.js            UI, touch/mouse input, sound, saving, game loop
assets/atlas.png      every sprite in one sheet (made in Aseprite)
```

No build step, no libraries.

## Art

All sprites were drawn in Aseprite through the Aseprite MCP (project `tower-defence`): 4 towers with attack frames, 8 enemies with walk cycles, the boss (2 walk frames + a fireball cast), projectiles, explosions, tiles and icons. They're packed into `assets/atlas.png`, and the frame positions are in `ATLAS` at the top of `js/data.js`.

## Balancing

The numbers in `js/data.js` were tuned with a headless bot that plays through every map and difficulty. The bot wins Easy on every map, reaches the final boss on Medium, and survives deep into Hard (it won Hard on Meadow Loop). A real player who places towers well should do better.
To make the game easier or harder, change `DIFFS` (enemy HP, cash, rewards, tower cost, boss HP) at the top of `js/data.js`.
