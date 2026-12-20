import { Assets, createRadialGlowSprite } from './assets.js';
import { SoundManager } from './audio.js';
import { ASTEROID_SIZE, CONSTANTS, SHIP_STYLES, brighter, rgba } from './constants.js';
import { Keyboard, MouseInput } from './input.js';
import { FrameTimer } from './timer.js';
import { Vector2D } from './vector2d.js';

export class MovingObject {
    constructor(position, velocity, maxSpeed, texture, gameState) {
        this.position = position;
        this.velocity = velocity;
        this.maxSpeed = maxSpeed;
        this.texture = texture;
        this.gameState = gameState;
        this.width = texture ? texture.width : 0;
        this.height = texture ? texture.height : 0;
        this.angle = 0;
        this.dead = false;
    }

    getCollisionRadius() {
        return Math.min(this.width, this.height) * 0.46;
    }

    getCenterX() {
        return this.position.x + this.width * 0.5;
    }

    getCenterY() {
        return this.position.y + this.height * 0.5;
    }

    getCenter() {
        return new Vector2D(this.getCenterX(), this.getCenterY());
    }

    destroy() {
        this.dead = true;
    }
}

export class Laser extends MovingObject {
    constructor(position, velocity, maxSpeed, angle, texture, gameState, fromEnemy = false) {
        super(position, velocity, maxSpeed, texture, gameState);
        this.angle = angle;
        this.velocity = velocity.scale(maxSpeed);
        this.fromEnemy = fromEnemy;
    }

    getCollisionRadius() {
        return this.fromEnemy ? 7 : super.getCollisionRadius();
    }

    update() {
        if (this.gameState.gameOver || this.gameState.lives <= 0) {
            this.destroy();
            return;
        }
        this.position = this.position.add(this.velocity);
        if (
            this.position.x < -20 ||
            this.position.x > CONSTANTS.WIDTH + 20 ||
            this.position.y < -20 ||
            this.position.y > CONSTANTS.HEIGHT + 20
        ) {
            this.destroy();
        }
    }

    draw(ctx) {
        if (this.fromEnemy) {
            const orb = Assets.enemyPlasmaOrb;
            if (orb) {
                ctx.drawImage(orb, Math.floor(this.position.x - orb.width / 2), Math.floor(this.position.y - orb.height / 2));
            }
            return;
        }
        ctx.save();
        ctx.translate(this.position.x, this.position.y);
        ctx.rotate(this.angle);
        ctx.drawImage(this.texture, -this.width / 2, -this.height / 2);
        ctx.restore();
    }

    getCenterX() {
        return this.position.x;
    }

    getCenterY() {
        return this.position.y;
    }

    getCenter() {
        return new Vector2D(this.position.x, this.position.y);
    }
}

function computeSpinSpeed(size) {
    let min;
    let max;
    if (size === ASTEROID_SIZE.BIG) {
        min = 0.010;
        max = 0.025;
    } else if (size === ASTEROID_SIZE.MED) {
        min = 0.022;
        max = 0.046;
    } else if (size === ASTEROID_SIZE.SMALL) {
        min = 0.040;
        max = 0.072;
    } else {
        min = 0.060;
        max = 0.105;
    }
    const dir = Math.random() < 0.5 ? -1.0 : 1.0;
    return dir * (min + Math.random() * (max - min));
}

export class Asteroid extends MovingObject {
    constructor(position, velocity, maxSpeed, texture, gameState, size) {
        super(position, velocity, maxSpeed, texture, gameState);
        this.size = size;
        this.velocity = velocity.scale(maxSpeed);
        this.angle = Math.random() * Math.PI * 2;
        this.spinSpeed = computeSpinSpeed(size);
    }

    destroy() {
        if (this.dead) return;
        super.destroy();
        const points = this.size ? this.size.points : CONSTANTS.ASTEROID_BASE_SCORE;
        this.gameState.divideAsteroid(this);
        this.gameState.onAsteroidDestroyed(this.getCenter(), this.size, points);
    }

