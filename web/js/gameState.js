import { Animation } from './animation.js';
import { Assets } from './assets.js';
import { SoundManager } from './audio.js';
import { CollisionSystem } from './collisionSystem.js';
import {
    ASTEROID_SIZE,
    CONSTANTS,
    CONTROL_SCHEMES,
    SHIP_STYLES,
    nextControlScheme,
    rgba
} from './constants.js';
import { Asteroid, Laser, Player, Ufo } from './entities.js';
import { renderHud } from './hudRenderer.js';
import { Keyboard } from './input.js';
import { Particle } from './particle.js';
import { POWERUP_RADIUS, POWERUP_TYPES, PowerUp } from './powerup.js';
import { ScoreManager } from './scoreManager.js';
import { HighScoreStore, saveControlScheme } from './storage.js';
import { Vector2D } from './vector2d.js';
import { WaveManager } from './waveManager.js';

const MAX_PARTICLES = 200;

export class GameState {
    static STARTING_LIVES = 3;
    static MAX_LIVES = 5;

    constructor(shipStyle, highScore, highScoreStore, controlScheme) {
        this.lives = GameState.STARTING_LIVES;
        this.shipStyle = shipStyle || SHIP_STYLES[0];
        this.controlScheme = controlScheme || CONTROL_SCHEMES[0];
        this.highScoreStore = highScoreStore;

        const storedBest = highScoreStore ? highScoreStore.getTopScore() : 0;
        this.scoreManager = new ScoreManager(Math.max(0, highScore || 0, storedBest));
        this.waveManager = new WaveManager();
        this.collisionSystem = new CollisionSystem();
        this.leaderboardRank = 0;

        this.paused = false;
        this.gameOver = false;
        this.enteringName = false;
        this.pilotNameInput = '';
        this.nameBlinkTick = 0;
        this.restartArmed = false;
        this.returnToTitle = false;
        this.gameOverTime = 0;

        this.shakeFrames = 0;
        this.shakeMagnitude = 0;

        this.movingObjects = [];
        this.updateSnapshot = [];
        this.explosions = [];
        this.particles = [];
        this.powerUps = [];
        this.floatingTexts = [];

        const shipTex = Assets[this.shipStyle.shipKey];
        this.player = new Player(
            new Vector2D(CONSTANTS.WIDTH / 2 - Player.SHIP_SIZE / 2, CONSTANTS.HEIGHT / 2 - Player.SHIP_SIZE / 2),
            new Vector2D(),
            this.shipStyle.maxSpeed,
            shipTex,
            this,
            this.shipStyle,
            this.controlScheme
        );
        this.movingObjects.push(this.player);
        this.startWave();
    }

    get score() { return this.scoreManager.score; }
    get highScore() { return this.scoreManager.highScore; }
    get newHighScore() { return this.scoreManager.newHighScore; }
    get wave() { return this.waveManager.wave; }

    setControlScheme(scheme) {
        if (!scheme) return;
        this.controlScheme = scheme;
        if (this.player) {
            this.player.controlScheme = scheme;
        }
    }

    forcePause() {
        if (!this.gameOver && !this.paused) {
            this.paused = true;
            SoundManager.stopThruster();
        }
    }

    addScore(value) {
        if (this.gameOver || this.lives <= 0) {
            return;
        }
        const earned = this.scoreManager.addScore(value, Boolean(this.player && !this.player.dead));
        this.grantExtraLives(earned);
    }

    grantExtraLives(earned) {
        for (let i = 0; i < earned; i++) {
            if (this.lives < GameState.MAX_LIVES) {
                this.lives++;
                SoundManager.play('extraLife');
                this.floatingTexts.push({
                    x: CONSTANTS.WIDTH / 2,
                    y: 125,
                    text: '+1 EXTRA LIFE!',
                    color: { r: 110, g: 255, b: 140 },
                    life: 90,
                    maxLife: 90
                });
            }
        }
    }

    getComboMultiplier() {
        return this.scoreManager.getComboMultiplier();
    }

    getWaveSpeedMultiplier() {
        return this.waveManager.getWaveSpeedMultiplier();
    }

    addExhaustParticle(pos, vel, color) {
        if (this.particles.length < MAX_PARTICLES) {
            this.particles.push(new Particle(pos, vel, color, 3.0 + Math.random() * 2.4, 18 + Math.floor(Math.random() * 14), true));
        }
    }

