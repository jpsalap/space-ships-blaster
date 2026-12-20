import { Assets, createRadialGlowSprite } from './assets.js';
import { Sonidos } from './audio.js';
import { ASTEROID_SIZE, CONSTANTS, SHIP_STYLES, brighter, rgba } from './constants.js';
import { Crono } from './crono.js';
import { Keyboard, MouseInput } from './input.js';
import { Vector2D } from './vector2d.js';

export class MovingObj {
    constructor(posicion, velocidad, maxV, textura, gameState) {
        this.posicion = posicion;
        this.velocidad = velocidad;
        this.maxV = maxV;
        this.textura = textura;
        this.gameState = gameState;
        this.width = textura ? textura.width : 0;
        this.height = textura ? textura.height : 0;
        this.angulo = 0;
        this.dead = false;
    }

    getCenterX() {
        return this.posicion.x + this.width * 0.5;
    }

    getCenterY() {
        return this.posicion.y + this.height * 0.5;
    }

    getCenter() {
        return new Vector2D(this.getCenterX(), this.getCenterY());
    }

    collidesWith() {
        if (this.dead) return;
        const list = this.gameState.movingObj;
        const selfCx = this.getCenterX();
        const selfCy = this.getCenterY();
        const selfIsUfo = this instanceof Ufo;
        let radiusB = this instanceof Jugador
            ? Math.min(this.width, this.height) * 0.36
            : Math.min(this.width, this.height) * 0.46;
        if (this instanceof Laser && this.fromEnemy) radiusB = 7;

        for (let i = list.length - 1; i >= 0; i--) {
            if (this.dead) break;
            if (i >= list.length) continue;
            const m = list[i];
            if (m === this || m.dead) continue;

            let dx = Math.abs(m.getCenterX() - selfCx);
            let dy = Math.abs(m.getCenterY() - selfCy);
            if (!selfIsUfo && !(m instanceof Ufo)) {
                dx %= CONSTANTS.WIDTH;
                if (dx > CONSTANTS.WIDTH * 0.5) dx = CONSTANTS.WIDTH - dx;
                dy %= CONSTANTS.HEIGHT;
                if (dy > CONSTANTS.HEIGHT * 0.5) dy = CONSTANTS.HEIGHT - dy;
            }
            let radiusA = m instanceof Jugador
                ? Math.min(m.width, m.height) * 0.36
                : Math.min(m.width, m.height) * 0.46;
            if (m instanceof Laser && m.fromEnemy) radiusA = 7;

            const sumR = radiusA + radiusB;
            if (dx < sumR && dy < sumR && dx * dx + dy * dy < sumR * sumR) {
                this.objectCollision(m, this);
            }
        }
    }

    objectCollision(a, b) {
        if (a instanceof Asteroid && b instanceof Asteroid) return;
        if (a instanceof Laser && b instanceof Laser) return;
        if ((a instanceof Ufo && b instanceof Asteroid) || (a instanceof Asteroid && b instanceof Ufo)) return;

        if (a instanceof Laser) {
            if (!a.fromEnemy && b instanceof Jugador) return;
            if (a.fromEnemy && (b instanceof Ufo || b instanceof Asteroid)) return;
        }
        if (b instanceof Laser) {
            if (!b.fromEnemy && a instanceof Jugador) return;
            if (b.fromEnemy && (a instanceof Ufo || a instanceof Asteroid)) return;
        }

        if (a instanceof Jugador && (a.spawning || a.isDashing())) return;
        if (b instanceof Jugador && (b.spawning || b.isDashing())) return;

        if (a instanceof Jugador && a.hasShield()) {
            this.gameState.onShieldAbsorb(b.getCenter());
            b.destroy();
            return;
        }
        if (b instanceof Jugador && b.hasShield()) {
            this.gameState.onShieldAbsorb(a.getCenter());
            a.destroy();
            return;
        }

        const impactCenter = a instanceof Laser
            ? b.getCenter()
            : b instanceof Laser
                ? a.getCenter()
                : this.getCenter();
        this.gameState.playExplosion(impactCenter);
        a.destroy();
        b.destroy();
    }

    destroy() {
        this.dead = true;
        const idx = this.gameState.movingObj.indexOf(this);
        if (idx !== -1) {
            this.gameState.movingObj.splice(idx, 1);
        }
    }
}

export class Laser extends MovingObj {
    constructor(posicion, velocidad, maxV, angulo, textura, gameState, fromEnemy = false) {
        super(posicion, velocidad, maxV, textura, gameState);
        this.angulo = angulo;
        this.velocidad = velocidad.scale(maxV);
        this.fromEnemy = fromEnemy;
    }

