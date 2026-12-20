import { Animacion } from './animation.js';
import { Assets } from './assets.js';
import { Sonidos } from './audio.js';
import {
    ASTEROID_SIZE,
    CONSTANTS,
    CONTROL_SCHEMES,
    SHIP_STYLES,
    brighter,
    drawRoundRect,
    nextControlScheme,
    rgba
} from './constants.js';
import { Asteroid, Jugador, Laser, Ufo } from './entities.js';
import { Keyboard, MouseInput } from './input.js';
import { Particle } from './particle.js';
import { POWERUP_RADIUS, POWERUP_TYPES, PowerUp } from './powerup.js';
import { HighScoreStore, saveControlScheme } from './storage.js';
import { Vector2D } from './vector2d.js';

const MAX_LIVES = 5;
const COMBO_WINDOW = 96; // ~1.6s at 60 FPS
const WAVE_BANNER_DURATION = 110;
const MAX_PARTICLES = 200;

export class GameState {
    constructor(shipStyle, highScore, highScoreStore, controlScheme) {
        this.lives = 3;
        this.shipStyle = shipStyle || SHIP_STYLES[0];
        this.controlScheme = controlScheme || CONTROL_SCHEMES[0];
        this.highScoreStore = highScoreStore;

        const storedBest = highScoreStore ? highScoreStore.getTopScore() : 0;
        this.highScore = Math.max(0, highScore || 0, storedBest);
        this.puntaje = 0;
        this.newHighScore = false;
        this.leaderboardRank = 0;
        this.nextExtraLifeScore = 5000;
        this.extraLifeStep = 7500;

        this.comboKills = 0;
        this.comboTimer = 0;

        this.asteroids = 2;
        this.wave = 0;
        this.waveBannerTimer = 0;
        this.ufoSpawnCooldown = 0;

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

        this.movingObj = [];
        this.explosiones = [];
        this.particles = [];
        this.powerUps = [];
        this.floatingTexts = [];

        const shipTex = Assets[this.shipStyle.shipKey];
        this.player = new Jugador(
            new Vector2D(CONSTANTS.WIDTH / 2 - Jugador.SHIP_SIZE / 2, CONSTANTS.HEIGHT / 2 - Jugador.SHIP_SIZE / 2),
            new Vector2D(),
            this.shipStyle.maxSpeed,
            shipTex,
            this,
            this.shipStyle,
            this.controlScheme
        );
        this.movingObj.push(this.player);
        this.startWave();
    }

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
            Sonidos.stopThruster();
        }
    }

    addScore(valor) {
        if (this.gameOver || this.lives <= 0) {
            return;
        }
        this.puntaje += valor;
        if (this.puntaje > this.highScore) {
            this.highScore = this.puntaje;
            this.newHighScore = true;
        }
        if (!this.gameOver && this.lives > 0 && this.movingObj.includes(this.player)) {
            while (this.puntaje >= this.nextExtraLifeScore) {
                this.nextExtraLifeScore += this.extraLifeStep;
                this.extraLifeStep += 2500;
                if (this.lives < MAX_LIVES) {
                    this.lives++;
                    Sonidos.play('extraLife');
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
    }

    getComboMultiplier() {
        if (this.comboKills >= 14) return 4;
        if (this.comboKills >= 8) return 3;
        if (this.comboKills >= 4) return 2;
        return 1;
    }

    getWaveSpeedMultiplier() {
        return 1.0 + Math.min(1.8, (this.wave - 1) * 0.18);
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
        let mult = 1;
        let awarded = 0;
        if (activeRun) {
            this.comboKills++;
            this.comboTimer = COMBO_WINDOW;
            mult = this.getComboMultiplier();
            awarded = basePoints * mult;
            this.addScore(awarded);
        }

        Sonidos.play('explosion');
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

        if (activeRun) {
            const label = mult > 1 ? `+${awarded} x${mult}` : `+${awarded}`;
            const popupColor = mult >= 3
                ? { r: 255, g: 130, b: 240 }
                : mult === 2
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
        let mult = 1;
        let ufoPoints = 0;
        if (activeRun) {
            this.comboKills++;
            this.comboTimer = COMBO_WINDOW;
            mult = this.getComboMultiplier();
            ufoPoints = 150 * mult;
            this.addScore(ufoPoints);
        }

        Sonidos.play('explosion');
        this.triggerShake(12, 8.0);
        const ufoSparks = [
            { r: 245, g: 90, b: 255 },
            { r: 120, g: 240, b: 255 },
            { r: 255, g: 255, b: 255 },
            { r: 255, g: 180, b: 255 }
        ];
        this.spawnParticles(center, 26, ufoSparks, 2.0, 5.5, 26, 44);
        if (activeRun) {
            const label = mult > 1 ? `+${ufoPoints} UFO x${mult}` : `+${ufoPoints} UFO!`;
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
        Sonidos.play('powerUp');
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
        this.comboKills = 0;
        this.comboTimer = 0;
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
        const speedScale = this.getWaveSpeedMultiplier();
        const fragBoost = newSize === ASTEROID_SIZE.TINY ? 1.25 : newSize === ASTEROID_SIZE.SMALL ? 1.12 : 1.0;
        const parentCenter = asteroid.getCenter();

        for (let i = 0; i < size.cantidad; i++) {
            const childTex = textures[Math.floor(Math.random() * textures.length)];
            const childPos = new Vector2D(parentCenter.x - childTex.width / 2, parentCenter.y - childTex.height / 2);
            this.movingObj.push(
                new Asteroid(
                    childPos,
                    new Vector2D(0, 1).setDireccion(Math.random() * Math.PI * 2),
                    (CONSTANTS.VASTE * Math.random() + 1) * speedScale * fragBoost,
                    childTex,
                    this,
                    newSize
                )
            );
        }
    }

    static wrappedDistance(x1, y1, x2, y2) {
        let dx = Math.abs(x1 - x2) % CONSTANTS.WIDTH;
        if (dx > CONSTANTS.WIDTH * 0.5) dx = CONSTANTS.WIDTH - dx;
        let dy = Math.abs(y1 - y2) % CONSTANTS.HEIGHT;
        if (dy > CONSTANTS.HEIGHT * 0.5) dy = CONSTANTS.HEIGHT - dy;
        return Math.hypot(dx, dy);
    }

    findSafeEdgeSpawn(spriteW, spriteH) {
        const playerCenter = this.player
            ? this.player.getCenter()
            : new Vector2D(CONSTANTS.WIDTH / 2, CONSTANTS.HEIGHT / 2);
        const minSafeDist = 240.0;
        let best = new Vector2D(0, 0);
        let bestDist = -1;

        for (let attempt = 0; attempt < 20; attempt++) {
            const edge = Math.floor(Math.random() * 4);
            let x;
            let y;
            if (edge === 0) {
                x = Math.random() * CONSTANTS.WIDTH;
                y = -spriteH * 0.5;
            } else if (edge === 1) {
                x = Math.random() * CONSTANTS.WIDTH;
                y = CONSTANTS.HEIGHT - spriteH * 0.5;
            } else if (edge === 2) {
                x = -spriteW * 0.5;
                y = Math.random() * CONSTANTS.HEIGHT;
            } else {
                x = CONSTANTS.WIDTH - spriteW * 0.5;
                y = Math.random() * CONSTANTS.HEIGHT;
            }
            const d = GameState.wrappedDistance(x + spriteW / 2, y + spriteH / 2, playerCenter.x, playerCenter.y);
            if (d >= minSafeDist) {
                return new Vector2D(x, y);
            }
            if (d > bestDist) {
                bestDist = d;
                best = new Vector2D(x, y);
            }
        }
        return best;
    }

    startWave() {
        this.wave++;
        this.waveBannerTimer = WAVE_BANNER_DURATION;
        if (this.wave > 1) {
            Sonidos.play('wave');
        }
        if (this.wave >= 3) {
            this.ufoSpawnCooldown = 260 + Math.floor(Math.random() * 180);
        }
        const speedScale = this.getWaveSpeedMultiplier();
        for (let i = 0; i < this.asteroids; i++) {
            const textura = Assets.met_g[Math.floor(Math.random() * Assets.met_g.length)];
            const pos = this.findSafeEdgeSpawn(textura.width, textura.height);
            this.movingObj.push(
                new Asteroid(
                    pos,
                    new Vector2D(0, 1).setDireccion(Math.random() * Math.PI * 2),
                    (CONSTANTS.VASTE * Math.random() + 1) * speedScale,
                    textura,
                    this,
                    ASTEROID_SIZE.BIG
                )
            );
        }
        this.asteroids++;
    }

    hasActiveUfo() {
        return this.movingObj.some((obj) => obj instanceof Ufo);
    }

    playExplosion(posicion) {
        this.explosiones.push(new Animacion(Assets.expl, 45, new Vector2D(posicion.x, posicion.y)));
    }

    clearActiveLasers() {
        for (let i = this.movingObj.length - 1; i >= 0; i--) {
            if (this.movingObj[i] instanceof Laser) {
                this.movingObj[i].dead = true;
                this.movingObj.splice(i, 1);
            }
        }
    }

    restarVida() {
        if (this.lives > 0) this.lives--;
    }

    update() {
        if (!this.gameOver) {
            if (Keyboard.pausePressed || Keyboard.escapePressed) {
                this.paused = !this.paused;
                if (this.paused) {
                    Sonidos.stopThruster();
                }
                return;
            }
            if (this.paused) {
                if (Keyboard.controlsPressed) {
                    this.controlScheme = nextControlScheme(this.controlScheme);
                    saveControlScheme(this.controlScheme);
                    if (this.player) this.player.controlScheme = this.controlScheme;
                    Sonidos.play('disparo');
                } else if (Keyboard.enterPressed || Keyboard.titlePressed) {
                    Sonidos.stopThruster();
                    this.returnToTitle = true;
                }
                return;
            }
        }

        if (this.shakeFrames > 0) {
            this.shakeFrames--;
            if (this.shakeFrames === 0) this.shakeMagnitude = 0;
        }
        if (this.waveBannerTimer > 0) this.waveBannerTimer--;
        if (this.comboTimer > 0) {
            this.comboTimer--;
            if (this.comboTimer === 0) this.comboKills = 0;
        }

        if (!this.gameOver && this.wave >= 3 && !this.hasActiveUfo()) {
            this.ufoSpawnCooldown--;
            if (this.ufoSpawnCooldown <= 0) {
                const fromLeft = Math.random() < 0.5;
                const y = 90 + Math.random() * (CONSTANTS.HEIGHT - 200);
                this.movingObj.push(new Ufo(fromLeft, y, this.wave, this));
                Sonidos.play('ufoEnter');
                this.floatingTexts.push({
                    x: CONSTANTS.WIDTH / 2,
                    y: 92,
                    text: 'UFO INCOMING!',
                    color: { r: 245, g: 115, b: 255 },
                    life: 75,
                    maxLife: 75
                });
                this.ufoSpawnCooldown = Math.max(400, 780 - (this.wave - 3) * 75);
            }
        }

        const snapshot = this.movingObj.slice();
        for (const obj of snapshot) {
            if (!obj.dead) {
                obj.update();
            }
        }

        for (let i = this.explosiones.length - 1; i >= 0; i--) {
            this.explosiones[i].update();
            if (!this.explosiones[i].isRunning()) this.explosiones.splice(i, 1);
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
            if (!this.gameOver && this.player && this.movingObj.includes(this.player)) {
                const dist = pu.getCenter().subtract(this.player.getCenter()).getMagni();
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
            if (!this.gameOver) {
                this.gameOver = true;
                this.gameOverTime = performance.now();
                this.restartArmed = false;
                this.clearActiveLasers();
                Sonidos.play('gameOver');
                if (this.highScoreStore && this.highScoreStore.qualifies(this.puntaje, this.wave)) {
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
                        this.leaderboardRank = this.highScoreStore.record(chosenName, this.puntaje, this.wave, this.shipStyle);
                        this.highScore = Math.max(this.highScore, this.highScoreStore.getTopScore());
                        this.enteringName = false;
                        this.restartArmed = false;
                        this.gameOverTime = performance.now();
                        Sonidos.play('powerUp');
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
            return;
        }

        if (!this.movingObj.some((obj) => obj instanceof Asteroid)) {
            this.startWave();
        }
    }

    applyPowerUp(pu) {
        Sonidos.play('powerUp');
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
        if (this.player && this.movingObj.includes(this.player)) {
            return this.player.velocidad;
        }
        return new Vector2D(0, 0);
    }

    draw(ctx) {
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';

        // Camera shake for gameplay world only
        ctx.save();
        if (this.shakeFrames > 0 && !this.paused) {
            const dx = (Math.random() * 2 - 1) * this.shakeMagnitude;
            const dy = (Math.random() * 2 - 1) * this.shakeMagnitude;
            ctx.translate(dx, dy);
        }

        for (let i = 0; i < this.powerUps.length; i++) this.powerUps[i].draw(ctx);
        for (let i = 0; i < this.particles.length; i++) this.particles[i].draw(ctx);
        for (let i = 0; i < this.movingObj.length; i++) this.movingObj[i].draw(ctx);
        for (let i = 0; i < this.explosiones.length; i++) this.explosiones[i].draw(ctx);

        ctx.font = Assets.fontSmall;
        for (let i = 0; i < this.floatingTexts.length; i++) {
            const ft = this.floatingTexts[i];
            const alpha = Math.min(1, Math.max(0, ft.life / ft.maxLife));
            ctx.fillStyle = rgba(ft.color, alpha);
            const w = ctx.measureText(ft.text).width;
            ctx.fillText(ft.text, ft.x - w / 2, ft.y);
        }
        ctx.restore();

        // HUD & Overlays (no camera shake)
        this.drawScoreHud(ctx);
        this.drawLivesHud(ctx);
        this.drawPowerUpAndDashBars(ctx);
        this.drawWaveHud(ctx);

        if (this.controlScheme.id === 'MOUSE_AIM' && !this.paused && !this.gameOver && MouseInput.inside) {
            this.drawMouseCrosshair(ctx);
        }

        if (this.waveBannerTimer > 0 && !this.gameOver) {
            this.drawWaveBanner(ctx);
        }
        if (this.paused && !this.gameOver) {
            this.drawPaused(ctx);
        }
        if (this.gameOver) {
            this.drawGameOver(ctx);
        }

        ctx.restore();
    }

    drawPowerUpAndDashBars(ctx) {
        if (!this.player || this.gameOver) return;
        const x = 25;
        let y = 66;
        const dashColor = this.player.isDashReady()
            ? brighter(this.shipStyle.accent)
            : { r: 110, g: 125, b: 155 };
        const dashKey = this.controlScheme.id === 'MOUSE_AIM' ? 'R-CLICK / SHIFT' : 'SHIFT';
        const dashLabel = this.player.isDashReady() ? `DASH READY (${dashKey})` : 'DASH';
        this.drawStatusBar(ctx, x, y, dashLabel, this.player.getDashCooldownRatio(), dashColor);
        y += 24;

        if (this.player.hasShield()) {
            this.drawStatusBar(ctx, x, y, 'SHIELD', this.player.getShieldRatio(), POWERUP_TYPES[0].color);
            y += 24;
        }
        if (this.player.hasRapidFire()) {
            this.drawStatusBar(ctx, x, y, 'RAPID FIRE', this.player.getRapidFireRatio(), POWERUP_TYPES[1].color);
            y += 24;
        }
        if (this.player.hasSpreadShot()) {
            this.drawStatusBar(ctx, x, y, 'TRIPLE SHOT', this.player.getSpreadShotRatio(), POWERUP_TYPES[2].color);
        }
    }

    drawStatusBar(ctx, x, y, label, ratio, c) {
        const barW = 112;
        const barH = 6;
        ctx.font = Assets.fontTiny;
        ctx.fillStyle = rgba(c, 1);
        ctx.fillText(label, x, y);

        ctx.fillStyle = 'rgba(20, 28, 48, 0.745)';
        drawRoundRect(ctx, x, y + 4, barW, barH, 4);
        ctx.fill();

        const clamped = Math.min(1, Math.max(0, ratio));
        ctx.fillStyle = rgba(c, 1);
        drawRoundRect(ctx, x, y + 4, Math.max(2, Math.floor(barW * clamped)), barH, 4);
        ctx.fill();
    }

    drawWaveHud(ctx) {
        ctx.font = Assets.fontSmall;
        ctx.fillStyle = 'rgba(185, 205, 235, 0.824)';
        this.drawCenteredString(ctx, `WAVE ${this.wave}`, 42);
        if (Sonidos.isMuted()) {
            ctx.font = Assets.fontTiny;
            ctx.fillStyle = 'rgba(235, 110, 100, 0.824)';
            this.drawCenteredString(ctx, 'MUTED (M)', 62);
        }
    }

    drawWaveBanner(ctx) {
        const progress = 1.0 - this.waveBannerTimer / WAVE_BANNER_DURATION;
        let fade;
        if (progress < 0.2) fade = progress / 0.2;
        else if (progress > 0.7) fade = (1.0 - progress) / 0.3;
        else fade = 1.0;
        const alpha = Math.min(1, Math.max(0, fade));
        const accent = this.shipStyle.accent;

        ctx.font = Assets.fontBig;
        ctx.fillStyle = rgba(accent, alpha * 0.5);
        this.drawCenteredString(ctx, `WAVE ${this.wave}`, 192);
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
        this.drawCenteredString(ctx, `WAVE ${this.wave}`, 190);

        if (this.wave === 3) {
            ctx.font = Assets.fontSmall;
            ctx.fillStyle = `rgba(245, 115, 255, ${alpha.toFixed(3)})`;
            this.drawCenteredString(ctx, 'WARNING: ALIEN SAUCERS DETECTED', 224);
        }
    }

    drawMouseCrosshair(ctx) {
        const mx = Math.floor(MouseInput.x);
        const my = Math.floor(MouseInput.y);
        const accent = this.shipStyle.accent;
        const r = 10;

        ctx.save();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = rgba(accent, 210 / 255);
        ctx.beginPath();
        ctx.arc(mx, my, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(mx - r - 5, my);
        ctx.lineTo(mx - 4, my);
        ctx.moveTo(mx + 4, my);
        ctx.lineTo(mx + r + 5, my);
        ctx.moveTo(mx, my - r - 5);
        ctx.lineTo(mx, my - 4);
        ctx.moveTo(mx, my + 4);
        ctx.lineTo(mx, my + r + 5);
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(mx, my, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    drawPaused(ctx) {
        ctx.fillStyle = 'rgba(4, 6, 16, 0.686)';
        ctx.fillRect(0, 0, CONSTANTS.WIDTH, CONSTANTS.HEIGHT);

        const centerY = Math.floor(CONSTANTS.HEIGHT / 2);
        ctx.font = Assets.fontBig;
        ctx.fillStyle = rgba(brighter(this.shipStyle.accent), 1);
        this.drawCenteredString(ctx, 'PAUSED', centerY - 60);

        ctx.font = Assets.fontSmall;
        ctx.fillStyle = '#FFFFFF';
        this.drawCenteredString(ctx, 'PRESS P OR ESC TO RESUME', centerY - 2);

        ctx.fillStyle = rgba(brighter(this.shipStyle.accent), 1);
        this.drawCenteredString(ctx, `PRESS C FOR CONTROLS: ${this.controlScheme.label}`, centerY + 30);

        ctx.font = Assets.fontTiny;
        ctx.fillStyle = 'rgb(165, 185, 215)';
        this.drawCenteredString(ctx, this.controlScheme.hint, centerY + 54);

        ctx.font = Assets.fontSmall;
        ctx.fillStyle = 'rgb(185, 195, 215)';
        this.drawCenteredString(ctx, 'PRESS ENTER FOR TITLE SCREEN', centerY + 92);

        ctx.fillStyle = 'rgb(145, 160, 185)';
        this.drawCenteredString(ctx, `PRESS M TO ${Sonidos.isMuted() ? 'UNMUTE' : 'MUTE'} SOUND`, centerY + 122);
    }

    drawGameOver(ctx) {
        ctx.fillStyle = 'rgba(4, 6, 16, 0.745)';
        ctx.fillRect(0, 0, CONSTANTS.WIDTH, CONSTANTS.HEIGHT);

        const topY = 155;
        ctx.font = Assets.fontBig;
        ctx.fillStyle = 'rgb(235, 64, 52)';
        this.drawCenteredString(ctx, 'GAME OVER', topY);

        ctx.font = Assets.fontMed;
        ctx.fillStyle = '#FFFFFF';
        this.drawCenteredString(ctx, `SCORE: ${this.puntaje}   (WAVE ${this.wave})`, topY + 52);

        if (this.enteringName) {
            const accent = this.shipStyle.accent;
            ctx.font = Assets.fontSmall;
            ctx.fillStyle = 'rgb(255, 215, 80)';
            this.drawCenteredString(
                ctx,
                this.newHighScore ? 'NEW #1 HIGH SCORE! ENTER YOUR PILOT NAME' : 'TOP 5 SCORE! ENTER YOUR PILOT NAME',
                topY + 95
            );

            const boxW = 360;
            const boxH = 56;
            const bx = Math.floor((CONSTANTS.WIDTH - boxW) / 2);
            const by = topY + 122;

            ctx.fillStyle = 'rgba(14, 22, 42, 0.922)';
            drawRoundRect(ctx, bx, by, boxW, boxH, 14);
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = rgba(accent, 1);
            drawRoundRect(ctx, bx, by, boxW, boxH, 14);
            ctx.stroke();

            const cursor = Math.floor(this.nameBlinkTick / 20) % 2 === 0 ? '_' : ' ';
            ctx.font = Assets.fontMed;
            ctx.fillStyle = '#FFFFFF';
            this.drawCenteredString(ctx, `${this.pilotNameInput}${cursor}`, by + 37);

            ctx.font = Assets.fontTiny;
            ctx.fillStyle = 'rgb(175, 195, 225)';
            this.drawCenteredString(
                ctx,
                `SHIP: ${this.shipStyle.displayName}   |   MAX ${HighScoreStore.MAX_NAME_LEN} CHARS`,
                by + 84
            );

            ctx.font = Assets.fontSmall;
            ctx.fillStyle = '#FFFFFF';
            this.drawCenteredString(ctx, 'PRESS ENTER TO SAVE   (ESC TO SKIP)', by + 122);
            return;
        }

        ctx.font = Assets.fontSmall;
        if (this.newHighScore && this.puntaje > 0) {
            ctx.fillStyle = 'rgb(255, 215, 80)';
            this.drawCenteredString(ctx, 'NEW HIGH SCORE!', topY + 84);
        } else if (this.leaderboardRank > 0) {
            ctx.fillStyle = 'rgb(120, 235, 255)';
            this.drawCenteredString(ctx, `RANK #${this.leaderboardRank} ON LEADERBOARD!`, topY + 84);
        } else if (this.highScore > 0) {
            ctx.fillStyle = 'rgb(180, 195, 220)';
            this.drawCenteredString(ctx, `BEST: ${this.highScore}`, topY + 84);
        }

        let nextY = topY + 130;
        const entries = this.highScoreStore ? this.highScoreStore.getEntries() : [];
        if (entries.length > 0) {
            const panelW = 540;
            const rowH = 28;
            const panelH = 42 + entries.length * rowH;
            const px = Math.floor((CONSTANTS.WIDTH - panelW) / 2);
            const py = topY + 108;

            ctx.fillStyle = 'rgba(12, 18, 36, 0.784)';
            drawRoundRect(ctx, px, py, panelW, panelH, 14);
            ctx.fill();
            ctx.lineWidth = 1.2;
            ctx.strokeStyle = 'rgba(90, 115, 160, 0.549)';
            drawRoundRect(ctx, px, py, panelW, panelH, 14);
            ctx.stroke();

            ctx.font = Assets.fontTiny;
            ctx.fillStyle = 'rgb(180, 200, 230)';
            this.drawCenteredString(ctx, 'TOP 5 PILOTS', py + 23);

            for (let i = 0; i < entries.length; i++) {
                const e = entries[i];
                const ry = py + 50 + i * rowH;
                const isMine = i + 1 === this.leaderboardRank && e.score === this.puntaje;
                ctx.fillStyle = isMine ? 'rgb(255, 220, 85)' : 'rgb(220, 230, 245)';
                ctx.fillText(`#${i + 1}  ${e.playerName}`, px + 22, ry);
                ctx.fillText(String(e.score), px + 215, ry);
                ctx.fillStyle = isMine ? 'rgb(255, 220, 85)' : 'rgb(155, 175, 205)';
                ctx.fillText(`W${e.wave}`, px + 325, ry);
                ctx.fillText(e.shipName, px + 390, ry);
            }
            nextY = py + panelH + 44;
        }

        ctx.font = Assets.fontSmall;
        ctx.fillStyle = '#FFFFFF';
        this.drawCenteredString(ctx, 'PRESS ENTER OR SPACE TO RESTART', nextY);

        ctx.fillStyle = 'rgb(185, 200, 225)';
        this.drawCenteredString(ctx, 'PRESS T OR ESC FOR TITLE SCREEN', nextY + 30);
    }

    drawCenteredString(ctx, text, y) {
        const x = (CONSTANTS.WIDTH - ctx.measureText(text).width) / 2;
        ctx.fillText(text, x, y);
    }

    drawLivesHud(ctx) {
        const x = 25;
        const y = 20;
        ctx.drawImage(Assets[this.shipStyle.lifeKey], x, y);
        ctx.drawImage(Assets.num[10], x + 40, y + 7);
        const liveStr = String(Math.max(0, this.lives));
        let dx = x + 62;
        for (let i = 0; i < liveStr.length; i++) {
            const digit = parseInt(liveStr[i], 10);
            ctx.drawImage(Assets.num[digit], dx, y + 7);
            dx += 20;
        }
    }

    drawScoreHud(ctx) {
        const scoreStr = String(this.puntaje);
        const digitStep = 20;
        const totalWidth = scoreStr.length * digitStep;
        const startX = CONSTANTS.WIDTH - 25 - totalWidth;
        const y = 24;
        for (let i = 0; i < scoreStr.length; i++) {
            const digit = parseInt(scoreStr[i], 10);
            ctx.drawImage(Assets.num[digit], startX + i * digitStep, y);
        }
        if (this.highScore > 0) {
            ctx.font = Assets.fontTiny;
            ctx.fillStyle = 'rgba(175, 190, 215, 0.784)';
            const hi = `HI ${this.highScore}`;
            const w = ctx.measureText(hi).width;
            ctx.fillText(hi, CONSTANTS.WIDTH - 25 - w, y + 36);
        }
        const mult = this.getComboMultiplier();
        if (this.comboTimer > 0 && mult > 1 && !this.gameOver) {
            const c = mult >= 3 ? { r: 255, g: 120, b: 240 } : { r: 100, g: 235, b: 255 };
            ctx.font = Assets.fontSmall;
            ctx.fillStyle = rgba(c, 1);
            const comboTxt = `COMBO x${mult}`;
            const barW = ctx.measureText(comboTxt).width;
            const cx = CONSTANTS.WIDTH - 25 - barW;
            const cy = y + 60;
            ctx.fillText(comboTxt, cx, cy);

            const ratio = this.comboTimer / COMBO_WINDOW;
            ctx.fillStyle = 'rgba(20, 28, 48, 0.745)';
            drawRoundRect(ctx, cx, cy + 5, barW, 5, 3);
            ctx.fill();
            ctx.fillStyle = rgba(c, 1);
            drawRoundRect(ctx, cx, cy + 5, Math.max(2, Math.floor(barW * ratio)), 5, 3);
            ctx.fill();
        }
    }
}