    update() {
        this.position = this.position.add(this.velocity);
        const cx = this.position.x + this.width / 2;
        const cy = this.position.y + this.height / 2;
        if (cx >= CONSTANTS.WIDTH) this.position.x -= CONSTANTS.WIDTH;
        else if (cx < 0) this.position.x += CONSTANTS.WIDTH;
        if (cy >= CONSTANTS.HEIGHT) this.position.y -= CONSTANTS.HEIGHT;
        else if (cy < 0) this.position.y += CONSTANTS.HEIGHT;
        this.angle += this.spinSpeed;
    }

    draw(ctx) {
        const dxOffsets = [-CONSTANTS.WIDTH, 0, CONSTANTS.WIDTH];
        const dyOffsets = [-CONSTANTS.HEIGHT, 0, CONSTANTS.HEIGHT];
        for (const dx of dxOffsets) {
            const rx = this.position.x + dx;
            if (rx + this.width < 0 || rx > CONSTANTS.WIDTH) continue;
            for (const dy of dyOffsets) {
                const ry = this.position.y + dy;
                if (ry + this.height < 0 || ry > CONSTANTS.HEIGHT) continue;
                ctx.save();
                ctx.translate(rx + this.width / 2, ry + this.height / 2);
                ctx.rotate(this.angle);
                ctx.drawImage(this.texture, -this.width / 2, -this.height / 2);
                ctx.restore();
            }
        }
    }
}

export class Ufo extends MovingObject {
    constructor(fromLeft, y, waveNumber, gameState) {
        const ufoTex = Assets.ufo;
        super(
            new Vector2D(fromLeft ? -ufoTex.width : CONSTANTS.WIDTH, y),
            new Vector2D(fromLeft ? 1 : -1, 0),
            2.2 + Math.min(1.8, (waveNumber - 3) * 0.22),
            ufoTex,
            gameState
        );
        this.baseY = y;
        this.wavePhase = Math.random() * Math.PI * 2;
        this.waveAmplitude = 32 + Math.random() * 28;
        this.waveFreq = 0.04 + Math.random() * 0.025;
        this.waveNumber = waveNumber;
        this.fireInterval = Math.max(42, 96 - (waveNumber - 3) * 9);
        this.fireTimer = 40 + Math.floor(Math.random() * 30);
        this.velocity = this.velocity.scale(this.maxSpeed);
    }

    update() {
        this.wavePhase += this.waveFreq;
        this.position.x += this.velocity.x;
        let ny = this.baseY + Math.sin(this.wavePhase) * this.waveAmplitude;
        ny = Math.max(55, Math.min(CONSTANTS.HEIGHT - this.height - 45, ny));
        this.position.y = ny;

        if (this.velocity.x > 0 && this.position.x > CONSTANTS.WIDTH + 20) {
            super.destroy();
            return;
        }
        if (this.velocity.x < 0 && this.position.x < -this.width - 20) {
            super.destroy();
            return;
        }

        this.fireTimer--;
        if (this.fireTimer <= 0 && !this.gameState.gameOver) {
            this.fireAtPlayer();
            this.fireTimer = this.fireInterval;
        }
    }

    fireAtPlayer() {
        const target = this.gameState.player;
        if (!target || target.dead) return;
        const toPlayer = target.getCenter().subtract(this.getCenter());
        let aimAngle = Math.atan2(toPlayer.y, toPlayer.x);
        const spread = Math.max(0.04, 0.22 - (this.waveNumber - 3) * 0.035);
        aimAngle += (Math.random() * 2 - 1) * spread;
        const dir = new Vector2D(Math.cos(aimAngle), Math.sin(aimAngle));
        const boltSpeed = 6.8 + Math.min(3.2, (this.waveNumber - 3) * 0.4);
        this.gameState.movingObjects.push(
            new Laser(
                this.getCenter().add(dir.scale(this.width * 0.45)),
                dir,
                boltSpeed,
                aimAngle + Math.PI / 2,
                Assets.redLaser,
                this.gameState,
                true
            )
        );
        SoundManager.play('ufoLaser');
    }

    destroy() {
        if (this.dead) return;
        super.destroy();
        this.gameState.onUfoDestroyed(this.getCenter());
    }

    draw(ctx) {
        ctx.drawImage(this.texture, Math.floor(this.position.x), Math.floor(this.position.y));
    }
}

function wrapAngle(a) {
    let r = a;
    while (r > Math.PI) r -= Math.PI * 2;
    while (r < -Math.PI) r += Math.PI * 2;
    return r;
}

