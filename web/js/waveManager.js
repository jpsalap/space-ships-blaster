import { CONSTANTS } from './constants.js';
import { Vector2D } from './vector2d.js';

export class WaveManager {
    static INITIAL_ASTEROIDS = 2;
    static WAVE_BANNER_DURATION = 110;
    static SPEED_INCREMENT_PER_WAVE = 0.18;
    static MAX_SPEED_BONUS = 1.8;
    static SAFE_SPAWN_MIN_DISTANCE = 240.0;
    static UFO_START_WAVE = 3;

    constructor() {
        this.wave = 0;
        this.nextAsteroidCount = WaveManager.INITIAL_ASTEROIDS;
        this.waveBannerTimer = 0;
        this.ufoSpawnCooldown = 0;
    }

    startNextWave() {
        this.wave++;
        this.waveBannerTimer = WaveManager.WAVE_BANNER_DURATION;
        if (this.wave >= WaveManager.UFO_START_WAVE) {
            this.ufoSpawnCooldown = 260 + Math.floor(Math.random() * 180);
        }
        const count = this.nextAsteroidCount;
        this.nextAsteroidCount++;
        return count;
    }

    tickBanner() {
        if (this.waveBannerTimer > 0) {
            this.waveBannerTimer--;
        }
    }

    isBannerActive() {
        return this.waveBannerTimer > 0;
    }

    shouldSpawnUfo(gameOver, hasActiveUfo) {
        if (gameOver || this.wave < WaveManager.UFO_START_WAVE || hasActiveUfo) {
            return false;
        }
        this.ufoSpawnCooldown--;
        if (this.ufoSpawnCooldown <= 0) {
            this.ufoSpawnCooldown = Math.max(400, 780 - (this.wave - WaveManager.UFO_START_WAVE) * 75);
            return true;
        }
        return false;
    }

    getWaveSpeedMultiplier() {
        return 1.0 + Math.min(WaveManager.MAX_SPEED_BONUS, (this.wave - 1) * WaveManager.SPEED_INCREMENT_PER_WAVE);
    }

    static wrappedDistance(x1, y1, x2, y2) {
        let dx = Math.abs(x1 - x2) % CONSTANTS.WIDTH;
        if (dx > CONSTANTS.WIDTH * 0.5) dx = CONSTANTS.WIDTH - dx;
        let dy = Math.abs(y1 - y2) % CONSTANTS.HEIGHT;
        if (dy > CONSTANTS.HEIGHT * 0.5) dy = CONSTANTS.HEIGHT - dy;
        return Math.hypot(dx, dy);
    }

    findSafeEdgeSpawn(spriteW, spriteH, playerCenter) {
        const center = playerCenter || new Vector2D(CONSTANTS.WIDTH / 2, CONSTANTS.HEIGHT / 2);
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
            const d = WaveManager.wrappedDistance(x + spriteW / 2, y + spriteH / 2, center.x, center.y);
            if (d >= WaveManager.SAFE_SPAWN_MIN_DISTANCE) {
                return new Vector2D(x, y);
            }
            if (d > bestDist) {
                bestDist = d;
                best = new Vector2D(x, y);
            }
        }
        return best;
    }
}