    update() {
        if (this.gameState.gameOver || this.gameState.lives <= 0) {
            this.destroy();
            return;
        }
        this.posicion = this.posicion.add(this.velocidad);
        if (
            this.posicion.x < -20 ||
            this.posicion.x > CONSTANTS.WIDTH + 20 ||
            this.posicion.y < -20 ||
            this.posicion.y > CONSTANTS.HEIGHT + 20
        ) {
            this.destroy();
            return;
        }
        this.collidesWith();
    }

    draw(ctx) {
        if (this.fromEnemy) {
            const orb = Assets.enemyPlasmaOrb;
            if (orb) {
                ctx.drawImage(orb, Math.floor(this.posicion.x - orb.width / 2), Math.floor(this.posicion.y - orb.height / 2));
            }
            return;
        }
        ctx.save();
        ctx.translate(this.posicion.x, this.posicion.y);
        ctx.rotate(this.angulo);
        ctx.drawImage(this.textura, -this.width / 2, -this.height / 2);
        ctx.restore();
    }

    getCenterX() {
        return this.posicion.x;
    }

    getCenterY() {
        return this.posicion.y;
    }

    getCenter() {
        return new Vector2D(this.posicion.x, this.posicion.y);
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

export class Asteroid extends MovingObj {
    constructor(posicion, velocidad, maxV, textura, gameState, size) {
        super(posicion, velocidad, maxV, textura, gameState);
        this.size = size;
        this.velocidad = velocidad.scale(maxV);
        this.angulo = Math.random() * Math.PI * 2;
        this.spinSpeed = computeSpinSpeed(size);
    }

    destroy() {
        if (this.dead) return;
        const points = this.size ? this.size.points : CONSTANTS.ASTEROID_SCORE;
        this.gameState.divideAsteroid(this);
        this.gameState.onAsteroidDestroyed(this.getCenter(), this.size, points);
        super.destroy();
    }

    update() {
        this.posicion = this.posicion.add(this.velocidad);
        const cx = this.posicion.x + this.width / 2;
        const cy = this.posicion.y + this.height / 2;
        if (cx >= CONSTANTS.WIDTH) this.posicion.x -= CONSTANTS.WIDTH;
        else if (cx < 0) this.posicion.x += CONSTANTS.WIDTH;
        if (cy >= CONSTANTS.HEIGHT) this.posicion.y -= CONSTANTS.HEIGHT;
        else if (cy < 0) this.posicion.y += CONSTANTS.HEIGHT;
        this.angulo += this.spinSpeed;
    }

    draw(ctx) {
        const dxOffsets = [-CONSTANTS.WIDTH, 0, CONSTANTS.WIDTH];
        const dyOffsets = [-CONSTANTS.HEIGHT, 0, CONSTANTS.HEIGHT];
        for (const dx of dxOffsets) {
            const rx = this.posicion.x + dx;
            if (rx + this.width < 0 || rx > CONSTANTS.WIDTH) continue;
            for (const dy of dyOffsets) {
                const ry = this.posicion.y + dy;
                if (ry + this.height < 0 || ry > CONSTANTS.HEIGHT) continue;
                ctx.save();
                ctx.translate(rx + this.width / 2, ry + this.height / 2);
                ctx.rotate(this.angulo);
                ctx.drawImage(this.textura, -this.width / 2, -this.height / 2);
                ctx.restore();
            }
        }
    }
}

export class Ufo extends MovingObj {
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
        this.velocidad = this.velocidad.scale(this.maxV);
    }

    update() {
        this.wavePhase += this.waveFreq;
        this.posicion.x += this.velocidad.x;
        let ny = this.baseY + Math.sin(this.wavePhase) * this.waveAmplitude;
        ny = Math.max(55, Math.min(CONSTANTS.HEIGHT - this.height - 45, ny));
        this.posicion.y = ny;

        if (this.velocidad.x > 0 && this.posicion.x > CONSTANTS.WIDTH + 20) {
            super.destroy();
            return;
        }
        if (this.velocidad.x < 0 && this.posicion.x < -this.width - 20) {
            super.destroy();
            return;
        }

        this.fireTimer--;
        if (this.fireTimer <= 0 && !this.gameState.gameOver) {
            this.fireAtPlayer();
            this.fireTimer = this.fireInterval;
        }

        this.collidesWith();
    }

    fireAtPlayer() {
        const target = this.gameState.player;
        if (!target || !this.gameState.movingObj.includes(target)) return;
        const toPlayer = target.getCenter().subtract(this.getCenter());
        let aimAngle = Math.atan2(toPlayer.y, toPlayer.x);
        const spread = Math.max(0.04, 0.22 - (this.waveNumber - 3) * 0.035);
        aimAngle += (Math.random() * 2 - 1) * spread;
        const dir = new Vector2D(Math.cos(aimAngle), Math.sin(aimAngle));
        const boltSpeed = 6.8 + Math.min(3.2, (this.waveNumber - 3) * 0.4);
        this.gameState.movingObj.push(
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
        Sonidos.play('ufoLaser');
    }

    destroy() {
        if (this.dead) return;
        this.gameState.onUfoDestroyed(this.getCenter());
        super.destroy();
    }

    draw(ctx) {
        ctx.drawImage(this.textura, Math.floor(this.posicion.x), Math.floor(this.posicion.y));
    }
}

function wrapAngle(a) {
    let r = a;
    while (r > Math.PI) r -= Math.PI * 2;
    while (r < -Math.PI) r += Math.PI * 2;
    return r;
}

export class Jugador extends MovingObj {
    static SHIP_SIZE = 44;
    static POWERUP_DURATION = 360;
    static DASH_DURATION = 10;
    static DASH_COOLDOWN = 450;

    constructor(posicion, velocidad, maxV, textura, gameState, shipStyle, controlScheme) {
        const style = shipStyle || SHIP_STYLES[0];
        super(posicion, velocidad, style.maxSpeed, textura, gameState);
        this.width = Jugador.SHIP_SIZE;
        this.height = Jugador.SHIP_SIZE;
        this.shipStyle = style;
        this.controlScheme = controlScheme;

        const accent = style.accent;
        this.thrusterGlowActive = createRadialGlowSprite(26, accent, 175, 70);
        this.thrusterGlowIdle = createRadialGlowSprite(16, accent, 85, 25);
        this.plumeOuterActive = rgba(accent, 235 / 255);
        this.plumeOuterIdle = rgba(accent, 150 / 255);
        this.plumeInnerActive = 'rgba(255, 255, 255, 0.961)';
        this.plumeInnerIdle = 'rgba(255, 255, 255, 0.667)';

        this.direccion = new Vector2D(0, -1);
        this.aceleracion = new Vector2D();
        this.acelerando = false;
        this.firerate = new Crono();
        this.spawningTime = new Crono();
        this.titilar = new Crono();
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

    activateShield() { this.shieldFrames = Jugador.POWERUP_DURATION; }
    activateRapidFire() { this.rapidFireFrames = Jugador.POWERUP_DURATION; }
    activateSpreadShot() { this.spreadShotFrames = Jugador.POWERUP_DURATION; }

    hasShield() { return this.shieldFrames > 0; }
    hasRapidFire() { return this.rapidFireFrames > 0; }
    hasSpreadShot() { return this.spreadShotFrames > 0; }
    isDashing() { return this.dashFrames > 0; }
    isDashReady() { return this.dashCooldown <= 0 && this.dashFrames <= 0; }

    getShieldRatio() { return this.shieldFrames / Jugador.POWERUP_DURATION; }
    getRapidFireRatio() { return this.rapidFireFrames / Jugador.POWERUP_DURATION; }
    getSpreadShotRatio() { return this.spreadShotFrames / Jugador.POWERUP_DURATION; }
    getDashCooldownRatio() {
        return this.dashCooldown <= 0 ? 1.0 : 1.0 - this.dashCooldown / Jugador.DASH_COOLDOWN;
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

        if (!this.spawningTime.isRunning()) {
            this.spawning = false;
            this.visible = true;
        }
        if (this.spawning && !this.titilar.isRunning()) {
            this.titilar.run(CONSTANTS.TITILAR);
            this.visible = !this.visible;
        }

        let thrustInput = false;
        let thrustDir = this.direccion;
        let dashTargetDir = this.direccion;
        let shootInput = Keyboard.shoot || Keyboard.shootPressed;
        let dashInput = Keyboard.dashPressed;

        if (this.controlScheme.id === 'CLASSIC') {
            if (Keyboard.right) this.angulo += this.shipStyle.turnSpeed;
            if (Keyboard.left) this.angulo -= this.shipStyle.turnSpeed;
            this.direccion = this.direccion.setDireccion(this.angulo - Math.PI / 2);
            thrustInput = Keyboard.up;
            thrustDir = this.direccion;
            dashTargetDir = this.direccion;
        } else if (this.controlScheme.id === 'DIRECT') {
            const ix = (Keyboard.right ? 1 : 0) - (Keyboard.left ? 1 : 0);
            const iy = (Keyboard.down ? 1 : 0) - (Keyboard.up ? 1 : 0);
            if (ix !== 0 || iy !== 0) {
                const moveDir = new Vector2D(ix, iy).normalizar();
                const targetAngle = Math.atan2(moveDir.y, moveDir.x) + Math.PI / 2;
                const diff = wrapAngle(targetAngle - this.angulo);
                const maxStep = this.shipStyle.turnSpeed * 2.4;
                if (Math.abs(diff) <= maxStep) {
                    this.angulo = targetAngle;
                } else {
                    this.angulo += Math.sign(diff) * maxStep;
                }
                thrustInput = true;
                thrustDir = moveDir;
                dashTargetDir = moveDir;
            }
            this.direccion = this.direccion.setDireccion(this.angulo - Math.PI / 2);
            if (!thrustInput) {
                dashTargetDir = this.direccion;
            }
        } else {
            // MOUSE_AIM
            const center = this.getCenter();
            const dx = MouseInput.x - center.x;
            const dy = MouseInput.y - center.y;
            if (dx * dx + dy * dy > 16.0) {
                this.angulo = Math.atan2(dy, dx) + Math.PI / 2;
            }
            this.direccion = this.direccion.setDireccion(this.angulo - Math.PI / 2);

            const ix = (Keyboard.right ? 1 : 0) - (Keyboard.left ? 1 : 0);
            const iy = (Keyboard.down ? 1 : 0) - (Keyboard.up ? 1 : 0);
            if (ix !== 0 || iy !== 0) {
                const moveDir = new Vector2D(ix, iy).normalizar();
                thrustInput = true;
                thrustDir = moveDir;
                dashTargetDir = moveDir;
            } else {
                dashTargetDir = this.direccion;
            }
            shootInput = Keyboard.shoot || Keyboard.shootPressed || MouseInput.leftDown || MouseInput.leftPressed;
            dashInput = Keyboard.dashPressed || MouseInput.rightPressed;
        }

        // Trigger Warp Dash
        if (dashInput && this.dashCooldown <= 0 && this.dashFrames <= 0 && !this.spawning) {
            this.dashFrames = Jugador.DASH_DURATION;
            this.dashCooldown = Jugador.DASH_COOLDOWN;
            this.dashDir = new Vector2D(dashTargetDir.x, dashTargetDir.y);
            Sonidos.play('dash');
            this.gameState.onPlayerDash(this.getCenter(), this.dashDir, this.shipStyle.accent);
        }

        // Fire laser(s)
        if (shootInput && !this.firerate.isRunning() && !this.spawning) {
            let cooldown = this.shipStyle.fireCooldownMs;
            if (this.rapidFireFrames > 0) {
                cooldown = Math.max(45, Math.floor(cooldown / 2));
            }
            const laserTex = Assets[this.shipStyle.laserKey];
            if (this.spreadShotFrames > 0) {
                const offsets = [-0.16, 0.0, 0.16];
                for (const off of offsets) {
                    const a = this.angulo + off;
                    const d = new Vector2D(Math.cos(a - Math.PI / 2), Math.sin(a - Math.PI / 2));
                    this.gameState.movingObj.unshift(
                        new Laser(
                            this.getCenter().add(d.scale(this.height * 0.52)),
                            d,
                            CONSTANTS.VLASER,
                            a,
                            laserTex,
                            this.gameState,
                            false
                        )
                    );
                }
            } else {
                this.gameState.movingObj.unshift(
                    new Laser(
                        this.getCenter().add(this.direccion.scale(this.height * 0.52)),
                        this.direccion,
                        CONSTANTS.VLASER,
                        this.angulo,
                        laserTex,
                        this.gameState,
                        false
                    )
                );
            }
            this.firerate.run(cooldown);
            Sonidos.play('disparo');
        }

        const shipAcc = this.shipStyle.acceleration;
        if (this.dashFrames > 0) {
            this.dashFrames--;
            const cx = this.posicion.x + this.width / 2;
            const cy = this.posicion.y + this.height / 2;
            this.afterimages.push({ cx, cy, angle: this.angulo, life: 14, maxLife: 14 });
            this.velocidad = this.dashDir.scale(15.5);
            this.acelerando = true;
            this.thrustVisual = 1.3;
            this.emitExhaustParticles();
            if (this.dashFrames === 0) {
                this.velocidad = this.dashDir.scale(this.maxV * 0.85);
            }
            Sonidos.updateThrusterFade(false);
        } else if (thrustInput) {
            this.aceleracion = thrustDir.scale(shipAcc);
            this.acelerando = true;
            this.thrustVisual = Math.min(1.0, this.thrustVisual + 0.28);
            this.emitExhaustParticles();
            this.velocidad = this.velocidad.add(this.aceleracion).limitev(this.maxV);
            Sonidos.updateThrusterFade(true);
        } else {
            const decel = shipAcc * 0.48;
            if (this.velocidad.getMagni() > decel) {
                this.aceleracion = this.velocidad.scale(-1).normalizar().scale(decel);
            } else {
                this.velocidad = new Vector2D();
                this.aceleracion = new Vector2D();
            }
            this.acelerando = false;
            this.thrustVisual = Math.max(0.0, this.thrustVisual - 0.16);
            this.velocidad = this.velocidad.add(this.aceleracion).limitev(this.maxV);
            Sonidos.updateThrusterFade(false);
        }

        this.posicion = this.posicion.add(this.velocidad);

        const cx = this.posicion.x + this.width / 2;
        const cy = this.posicion.y + this.height / 2;
        if (cx >= CONSTANTS.WIDTH) this.posicion.x -= CONSTANTS.WIDTH;
        else if (cx < 0) this.posicion.x += CONSTANTS.WIDTH;
        if (cy >= CONSTANTS.HEIGHT) this.posicion.y -= CONSTANTS.HEIGHT;
        else if (cy < 0) this.posicion.y += CONSTANTS.HEIGHT;

        this.firerate.update();
        this.spawningTime.update();
        this.titilar.update();
        this.collidesWith();
    }

    emitExhaustParticles() {
        const cx = this.posicion.x + this.width / 2;
        const cy = this.posicion.y + this.height / 2;
        const cos = Math.cos(this.angulo);
        const sin = Math.sin(this.angulo);
        const nx = this.shipStyle.nozzleOffsetX;
        const ny = this.height / 2 - 2.0;
        const sides = [-nx, nx];
        const accent = this.shipStyle.accent;
        const brightAccent = brighter(accent);
        const back = this.direccion.scale(-1);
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
        Sonidos.stopThruster();
        Sonidos.play('playerHit');
        this.gameState.onPlayerHit(this.getCenter(), this.shipStyle.accent);
        this.gameState.restarVida();
        if (this.gameState.lives <= 0) {
            super.destroy();
            return;
        }
        this.spawning = true;
        this.spawningTime.run(CONSTANTS.SPAWNING_T);
        this.restablecer();
    }

    restablecer() {
        this.angulo = 0;
        this.velocidad = new Vector2D();
        this.aceleracion = new Vector2D();
        this.direccion = new Vector2D(0, -1);
        this.acelerando = false;
        this.thrustVisual = 0;
        this.dashFrames = 0;
        this.afterimages = [];
        this.posicion = new Vector2D(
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
                ctx.drawImage(this.textura, -this.width / 2, -this.height / 2, this.width, this.height);
                ctx.restore();
            }
        }

        if (!this.visible) return;

        const dxOffsets = [-CONSTANTS.WIDTH, 0, CONSTANTS.WIDTH];
        const dyOffsets = [-CONSTANTS.HEIGHT, 0, CONSTANTS.HEIGHT];
        const pad = 42.0;
        for (const dx of dxOffsets) {
            const rx = this.posicion.x + dx;
            if (rx + this.width + pad < 0 || rx - pad > CONSTANTS.WIDTH) continue;
            for (const dy of dyOffsets) {
                const ry = this.posicion.y + dy;
                if (ry + this.height + pad < 0 || ry - pad > CONSTANTS.HEIGHT) continue;
                this.drawShipAt(ctx, rx + this.width / 2, ry + this.height / 2);
            }
        }
    }

    drawShipAt(ctx, cx, cy) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(this.angulo);

        const nozzleX = this.shipStyle.nozzleOffsetX;
        const nozzleY = this.height / 2 - 4.0;
        const speedBoost = Math.min(0.45, (this.velocidad.getMagni() / this.maxV) * 0.45);
        const power = Math.max(0.18, this.thrustVisual + (this.acelerando ? speedBoost : 0));
        this.drawThrusterPlume(ctx, -nozzleX, nozzleY, power, this.acelerando);
        this.drawThrusterPlume(ctx, nozzleX, nozzleY, power, this.acelerando);

        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(this.textura, -this.width / 2, -this.height / 2, this.width, this.height);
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