export class Player extends MovingObject {
    static SHIP_SIZE = 44;
    static POWERUP_DURATION = 360;
    static DASH_DURATION = 10;
    static DASH_COOLDOWN = 450;

    constructor(position, velocity, maxSpeed, texture, gameState, shipStyle, controlScheme) {
        const style = shipStyle || SHIP_STYLES[0];
        super(position, velocity, style.maxSpeed, texture, gameState);
        this.width = Player.SHIP_SIZE;
        this.height = Player.SHIP_SIZE;
        this.shipStyle = style;
        this.controlScheme = controlScheme;

        const accent = style.accent;
        this.thrusterGlowActive = createRadialGlowSprite(26, accent, 175, 70);
        this.thrusterGlowIdle = createRadialGlowSprite(16, accent, 85, 25);
        this.plumeOuterActive = rgba(accent, 235 / 255);
        this.plumeOuterIdle = rgba(accent, 150 / 255);
        this.plumeInnerActive = 'rgba(255, 255, 255, 0.961)';
        this.plumeInnerIdle = 'rgba(255, 255, 255, 0.667)';

        this.direction = new Vector2D(0, -1);
        this.acceleration = new Vector2D();
        this.accelerating = false;
        this.fireRateTimer = new FrameTimer();
        this.spawningTimer = new FrameTimer();
        this.blinkTimer = new FrameTimer();
        this.spawning = false;
        this.visible = true;
        this.flameTick = 0;
        this.thrustVisual = 0;

        this.shieldFrames = 0;
        this.rapidFireFrames = 0;
        this.spreadShotFrames = 0;

        this.dashFrames = 0;
        this.dashCooldown = 0;
        this.dashDir = new Vector2D(0, -1);
        this.afterimages = [];
    }

    getCollisionRadius() {
        return Math.min(this.width, this.height) * 0.36;
    }

    activateShield() { this.shieldFrames = Player.POWERUP_DURATION; }
    activateRapidFire() { this.rapidFireFrames = Player.POWERUP_DURATION; }
    activateSpreadShot() { this.spreadShotFrames = Player.POWERUP_DURATION; }

    hasShield() { return this.shieldFrames > 0; }
    hasRapidFire() { return this.rapidFireFrames > 0; }
    hasSpreadShot() { return this.spreadShotFrames > 0; }
    isDashing() { return this.dashFrames > 0; }
    isDashReady() { return this.dashCooldown <= 0 && this.dashFrames <= 0; }

    getShieldRatio() { return this.shieldFrames / Player.POWERUP_DURATION; }
    getRapidFireRatio() { return this.rapidFireFrames / Player.POWERUP_DURATION; }
    getSpreadShotRatio() { return this.spreadShotFrames / Player.POWERUP_DURATION; }
    getDashCooldownRatio() {
        return this.dashCooldown <= 0 ? 1.0 : 1.0 - this.dashCooldown / Player.DASH_COOLDOWN;
    }