    onPlayerDash(center, dir, accent) {
        this.triggerShake(4, 2.5);
        const back = dir.scale(-1);
        const backAngle = Math.atan2(back.y, back.x);
        for (let i = 0; i < 16 && this.particles.length < MAX_PARTICLES; i++) {
            const a = backAngle + (Math.random() - 0.5) * 1.1;
            const sp = 2.0 + Math.random() * 4.2;
            const c = i % 3 === 0 ? { r: 255, g: 255, b: 255 } : accent;
            this.particles.push(
                new Particle(
                    new Vector2D(center.x, center.y),
                    new Vector2D(Math.cos(a) * sp, Math.sin(a) * sp),
                    c,
                    3.2 + Math.random() * 2.4,
                    16 + Math.floor(Math.random() * 12),
                    true
                )
            );
        }
    }

    onAsteroidDestroyed(center, size, basePoints) {
        const activeRun = !this.gameOver && this.lives > 0;
        let award = null;
        if (activeRun) {
            award = this.scoreManager.registerKill(basePoints, Boolean(this.player && !this.player.dead));
            this.grantExtraLives(award.extraLivesEarned);
        }

        SoundManager.play('explosion');
        const count = size === ASTEROID_SIZE.BIG ? 18 : size === ASTEROID_SIZE.MED ? 13 : 9;
        const shake = size === ASTEROID_SIZE.BIG ? 6.0 : size === ASTEROID_SIZE.MED ? 4.0 : 2.5;
        this.triggerShake(8, shake);
        const sparkPalette = [
            { r: 255, g: 195, b: 75 },
            { r: 255, g: 120, b: 45 },
            { r: 255, g: 240, b: 175 },
            { r: 190, g: 170, b: 150 }
        ];
        this.spawnParticles(center, count, sparkPalette, 1.5, 4.5, 22, 38);

        if (activeRun && award) {
            const label = award.multiplier > 1 ? `+${award.points} x${award.multiplier}` : `+${award.points}`;
            const popupColor = award.multiplier >= 3
                ? { r: 255, g: 130, b: 240 }
                : award.multiplier === 2
                    ? { r: 110, g: 240, b: 255 }
                    : { r: 255, g: 230, b: 120 };
            this.floatingTexts.push({ x: center.x, y: center.y, text: label, color: popupColor, life: 44, maxLife: 44 });

            if ((size === ASTEROID_SIZE.BIG || size === ASTEROID_SIZE.MED) && this.powerUps.length === 0 && Math.random() < 0.08) {
                this.spawnRandomPowerUp(center);
            }
        }
    }

    onUfoDestroyed(center) {
        const activeRun = !this.gameOver && this.lives > 0;
        let award = null;
        if (activeRun) {
            award = this.scoreManager.registerKill(ScoreManager.UFO_BASE_SCORE, Boolean(this.player && !this.player.dead));
            this.grantExtraLives(award.extraLivesEarned);
        }

        SoundManager.play('explosion');
        this.triggerShake(12, 8.0);
        const ufoSparks = [
            { r: 245, g: 90, b: 255 },
            { r: 120, g: 240, b: 255 },
            { r: 255, g: 255, b: 255 },
            { r: 255, g: 180, b: 255 }
        ];
        this.spawnParticles(center, 26, ufoSparks, 2.0, 5.5, 26, 44);
        if (activeRun && award) {
            const label = award.multiplier > 1 ? `+${award.points} UFO x${award.multiplier}` : `+${award.points} UFO!`;
            this.floatingTexts.push({
                x: center.x,
                y: center.y,
                text: label,
                color: { r: 245, g: 130, b: 255 },
                life: 65,
                maxLife: 65
            });

            if (this.powerUps.length === 0 && Math.random() < 0.35) {
                this.spawnRandomPowerUp(center);
            }
        }
    }

    onShieldAbsorb(center) {
        SoundManager.play('powerUp');
        this.triggerShake(6, 4.0);
        const shieldSparks = [
            { r: 90, g: 235, b: 255 },
            { r: 255, g: 255, b: 255 },
            { r: 150, g: 250, b: 255 }
        ];
        this.spawnParticles(center, 16, shieldSparks, 1.8, 4.5, 16, 28);
    }

