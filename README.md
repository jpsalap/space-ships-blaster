# Space Ships Blaster

A classic Asteroids-inspired 2D arcade shooter written in pure Java (AWT / Swing) with zero external dependencies.

Originally built in **2018** as a freshman-year *Algorithms & Programming* final project in NetBeans, and restored & expanded in **2026** to run cleanly on modern Java with distinct playable starfighters, cosmic space visuals, warp dash, enemy UFOs, power-ups, combo scoring, persistent high scores, and ethereal ambient space audio.

**[Play in Browser](https://jpsalap.github.io/space-ships-blaster/)** · **[Download Latest Desktop Release](https://github.com/jpsalap/space-ships-blaster/releases/latest)**

[![Space Ships Blaster Gameplay](docs/screenshot.png)](https://jpsalap.github.io/space-ships-blaster/)

## Play in Browser (Try Before Downloading)

A full playable HTML5 Canvas + Web Audio port lives in [`web/`](web/) and deploys automatically to GitHub Pages via [`.github/workflows/deploy-web.yml`](.github/workflows/deploy-web.yml):

- **Play Online:** [https://jpsalap.github.io/space-ships-blaster/](https://jpsalap.github.io/space-ships-blaster/)
- **Run Locally:**
  ```bash
  python3 -m http.server --directory web 8090
  ```
  Then open http://localhost:8090 in your browser.

## Features

- **Title Screen & Starfighter Picker**: Choose from **3 distinct 96×96 HD starfighters** (scaled to a nimble `44×44` in-game), each with its own hull silhouette, matching laser color, matching HUD life icon, and stats:
  - **Interceptor (Blue)** — *Balanced* speed, agility, and fire rate.
  - **Viper (Green)** — *High Speed* & razor-sharp turning.
  - **Striker (Red)** — *Rapid Fire* twin-cannon gunship.
- **Deep Space Visuals & Dynamic Thrust**: Pre-rendered cosmic nebula backdrop, 3-layer twinkling parallax starfield, animated glowing plasma thruster jets with curving exhaust trails, seamless edge ghost-wrapping, randomized asteroid spin, centered explosions, glowing debris particles, floating score popups, and subtle camera shake.
- **Warp Dash (`Shift`)**: Tactical invulnerable boost (7.5s cooldown) with translucent afterimages and warp sparks for threading tight asteroid gaps.
- **Difficulty Progression & Combos**:
  - Escalating asteroid waves (starting with 2 `BIG` asteroids, +1/wave) with steeper speed scaling (`+18%`/wave) and safe edge spawns away from the player.
  - **Score Combo Multiplier (`x2` / `x3` / `x4`)**: Chain rapid hits within ~1.6 seconds (`4 / 8 / 14` kills) to rack up bonus multipliers.
  - **Enemy Alien UFOs** appear starting at **Wave 3+** with an eerie entrance cue, weaving across space and firing aimed plasma bolts (+150 base pts).
  - **Power-Up Drops**: Rare temporary **Shield** (`S`), **Rapid Fire** (`R`), and **Triple Spread Shot** (`3`) pickups (6s duration) with live HUD bars.
  - **Bonus Extra Lives**: Earn `+1` extra life at escalating milestones (`5,000`, `12,500`, `22,500` pts, ...), capped at **5 max lives**.
- **Persistent Top-5 High Scores**: When a run qualifies for the Top 5, enter your **pilot name** right on the Game Over screen. Scores (pilot name, score, wave, and starfighter used) are saved locally to `~/.space_ships_blaster_scores.txt` (press `H` on the Title Screen to view anytime).
- **Atmospheric Space Audio**: 28-second stereo ethereal deep-space room tone (`espacio.wav`), silky fade-in/out ion thruster whoosh (`propulsor.wav`), pooled SFX for lasers, explosions, dash, UFO entrance & shots, power-ups, wave clears, extra lives, and Game Over—plus a mute toggle (`M`). Original 2018 Reason `.wav` files are archived in `recursos/Sounds/archive_2018/`.

## Controls

Press **`C`** on the Title Screen or inside the Pause Menu to switch between **3 control modes** (your choice is saved automatically):

- **Classic *(Asteroids style)*:** `←`/`→` or `A`/`D` rotates, `↑` or `W` thrusts forward, `Space` shoots, `Shift` dashes.
- **Direct 8-Way:** `WASD` or Arrow keys fly directly in any of 8 directions (ship automatically faces where you move), `Space` shoots, `Shift` dashes.
- **Mouse Aim *(Twin-Stick)*:** `WASD` or Arrow keys fly in 8 directions while the ship aims at your **mouse cursor** (with a targeting crosshair), **Left Click** (or `Space`) shoots, **Right Click** (or `Shift`) dashes.

| Key | Action |
| --- | --- |
| `C` | Switch Control Mode *(Title Screen & Pause Menu)* |
| `Enter` | Start game / Restart / Return to Title *(from Pause)* |
| `P` / `Esc` | Pause / Resume *(or Quit on Title / Game Over)* |
| `H` | View Top 5 High Scores *(on Title Screen)* |
| `T` | Return to Title Screen *(from Game Over)* |
| `M` | Mute / Unmute audio |
| `F3` | Toggle FPS counter |

## Requirements

- **Java 8 or newer** (tested on JDK 8 and JDK 26) — zero external dependencies, built purely on the Java Standard Library (`java.awt`, `javax.swing`, `javax.imageio`, `javax.sound.sampled`).

## How to Run

### IntelliJ IDEA
1. Clone the repository and open the folder in IntelliJ IDEA.
2. Go to **File → Project Structure → Project** and set the **SDK** to any installed JDK 8+ (`recursos/` is already marked as a Resources Root in `Space_ships.iml`).
3. Run `main.GameWindow`.

### Command Line (macOS / Linux)
```bash
mkdir -p out/production/Space_ships
javac -encoding UTF-8 -d out/production/Space_ships $(find src -name '*.java')
cp -R recursos/. out/production/Space_ships/
java -cp out/production/Space_ships main.GameWindow
```

## Standalone Releases (GitHub Actions)

This repository includes a multi-platform release workflow ([.github/workflows/release.yml](.github/workflows/release.yml)) that automatically builds and publishes standalone packages (no Java required) for **macOS**, **Windows**, and **Linux** plus a universal **Java 8+ `.jar`**:

- **Automatic release via tag:**
  ```bash
  git tag v1.2.0
  git push origin v1.2.0
  ```
- **Manual release:** Open the **Actions → Release Standalone Builds → Run workflow** tab on GitHub and enter a version (e.g. `1.2.0`).
- **Release Notes & Changelog:** See [CHANGELOG.md](CHANGELOG.md) for version history. When publishing a release, the workflow automatically pulls the matching version's entry from `CHANGELOG.md` (falling back to commits since the previous tag if no entry exists) and adds a full GitHub comparison link. To backfill or refresh notes on already-published releases without rebuilding binaries, run **Actions → Sync GitHub Release Notes → Run workflow** ([.github/workflows/sync-release-notes.yml](.github/workflows/sync-release-notes.yml)).

## Project Structure

```text
Space_ships/
├── src/
│   ├── main/           # Entry point, game loop (GameWindow), audio (SoundManager) & leaderboard (HighScoreStore)
│   ├── states/         # TitleScreen, GameState, ScoreManager, WaveManager, CollisionSystem & HudRenderer
│   ├── GameObjects/    # Player, ShipStyle, Ufo, PowerUp, Asteroid, Laser, MovingObject, Constants & FrameTimer
│   ├── graphics/       # Starfield, Particle, Assets, Loader & centered Animation
│   ├── input/          # Synchronized Keyboard listener (WASD/Arrows + focus-loss safety)
│   └── math/           # 2D vector math utilities (Vector2D)
├── recursos/
│   ├── naves/          # 96x96 HD Blue, Green, Red starfighters, UFO sprite (+ original 2018 player.png)
│   ├── lasers/         # Matching Blue, Green, and Red laser sprites
│   ├── vidas/          # Matching Blue, Green, and Red HUD life icons
│   ├── asteroids/      # Big, Medium, Small, and Tiny asteroid sprites
│   ├── explosion/      # 9-frame explosion animation
│   ├── fuente/         # kenvector_future.ttf arcade font
│   └── Sounds/         # Stereo ethereal space & arcade SFX (+ archive_2018/ for original Reason audio)
├── web/                # Full playable HTML5 Canvas + Web Audio browser edition (GitHub Pages)
├── Space_ships.iml     # IntelliJ IDEA module configuration
└── nbproject/          # Original 2018 NetBeans project files
```