    update() {
        this.flameTick++;
        if (this.shieldFrames > 0) this.shieldFrames--;
        if (this.rapidFireFrames > 0) this.rapidFireFrames--;
        if (this.spreadShotFrames > 0) this.spreadShotFrames--;
        if (this.dashCooldown > 0) this.dashCooldown--;

        for (let i = this.afterimages.length - 1; i >= 0; i--) {
            this.afterimages[i].life--;
            if (this.afterimages[i].life <= 0) {
                this.afterimages.splice(i, 1);
            }
        }

        if (!this.spawningTimer.isRunning()) {
            this.spawning = false;
            this.visible = true;
        }
        if (this.spawning && !this.blinkTimer.isRunning()) {
            this.blinkTimer.run(CONSTANTS.BLINK_MS);
            this.visible = !this.visible;
        }

        let thrustInput = false;
        let thrustDir = this.direction;
        let dashTargetDir = this.direction;
        let shootInput = Keyboard.shoot || Keyboard.shootPressed;
        let dashInput = Keyboard.dashPressed;

        if (this.controlScheme.id === 'CLASSIC') {
            if (Keyboard.right) this.angle += this.shipStyle.turnSpeed;
            if (Keyboard.left) this.angle -= this.shipStyle.turnSpeed;
            this.direction = this.direction.setDirection(this.angle - Math.PI / 2);
            thrustInput = Keyboard.up;
            thrustDir = this.direction;
            dashTargetDir = this.direction;
        } else if (this.controlScheme.id === 'DIRECT') {
            const ix = (Keyboard.right ? 1 : 0) - (Keyboard.left ? 1 : 0);
            const iy = (Keyboard.down ? 1 : 0) - (Keyboard.up ? 1 : 0);
            if (ix !== 0 || iy !== 0) {
                const moveDir = new Vector2D(ix, iy).normalize();
                const targetAngle = Math.atan2(moveDir.y, moveDir.x) + Math.PI / 2;
                const diff = wrapAngle(targetAngle - this.angle);
                const maxStep = this.shipStyle.turnSpeed * 2.4;
                if (Math.abs(diff) <= maxStep) {
                    this.angle = targetAngle;
                } else {
                    this.angle += Math.sign(diff) * maxStep;
                }
                thrustInput = true;
                thrustDir = moveDir;
                dashTargetDir = moveDir;
            }
            this.direction = this.direction.setDirection(this.angle - Math.PI / 2);
            if (!thrustInput) {
                dashTargetDir = this.direction;
            }
        } else {
            const center = this.getCenter();
            const dx = MouseInput.x - center.x;
            const dy = MouseInput.y - center.y;
            if (dx * dx + dy * dy > 16.0) {
                this.angle = Math.atan2(dy, dx) + Math.PI / 2;
            }
            this.direction = this.direction.setDirection(this.angle - Math.PI / 2);

            const ix = (Keyboard.right ? 1 : 0) - (Keyboard.left ? 1 : 0);
            const iy = (Keyboard.down ? 1 : 0) - (Keyboard.up ? 1 : 0);
            if (ix !== 0 || iy !== 0) {
                const moveDir = new Vector2D(ix, iy).normalize();
                thrustInput = true;
                thrustDir = moveDir;
                dashTargetDir = moveDir;
            } else {
                dashTargetDir = this.direction;
            }
            shootInput = Keyboard.shoot || Keyboard.shootPressed || MouseInput.leftDown || MouseInput.leftPressed;
            dashInput = Keyboard.dashPressed || MouseInput.rightPressed;
        }

        // Trigger Warp Dash
        if (dashInput && this.dashCooldown <= 0 && this.dashFrames <= 0 && !this.spawning) {
            this.dashFrames = Player.DASH_DURATION;
            this.dashCooldown = Player.DASH_COOLDOWN;
            this.dashDir = new Vector2D(dashTargetDir.x, dashTargetDir.y);
            SoundManager.play('dash');
            this.gameState.onPlayerDash(this.getCenter(), this.dashDir, this.shipStyle.accent);
        }

        // Fire laser(s)
        if (shootInput && !this.fireRateTimer.isRunning() && !this.spawning) {
            let cooldown = this.shipStyle.fireCooldownMs;
            if (this.rapidFireFrames > 0) {
                cooldown = Math.max(45, Math.floor(cooldown / 2));
            }
            const laserTex = Assets[this.shipStyle.laserKey];
            if (this.spreadShotFrames > 0) {
                const offsets = [-0.16, 0.0, 0.16];
                for (const off of offsets) {
                    const a = this.angle + off;
                    const d = new Vector2D(Math.cos(a - Math.PI / 2), Math.sin(a - Math.PI / 2));
                    this.gameState.movingObjects.unshift(
                        new Laser(
                            this.getCenter().add(d.scale(this.height * 0.52)),
                            d,
                            CONSTANTS.LASER_SPEED,
                            a,
                            laserTex,
                            this.gameState,
                            false
                        )
                    );
                }
            } else {
                this.gameState.movingObjects.unshift(
                    new Laser(
                        this.getCenter().add(this.direction.scale(this.height * 0.52)),
                        this.direction,
                        CONSTANTS.LASER_SPEED,
                        this.angle,
                        laserTex,
                        this.gameState,
                        false
                    )
                );
            }
            this.fireRateTimer.run(cooldown);
            SoundManager.play('disparo');
        }

        const shipAcc = this.shipStyle.acceleration;
        if (this.dashFrames > 0) {
            this.dashFrames--;
            const cx = this.position.x + this.width / 2;
            const cy = this.position.y + this.height / 2;
            this.afterimages.push({ cx, cy, angle: this.angle, life: 14, maxLife: 14 });
            this.velocity = this.dashDir.scale(15.5);
            this.accelerating = true;
            this.thrustVisual = 1.3;
            this.emitExhaustParticles();
            if (this.dashFrames === 0) {
                this.velocity = this.dashDir.scale(this.maxSpeed * 0.85);
            }
            SoundManager.updateThrusterFade(false);
        } else if (thrustInput) {
            this.acceleration = thrustDir.scale(shipAcc);
            this.accelerating = true;
            this.thrustVisual = Math.min(1.0, this.thrustVisual + 0.28);
            this.emitExhaustParticles();
            this.velocity = this.velocity.add(this.acceleration).limit(this.maxSpeed);
            SoundManager.updateThrusterFade(true);
        } else {
            const decel = shipAcc * 0.48;
            if (this.velocity.getMagnitude() > decel) {
                this.acceleration = this.velocity.scale(-1).normalize().scale(decel);
            } else {
                this.velocity = new Vector2D();
                this.acceleration = new Vector2D();
            }
            this.accelerating = false;
            this.thrustVisual = Math.max(0.0, this.thrustVisual - 0.16);
            this.velocity = this.velocity.add(this.acceleration).limit(this.maxSpeed);
            SoundManager.updateThrusterFade(false);
        }

        this.position = this.position.add(this.velocity);

        const cx = this.position.x + this.width / 2;
        const cy = this.position.y + this.height / 2;
        if (cx >= CONSTANTS.WIDTH) this.position.x -= CONSTANTS.WIDTH;
        else if (cx < 0) this.position.x += CONSTANTS.WIDTH;
        if (cy >= CONSTANTS.HEIGHT) this.position.y -= CONSTANTS.HEIGHT;
        else if (cy < 0) this.position.y += CONSTANTS.HEIGHT;

        this.fireRateTimer.update();
        this.spawningTimer.update();
        this.blinkTimer.update();
    }

