import { CONSTANTS } from './constants.js';
import { Asteroid, Laser, Ufo } from './entities.js';

const CELL_SIZE = 100;
const GRID_COLS = CONSTANTS.WIDTH / CELL_SIZE;   // 10
const GRID_ROWS = CONSTANTS.HEIGHT / CELL_SIZE;  // 7
const CELL_COUNT = GRID_COLS * GRID_ROWS;        // 70
const SPATIAL_GRID_THRESHOLD = 12;
const MAX_QUERY_RADIUS = 16.0;

function wrapCoord(value, size) {
    const m = value % size;
    return m < 0 ? m + size : m;
}

function cellIndex(x, y) {
    const gx = wrapCoord(Math.floor(x / CELL_SIZE), GRID_COLS);
    const gy = wrapCoord(Math.floor(y / CELL_SIZE), GRID_ROWS);
    return gy * GRID_COLS + gx;
}

function intersectsWrapped(x1, y1, r1, x2, y2, r2) {
    let dx = Math.abs(x1 - x2);
    if (dx >= CONSTANTS.WIDTH) dx %= CONSTANTS.WIDTH;
    if (dx > CONSTANTS.WIDTH * 0.5) dx = CONSTANTS.WIDTH - dx;
    const sumR = r1 + r2;
    if (dx >= sumR) return false;
    let dy = Math.abs(y1 - y2);
    if (dy >= CONSTANTS.HEIGHT) dy %= CONSTANTS.HEIGHT;
    if (dy > CONSTANTS.HEIGHT * 0.5) dy = CONSTANTS.HEIGHT - dy;
    return dy < sumR && dx * dx + dy * dy < sumR * sumR;
}

function intersectsDirect(x1, y1, r1, x2, y2, r2) {
    const dx = Math.abs(x1 - x2);
    const sumR = r1 + r2;
    if (dx >= sumR) return false;
    const dy = Math.abs(y1 - y2);
    return dy < sumR && dx * dx + dy * dy < sumR * sumR;
}

export class CollisionSystem {
    constructor() {
        this.asteroids = [];
        this.playerLasers = [];
        this.enemyLasers = [];
        this.ufos = [];
        this.grid = Array.from({ length: CELL_COUNT }, () => []);
        this.lastPairChecks = 0;
    }