    spawnRandomPowerUp(center) {
        const type = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
        this.powerUps.push(new PowerUp(new Vector2D(center.x, center.y), type));
    }

    onPlayerHit(center, shipAccent) {
        this.scoreManager.resetCombo();
        this.triggerShake(16, 10.0);
        const sparkPalette = [
            shipAccent,
            { r: 255, g: 255, b: 255 },
            { r: 255, g: 140, b: 50 },
            { r: 255, g: 220, b: 90 }
        ];
        this.spawnParticles(center, 28, sparkPalette, 2.0, 6.0, 28, 48);
    }

    spawnParticles(center, count, palette, minSpeed, maxSpeed, minLife, maxLife) {
        for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
            const vel = new Vector2D(Math.cos(angle) * speed, Math.sin(angle) * speed);
            const c = palette[Math.floor(Math.random() * palette.length)];
            const sz = 2.5 + Math.random() * 3.5;
            const life = minLife + Math.floor(Math.random() * (maxLife - minLife));
            this.particles.push(new Particle(new Vector2D(center.x, center.y), vel, c, sz, life));
        }
    }

    triggerShake(frames, magnitude) {
        if (magnitude >= this.shakeMagnitude || this.shakeFrames <= 0) {
            this.shakeFrames = Math.max(this.shakeFrames, frames);
            this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
        }
    }

    divideAsteroid(asteroid) {
        const size = asteroid.size;
        if (!size || !size.nextSize || !size.childKey) return;
        const newSize = ASTEROID_SIZE[size.nextSize];
        const textures = Assets[size.childKey];
        const speedScale = this.waveManager.getWaveSpeedMultiplier();
        const fragBoost = newSize === ASTEROID_SIZE.TINY ? 1.25 : newSize === ASTEROID_SIZE.SMALL ? 1.12 : 1.0;
        const parentCenter = asteroid.getCenter();

        for (let i = 0; i < size.fragmentCount; i++) {
            const childTex = textures[Math.floor(Math.random() * textures.length)];
            const childPos = new Vector2D(parentCenter.x - childTex.width / 2, parentCenter.y - childTex.height / 2);
            this.movingObjects.push(
                new Asteroid(
                    childPos,
                    new Vector2D(0, 1).setDirection(Math.random() * Math.PI * 2),
                    (CONSTANTS.ASTEROID_BASE_SPEED * Math.random() + 1) * speedScale * fragBoost,
                    childTex,
                    this,
                    newSize
                )
            );
        }
    }

    static wrappedDistance(x1, y1, x2, y2) {
        return WaveManager.wrappedDistance(x1, y1, x2, y2);
    }

    findSafeEdgeSpawn(spriteW, spriteH) {
        const playerCenter = this.player ? this.player.getCenter() : null;
        return this.waveManager.findSafeEdgeSpawn(spriteW, spriteH, playerCenter);
    }

    startWave() {
        const count = this.waveManager.startNextWave();
        if (this.waveManager.wave > 1) {
            SoundManager.play('wave');
        }
        const speedScale = this.waveManager.getWaveSpeedMultiplier();
        for (let i = 0; i < count; i++) {
            const texture = Assets.met_g[Math.floor(Math.random() * Assets.met_g.length)];
            const pos = this.findSafeEdgeSpawn(texture.width, texture.height);
            this.movingObjects.push(
                new Asteroid(
                    pos,
                    new Vector2D(0, 1).setDirection(Math.random() * Math.PI * 2),
                    (CONSTANTS.ASTEROID_BASE_SPEED * Math.random() + 1) * speedScale,
                    texture,
                    this,
                    ASTEROID_SIZE.BIG
                )
            );
        }
    }

    hasActiveUfo() {
        for (let i = 0, n = this.movingObjects.length; i < n; i++) {
            const obj = this.movingObjects[i];
            if (!obj.dead && obj instanceof Ufo) return true;
        }
        return false;
    }

    playExplosion(position) {
        this.explosions.push(new Animation(Assets.expl, 45, new Vector2D(position.x, position.y)));
    }

    clearActiveLasers() {
        for (let i = this.movingObjects.length - 1; i >= 0; i--) {
            if (this.movingObjects[i] instanceof Laser) {
                this.movingObjects[i].dead = true;
                this.movingObjects.splice(i, 1);
            }
        }
    }

    loseLife() {
        if (this.lives > 0) this.lives--;
    }

    update() {
        if (!this.gameOver) {
            if (Keyboard.pausePressed || Keyboard.escapePressed) {
                this.paused = !this.paused;
                if (this.paused) {
                    SoundManager.stopThruster();
                }
                return;
            }
            if (this.paused) {
                if (Keyboard.controlsPressed) {
                    this.controlScheme = nextControlScheme(this.controlScheme);
                    saveControlScheme(this.controlScheme);
                    if (this.player) this.player.controlScheme = this.controlScheme;
                    SoundManager.play('disparo');
                } else if (Keyboard.enterPressed || Keyboard.titlePressed) {
                    SoundManager.stopThruster();
                    this.returnToTitle = true;
                }
                return;
            }
        }

        if (this.shakeFrames > 0) {
            this.shakeFrames--;
            if (this.shakeFrames === 0) this.shakeMagnitude = 0;
        }
        this.waveManager.tickBanner();
        this.scoreManager.tick();

        if (this.waveManager.shouldSpawnUfo(this.gameOver, this.hasActiveUfo())) {
            const fromLeft = Math.random() < 0.5;
            const y = 90 + Math.random() * (CONSTANTS.HEIGHT - 200);
            this.movingObjects.push(new Ufo(fromLeft, y, this.waveManager.wave, this));
            SoundManager.play('ufoEnter');
            this.floatingTexts.push({
                x: CONSTANTS.WIDTH / 2,
                y: 92,
                text: 'UFO INCOMING!',
                color: { r: 245, g: 115, b: 255 },
                life: 75,
                maxLife: 75
            });
        }

        // Reuse snapshot array to avoid per-frame array allocations
        this.updateSnapshot.length = this.movingObjects.length;
        for (let i = 0, n = this.movingObjects.length; i < n; i++) {
            this.updateSnapshot[i] = this.movingObjects[i];
        }
        for (let i = 0, n = this.updateSnapshot.length; i < n; i++) {
            const obj = this.updateSnapshot[i];
            if (!obj.dead) {
                obj.update();
            }
        }

        this.collisionSystem.resolve(this.movingObjects, this.player, this);
        this.compactDeadObjects();

        for (let i = this.explosions.length - 1; i >= 0; i--) {
            this.explosions[i].update();
            if (!this.explosions[i].isRunning()) this.explosions.splice(i, 1);
        }

        for (let i = this.particles.length - 1; i >= 0; i--) {
            this.particles[i].update();
            if (!this.particles[i].isAlive()) this.particles.splice(i, 1);
        }

        for (let i = this.powerUps.length - 1; i >= 0; i--) {
            const pu = this.powerUps[i];
            pu.update();
            if (!pu.isAlive()) {
                this.powerUps.splice(i, 1);
                continue;
            }
            if (!this.gameOver && this.player && !this.player.dead) {
                const dist = pu.getCenter().subtract(this.player.getCenter()).getMagnitude();
                if (dist < POWERUP_RADIUS + 26) {
                    this.applyPowerUp(pu);
                    this.powerUps.splice(i, 1);
                }
            }
        }

        for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
            const ft = this.floatingTexts[i];
            ft.y -= 0.9;
            ft.life--;
            if (ft.life <= 0) this.floatingTexts.splice(i, 1);
        }

        if (this.lives <= 0) {
            this.updateGameOverState();
            return;
        }

        if (!this.movingObjects.some((obj) => obj instanceof Asteroid)) {
            this.startWave();
        }
    }

    compactDeadObjects() {
        let writeIdx = 0;
        const n = this.movingObjects.length;
        for (let readIdx = 0; readIdx < n; readIdx++) {
            const obj = this.movingObjects[readIdx];
            if (!obj.dead) {
                if (writeIdx !== readIdx) {
                    this.movingObjects[writeIdx] = obj;
                }
                writeIdx++;
            }
        }
        this.movingObjects.length = writeIdx;
    }

    updateGameOverState() {
        if (!this.gameOver) {
            this.gameOver = true;
            this.gameOverTime = performance.now();
            this.restartArmed = false;
            this.clearActiveLasers();
            SoundManager.play('gameOver');
            if (this.highScoreStore && this.highScoreStore.qualifies(this.score, this.wave)) {
                this.enteringName = true;
                const prev = this.highScoreStore.getLastPlayerName();
                this.pilotNameInput = prev || '';
                Keyboard.frameTypedChars = '';
                Keyboard.frameBackspaces = 0;
            }
        } else if (this.enteringName) {
            this.nameBlinkTick++;
            const sinceDeath = performance.now() - this.gameOverTime;
            if (sinceDeath >= 250) {
                for (let b = 0; b < Keyboard.frameBackspaces; b++) {
                    if (this.pilotNameInput.length > 0) {
                        this.pilotNameInput = this.pilotNameInput.slice(0, -1);
                    }
                }
                const typed = Keyboard.frameTypedChars;
                if (typed && typed.length > 0) {
                    for (let idx = 0; idx < typed.length && this.pilotNameInput.length < HighScoreStore.MAX_NAME_LEN; idx++) {
                        const ch = typed[idx];
                        if (ch === ' ' && this.pilotNameInput.length === 0) continue;
                        this.pilotNameInput += ch;
                    }
                }
                if (Keyboard.enterPressed || Keyboard.escapePressed) {
                    const chosenName = Keyboard.escapePressed ? 'PILOT' : this.pilotNameInput;
                    this.leaderboardRank = this.highScoreStore.record(chosenName, this.score, this.wave, this.shipStyle);
                    this.scoreManager.syncHighScore(this.highScoreStore.getTopScore());
                    this.enteringName = false;
                    this.restartArmed = false;
                    this.gameOverTime = performance.now();
                    SoundManager.play('powerUp');
                }
            }
        } else {
            if (
                !this.restartArmed &&
                !Keyboard.enter &&
                !Keyboard.shoot &&
                !Keyboard.escape &&
                performance.now() - this.gameOverTime >= 350
            ) {
                this.restartArmed = true;
            }
            if (this.restartArmed && (Keyboard.titlePressed || Keyboard.escapePressed)) {
                this.returnToTitle = true;
            }
        }
    }

    applyPowerUp(pu) {
        SoundManager.play('powerUp');
        if (pu.type.id === 'SHIELD') this.player.activateShield();
        else if (pu.type.id === 'RAPID_FIRE') this.player.activateRapidFire();
        else if (pu.type.id === 'SPREAD_SHOT') this.player.activateSpreadShot();

        this.floatingTexts.push({
            x: pu.getCenter().x,
            y: pu.getCenter().y,
            text: `${pu.type.label}!`,
            color: pu.type.color,
            life: 60,
            maxLife: 60
        });
    }

    shouldRestart() {
        return this.gameOver && !this.enteringName && this.restartArmed && (Keyboard.enter || Keyboard.shoot);
    }

    getPlayerVelocity() {
        if (this.player && !this.player.dead) {
            return this.player.velocity;
        }
        return new Vector2D(0, 0);
    }

    draw(ctx) {
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';

        ctx.save();
        if (this.shakeFrames > 0 && !this.paused) {
            const dx = (Math.random() * 2 - 1) * this.shakeMagnitude;
            const dy = (Math.random() * 2 - 1) * this.shakeMagnitude;
            ctx.translate(dx, dy);
        }

        for (let i = 0; i < this.powerUps.length; i++) this.powerUps[i].draw(ctx);
        for (let i = 0; i < this.particles.length; i++) this.particles[i].draw(ctx);
        for (let i = 0; i < this.movingObjects.length; i++) this.movingObjects[i].draw(ctx);
        for (let i = 0; i < this.explosions.length; i++) this.explosions[i].draw(ctx);

        ctx.font = Assets.fontSmall;
        for (let i = 0; i < this.floatingTexts.length; i++) {
            const ft = this.floatingTexts[i];
            const alpha = Math.min(1, Math.max(0, ft.life / ft.maxLife));
            ctx.fillStyle = rgba(ft.color, alpha);
            const w = ctx.measureText(ft.text).width;
            ctx.fillText(ft.text, ft.x - w / 2, ft.y);
        }
        ctx.restore();

        renderHud(ctx, this);

        ctx.restore();
    }
}