    emitExhaustParticles() {
        const cx = this.position.x + this.width / 2;
        const cy = this.position.y + this.height / 2;
        const cos = Math.cos(this.angle);
        const sin = Math.sin(this.angle);
        const nx = this.shipStyle.nozzleOffsetX;
        const ny = this.height / 2 - 2.0;
        const sides = [-nx, nx];
        const accent = this.shipStyle.accent;
        const brightAccent = brighter(accent);
        const back = this.direction.scale(-1);
        const backAngle = Math.atan2(back.y, back.x);

        for (const lx of sides) {
            const wx = cx + lx * cos - ny * sin;
            const wy = cy + lx * sin + ny * cos;
            const spread = (Math.random() - 0.5) * 0.36;
            const a = backAngle + spread;
            const sp = 1.8 + Math.random() * 2.2;
            const pVel = new Vector2D(Math.cos(a) * sp, Math.sin(a) * sp);
            const c = Math.random() < 0.32 ? { r: 255, g: 255, b: 255 } : Math.random() < 0.65 ? accent : brightAccent;
            this.gameState.addExhaustParticle(new Vector2D(wx, wy), pVel, c);
        }
    }

    destroy() {
        if (this.dead) return;
        SoundManager.stopThruster();
        SoundManager.play('playerHit');
        this.gameState.onPlayerHit(this.getCenter(), this.shipStyle.accent);
        this.gameState.loseLife();
        if (this.gameState.lives <= 0) {
            super.destroy();
            return;
        }
        this.spawning = true;
        this.spawningTimer.run(CONSTANTS.SPAWN_INVULN_MS);
        this.respawn();
    }

    respawn() {
        this.angle = 0;
        this.velocity = new Vector2D();
        this.acceleration = new Vector2D();
        this.direction = new Vector2D(0, -1);
        this.accelerating = false;
        this.thrustVisual = 0;
        this.dashFrames = 0;
        this.afterimages = [];
        this.position = new Vector2D(
            CONSTANTS.WIDTH / 2 - this.width / 2,
            CONSTANTS.HEIGHT / 2 - this.height / 2
        );
    }