    resolve(objects, player, gameState) {
        this.asteroids.length = 0;
        this.playerLasers.length = 0;
        this.enemyLasers.length = 0;
        this.ufos.length = 0;
        this.lastPairChecks = 0;

        for (let i = 0, n = objects.length; i < n; i++) {
            const obj = objects[i];
            if (obj.dead) continue;
            if (obj instanceof Asteroid) {
                this.asteroids.push(obj);
            } else if (obj instanceof Laser) {
                if (obj.fromEnemy) this.enemyLasers.push(obj);
                else this.playerLasers.push(obj);
            } else if (obj instanceof Ufo) {
                this.ufos.push(obj);
            }
        }

        const useGrid = this.asteroids.length >= SPATIAL_GRID_THRESHOLD &&
            (this.playerLasers.length > 0 || (player && !player.dead));
        if (useGrid) {
            this.buildAsteroidGrid();
        }

        // 1. Player lasers vs asteroids & UFOs
        if (!gameState.gameOver && gameState.lives > 0) {
            for (let i = 0, n = this.playerLasers.length; i < n; i++) {
                const laser = this.playerLasers[i];
                if (laser.dead) continue;
                const lx = laser.getCenterX();
                const ly = laser.getCenterY();
                const lr = laser.getCollisionRadius();

                let hit = false;
                const candidates = useGrid ? this.grid[cellIndex(lx, ly)] : this.asteroids;
                for (let j = 0, m = candidates.length; j < m; j++) {
                    const ast = candidates[j];
                    if (ast.dead) continue;
                    this.lastPairChecks++;
                    if (intersectsWrapped(lx, ly, lr, ast.getCenterX(), ast.getCenterY(), ast.getCollisionRadius())) {
                        gameState.playExplosion(ast.getCenter());
                        laser.destroy();
                        ast.destroy();
                        hit = true;
                        break;
                    }
                }
                if (hit) continue;

                for (let j = 0, m = this.ufos.length; j < m; j++) {
                    const ufo = this.ufos[j];
                    if (ufo.dead) continue;
                    this.lastPairChecks++;
                    if (intersectsDirect(lx, ly, lr, ufo.getCenterX(), ufo.getCenterY(), ufo.getCollisionRadius())) {
                        gameState.playExplosion(ufo.getCenter());
                        laser.destroy();
                        ufo.destroy();
                        break;
                    }
                }
            }
        }

        // 2. Player vs asteroids, UFOs & enemy lasers
        if (!player || player.dead || player.spawning || player.isDashing()) {
            return;
        }

        const px = player.getCenterX();
        const py = player.getCenterY();
        const pr = player.getCollisionRadius();

        const astCandidates = useGrid ? this.grid[cellIndex(px, py)] : this.asteroids;
        for (let i = 0, n = astCandidates.length; i < n; i++) {
            const ast = astCandidates[i];
            if (ast.dead) continue;
            this.lastPairChecks++;
            if (intersectsWrapped(px, py, pr, ast.getCenterX(), ast.getCenterY(), ast.getCollisionRadius())) {
                if (this.handlePlayerHazardCollision(player, ast, gameState)) return;
            }
        }

        for (let i = 0, n = this.ufos.length; i < n; i++) {
            const ufo = this.ufos[i];
            if (ufo.dead) continue;
            this.lastPairChecks++;
            if (intersectsDirect(px, py, pr, ufo.getCenterX(), ufo.getCenterY(), ufo.getCollisionRadius())) {
                if (this.handlePlayerHazardCollision(player, ufo, gameState)) return;
            }
        }

        for (let i = 0, n = this.enemyLasers.length; i < n; i++) {
            const bolt = this.enemyLasers[i];
            if (bolt.dead) continue;
            this.lastPairChecks++;
            if (intersectsWrapped(px, py, pr, bolt.getCenterX(), bolt.getCenterY(), bolt.getCollisionRadius())) {
                if (this.handlePlayerHazardCollision(player, bolt, gameState)) return;
            }
        }
    }

    handlePlayerHazardCollision(player, hazard, gameState) {
        if (player.hasShield()) {
            gameState.onShieldAbsorb(hazard.getCenter());
            hazard.destroy();
            return false;
        }
        gameState.playExplosion(player.getCenter());
        hazard.destroy();
        player.destroy();
        return true;
    }

    buildAsteroidGrid() {
        for (let i = 0; i < CELL_COUNT; i++) {
            this.grid[i].length = 0;
        }
        for (let i = 0, n = this.asteroids.length; i < n; i++) {
            const ast = this.asteroids[i];
            const cx = ast.getCenterX();
            const cy = ast.getCenterY();
            const pad = ast.getCollisionRadius() + MAX_QUERY_RADIUS;

            const minX = Math.floor((cx - pad) / CELL_SIZE);
            let maxX = Math.floor((cx + pad) / CELL_SIZE);
            const minY = Math.floor((cy - pad) / CELL_SIZE);
            let maxY = Math.floor((cy + pad) / CELL_SIZE);

            if (maxX - minX >= GRID_COLS) maxX = minX + GRID_COLS - 1;
            if (maxY - minY >= GRID_ROWS) maxY = minY + GRID_ROWS - 1;

            for (let gx = minX; gx <= maxX; gx++) {
                const wx = wrapCoord(gx, GRID_COLS);
                for (let gy = minY; gy <= maxY; gy++) {
                    const wy = wrapCoord(gy, GRID_ROWS);
                    this.grid[wy * GRID_COLS + wx].push(ast);
                }
            }
        }
    }
}
