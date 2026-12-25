# Thief Chaser

![Thief Chaser](photo/title-cover.jpg)

An endless runner chase game built with **React**, **Vite**, **Three.js**, and **Web Audio API**. Sprint along a continuous winding road through City, Forest, Hills, and Bridge environments, dodge obstacles, collect throwable objects, and catch all 10 unique thieves!

---

## Features

- **Single Continuous Winding Road** ([`RoadPath.js`](src/game/world/RoadPath.js), [`RoadSegment.js`](src/game/world/RoadSegment.js)): Seamless transitions across City Road, Curved City (`90°` turns), Giant Forest, Hill Road, Bridge Road, and New City with recycled segments and zero path breaks.
- **10 Unique Thief Progression & Loot Relay** ([`ThiefCatalog.js`](src/game/entities/ThiefCatalog.js), [`LootRelayManager.js`](src/game/systems/LootRelayManager.js)):
  - Chase and defeat all 10 bandits sequentially (`Classic Thief` through `Master Thief`), then unlock Endless Mode.
  - When a thief is caught, his loot sack is tossed ahead to the incoming bandit to continue the chase seamlessly.
- **Collectibles, Throwing & Combat** ([`CollectibleManager.js`](src/game/systems/CollectibleManager.js), [`ProjectileManager.js`](src/game/systems/ProjectileManager.js)):
  - Auto-pickup **Plastic Bottle** (`8` dmg), **Ball** (`12` dmg), **Wooden Stick** (`15` dmg), and **Brick** (`20` dmg) into the hero's hand.
  - Smooth curved-path projectile homing with hit reactions and particle bursts.
- **Obstacles, Health & Medkits** ([`ObstacleManager.js`](src/game/systems/ObstacleManager.js), [`MedicineManager.js`](src/game/systems/MedicineManager.js), [`HealthSystem.js`](src/game/systems/HealthSystem.js)):
  - Swept collision against `Traffic Cone`, `Road Barrier`, `Heavy Roadblock` (jump to clear), and `Overhead Gate` (slide to clear) — hitting any un-cleared obstacle ends the run immediately.
  - Gradual running stamina drain countered by spaced Green Medicine pickups (`+15`, `+30`, `+50` HP).
- **Road Coins & Rare Diamonds** ([`RewardManager.js`](src/game/systems/RewardManager.js), [`RewardModels.js`](src/game/world/RewardModels.js)):
  - Frequent Gold Coin trails (`+10` score each) saved to persistent wallet storage.
  - Ultra-rare Diamonds (`+150` score) that allow you to **Continue Chase (`1` Diamond)** from the Game Over screen with full HP and a temporary `2.6s` invulnerability shield.
- **Responsive Desktop & Mobile Controls** ([`InputController.js`](src/game/systems/InputController.js), [`CameraController.js`](src/game/systems/CameraController.js)):
  - Dynamic portrait and widescreen camera framing, circular live mini-map radar ([`MinimapRadar.jsx`](src/components/MinimapRadar.jsx)), Web Audio music/SFX synthesizer ([`AudioSystem.js`](src/game/systems/AudioSystem.js)), and persistent settings/scores via `localStorage`.

---

## Controls

| Action | Desktop | Mobile |
| :--- | :--- | :--- |
| Switch Left / Right Lane | `ArrowLeft` / `ArrowRight` or `A` / `D` | Swipe Left / Right |
| Jump | `ArrowUp` or `W` | Swipe Up |
| Slide (under Overhead Gates) | `ArrowDown` or `S` | Swipe Down |
| Throw Held Object | `Q`, `Z`, or Double-Click | Double-Tap anywhere |
| Pause / Resume | `Space`, `Esc`, or `P` | HUD Pause button |

---

## Getting Started

### Prerequisites
- **Node.js** `18+` (Node `20+` recommended for built-in `node --test`)
- **npm**

### Install & Run Locally
```powershell
npm install
npm run dev
```
Open `http://localhost:5173/` in your browser.

### Run Automated Tests
```powershell
npm test
```
Runs all 14 test suites (`node --test tests/*.test.mjs`, 58 test cases covering physics, controls, 10-thief progression, loot relay, coins/diamonds, diamond revive, mobile portrait camera framing, and full E2E campaign simulation).

### Build & Package for Poki / CrazyGames HTML5 Upload
```powershell
npm run prepare:poki
```
- Runs `npm test`, builds a minified production `dist/`, optimizes icons, saves 3 gameplay screenshots (`.png` + `.jpg`) into `photo/`, and packages `thief-chaser-poki.zip` with `index.html` at the archive root.
- `vite.config.js` sets `base: './'` with `PokiBridge.js` (`gameLoadingFinished`, `gameplayStart`, `gameplayStop`, ad-blocker safe fallback) for both Poki Developer Portal and CrazyGames compatibility.

---

## Project Structure

```text
├── index.html
├── package.json
├── vite.config.js
├── src/
│   ├── App.jsx / App.css / index.css / main.jsx
│   ├── components/          # MainMenu, HudOverlay, MinimapRadar, Modals, GameCanvas
│   └── game/
│       ├── config.js        # Tunable speeds, health, rewards, obstacle & camera settings
│       ├── GameEngine.js    # Main RAF loop, mode state machine, revive & relay wiring
│       ├── entities/        # CharacterFactory, Player, Thief, ThiefCatalog (10 thieves)
│       ├── systems/         # Input, Camera, Health, Obstacles, Rewards, Audio, Radar, LootRelay
│       └── world/           # RoadPath LUT, RoadManager, RoadSegment, model caches
└── tests/                   # 14 automated Node test suites (58 tests)
```