    draw(ctx) {
        if (this.afterimages.length > 0) {
            for (let i = 0; i < this.afterimages.length; i++) {
                const ai = this.afterimages[i];
                const alpha = Math.max(0.05, 0.5 * (ai.life / ai.maxLife));
                ctx.save();
                ctx.globalAlpha = alpha;
                ctx.translate(ai.cx, ai.cy);
                ctx.rotate(ai.angle);
                ctx.drawImage(this.texture, -this.width / 2, -this.height / 2, this.width, this.height);
                ctx.restore();
            }
        }

        if (!this.visible) return;

        const dxOffsets = [-CONSTANTS.WIDTH, 0, CONSTANTS.WIDTH];
        const dyOffsets = [-CONSTANTS.HEIGHT, 0, CONSTANTS.HEIGHT];
        const pad = 42.0;
        for (const dx of dxOffsets) {
            const rx = this.position.x + dx;
            if (rx + this.width + pad < 0 || rx - pad > CONSTANTS.WIDTH) continue;
            for (const dy of dyOffsets) {
                const ry = this.position.y + dy;
                if (ry + this.height + pad < 0 || ry - pad > CONSTANTS.HEIGHT) continue;
                this.drawShipAt(ctx, rx + this.width / 2, ry + this.height / 2);
            }
        }
    }

    drawShipAt(ctx, cx, cy) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(this.angle);

        const nozzleX = this.shipStyle.nozzleOffsetX;
        const nozzleY = this.height / 2 - 4.0;
        const speedBoost = Math.min(0.45, (this.velocity.getMagnitude() / this.maxSpeed) * 0.45);
        const power = Math.max(0.18, this.thrustVisual + (this.accelerating ? speedBoost : 0));
        this.drawThrusterPlume(ctx, -nozzleX, nozzleY, power, this.accelerating);
        this.drawThrusterPlume(ctx, nozzleX, nozzleY, power, this.accelerating);

        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(this.texture, -this.width / 2, -this.height / 2, this.width, this.height);
        ctx.restore();

        if (this.shieldFrames > 0) {
            if (this.shieldFrames > 120 || Math.floor(this.flameTick / 4 + this.shieldFrames / 5) % 2 === 0) {
                const bubble = Assets.shieldBubbleSprite;
                if (bubble) {
                    ctx.drawImage(bubble, Math.floor(cx - bubble.width / 2), Math.floor(cy - bubble.height / 2));
                }
            }
        }
    }

    drawThrusterPlume(ctx, nx, ny, power, active) {
        const flicker = 0.85 + 0.30 * Math.sin(this.flameTick * 1.15 + nx * 1.7);
        const len = (active ? 26.0 : 12.0) * power * flicker + (active ? Math.random() * 6.0 : 0.0);
        const wOuter = (active ? 5.2 : 3.2) * Math.min(1.15, power);

        const haloR = Math.floor(Math.max(7.0, len * 0.9));
        const glowSprite = active ? this.thrusterGlowActive : this.thrusterGlowIdle;
        if (glowSprite) {
            ctx.drawImage(glowSprite, Math.floor(nx - haloR), Math.floor(ny + len * 0.32 - haloR), haloR * 2, haloR * 2);
        }

        ctx.beginPath();
        ctx.moveTo(nx - wOuter, ny);
        ctx.quadraticCurveTo(nx - wOuter * 0.65, ny + len * 0.55, nx, ny + len);
        ctx.quadraticCurveTo(nx + wOuter * 0.65, ny + len * 0.55, nx + wOuter, ny);
        ctx.closePath();
        ctx.fillStyle = active ? this.plumeOuterActive : this.plumeOuterIdle;
        ctx.fill();

        const coreLen = len * 0.62;
        const wCore = wOuter * 0.54;
        ctx.beginPath();
        ctx.moveTo(nx - wCore, ny);
        ctx.quadraticCurveTo(nx - wCore * 0.5, ny + coreLen * 0.55, nx, ny + coreLen);
        ctx.quadraticCurveTo(nx + wCore * 0.5, ny + coreLen * 0.55, nx + wCore, ny);
        ctx.closePath();
        ctx.fillStyle = active ? this.plumeInnerActive : this.plumeInnerIdle;
        ctx.fill();
    }
}
