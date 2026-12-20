package states;

import GameObjects.Asteroid;
import GameObjects.Constants;
import GameObjects.Laser;
import GameObjects.MovingObject;
import GameObjects.Player;
import GameObjects.Ufo;
import java.util.ArrayList;
import java.util.List;

/**
 * Partitioned, allocation-free collision processor using a 10x7 toroidal spatial grid
 * (100x100 px cells) for late-wave asteroid/laser scalability.
 */
public final class CollisionSystem {
    private static final int CELL_SIZE = 100;
    private static final int GRID_COLS = Constants.WIDTH / CELL_SIZE;   // 10
    private static final int GRID_ROWS = Constants.HEIGHT / CELL_SIZE;  // 7
    private static final int CELL_COUNT = GRID_COLS * GRID_ROWS;        // 70
    private static final int SPATIAL_GRID_THRESHOLD = 12;
    private static final double MAX_QUERY_RADIUS = 16.0; // covers player (~15.84) & player laser (~4.5)

    private final ArrayList<Asteroid> asteroids = new ArrayList<Asteroid>(64);
    private final ArrayList<Laser> playerLasers = new ArrayList<Laser>(24);
    private final ArrayList<Laser> enemyLasers = new ArrayList<Laser>(12);
    private final ArrayList<Ufo> ufos = new ArrayList<Ufo>(4);
    @SuppressWarnings("unchecked")
    private final ArrayList<Asteroid>[] grid = new ArrayList[CELL_COUNT];

    private long lastPairChecks = 0;

    public CollisionSystem() {
        for (int i = 0; i < CELL_COUNT; i++) {
            grid[i] = new ArrayList<Asteroid>(8);
        }
    }

    public long getLastPairChecks() {
        return lastPairChecks;
    }

    public void resolve(List<MovingObject> objects, Player player, GameState gameState) {
        asteroids.clear();
        playerLasers.clear();
        enemyLasers.clear();
        ufos.clear();
        lastPairChecks = 0;

        for (int i = 0, n = objects.size(); i < n; i++) {
            MovingObject obj = objects.get(i);
            if (obj.isDead()) {
                continue;
            }
            if (obj instanceof Asteroid) {
                asteroids.add((Asteroid) obj);
            } else if (obj instanceof Laser) {
                Laser laser = (Laser) obj;
                if (laser.isFromEnemy()) {
                    enemyLasers.add(laser);
                } else {
                    playerLasers.add(laser);
                }
            } else if (obj instanceof Ufo) {
                ufos.add((Ufo) obj);
            }
        }

        boolean useGrid = asteroids.size() >= SPATIAL_GRID_THRESHOLD
            && (!playerLasers.isEmpty() || (player != null && !player.isDead()));
        if (useGrid) {
            buildAsteroidGrid();
        }

        // 1. Player lasers vs asteroids & UFOs
        if (!gameState.isGameOver() && gameState.getLives() > 0) {
            for (int i = 0, n = playerLasers.size(); i < n; i++) {
                Laser laser = playerLasers.get(i);
                if (laser.isDead()) {
                    continue;
                }
                double lx = laser.getCenterX();
                double ly = laser.getCenterY();
                double lr = laser.getCollisionRadius();

                boolean hit = false;
                List<Asteroid> candidates = useGrid ? grid[cellIndex(lx, ly)] : asteroids;
                for (int j = 0, m = candidates.size(); j < m; j++) {
                    Asteroid ast = candidates.get(j);
                    if (ast.isDead()) {
                        continue;
                    }
                    lastPairChecks++;
                    if (intersectsWrapped(lx, ly, lr, ast.getCenterX(), ast.getCenterY(), ast.getCollisionRadius())) {
                        gameState.playExplosion(ast.getCenter());
                        laser.destroy();
                        ast.destroy();
                        hit = true;
                        break;
                    }
                }
                if (hit) {
                    continue;
                }
                for (int j = 0, m = ufos.size(); j < m; j++) {
                    Ufo ufo = ufos.get(j);
                    if (ufo.isDead()) {
                        continue;
                    }
                    lastPairChecks++;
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
        if (player == null || player.isDead() || player.isSpawning() || player.isDashing()) {
            return;
        }

        double px = player.getCenterX();
        double py = player.getCenterY();
        double pr = player.getCollisionRadius();

        List<Asteroid> astCandidates = useGrid ? grid[cellIndex(px, py)] : asteroids;
        for (int i = 0, n = astCandidates.size(); i < n; i++) {
            Asteroid ast = astCandidates.get(i);
            if (ast.isDead()) {
                continue;
            }
            lastPairChecks++;
            if (intersectsWrapped(px, py, pr, ast.getCenterX(), ast.getCenterY(), ast.getCollisionRadius())) {
                if (handlePlayerHazardCollision(player, ast, gameState)) {
                    return;
                }
            }
        }

        for (int i = 0, n = ufos.size(); i < n; i++) {
            Ufo ufo = ufos.get(i);
            if (ufo.isDead()) {
                continue;
            }
            lastPairChecks++;
            if (intersectsDirect(px, py, pr, ufo.getCenterX(), ufo.getCenterY(), ufo.getCollisionRadius())) {
                if (handlePlayerHazardCollision(player, ufo, gameState)) {
                    return;
                }
            }
        }

        for (int i = 0, n = enemyLasers.size(); i < n; i++) {
            Laser bolt = enemyLasers.get(i);
            if (bolt.isDead()) {
                continue;
            }
            lastPairChecks++;
            if (intersectsWrapped(px, py, pr, bolt.getCenterX(), bolt.getCenterY(), bolt.getCollisionRadius())) {
                if (handlePlayerHazardCollision(player, bolt, gameState)) {
                    return;
                }
            }
        }
    }

    /**
     * Returns true if the player took damage (now spawning or dead) and should stop taking hits this frame.
     */
    private boolean handlePlayerHazardCollision(Player player, MovingObject hazard, GameState gameState) {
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

    private void buildAsteroidGrid() {
        for (int i = 0; i < CELL_COUNT; i++) {
            grid[i].clear();
        }
        for (int i = 0, n = asteroids.size(); i < n; i++) {
            Asteroid ast = asteroids.get(i);
            double cx = ast.getCenterX();
            double cy = ast.getCenterY();
            double pad = ast.getCollisionRadius() + MAX_QUERY_RADIUS;

            int minX = (int) Math.floor((cx - pad) / CELL_SIZE);
            int maxX = (int) Math.floor((cx + pad) / CELL_SIZE);
            int minY = (int) Math.floor((cy - pad) / CELL_SIZE);
            int maxY = (int) Math.floor((cy + pad) / CELL_SIZE);

            if (maxX - minX >= GRID_COLS) {
                maxX = minX + GRID_COLS - 1;
            }
            if (maxY - minY >= GRID_ROWS) {
                maxY = minY + GRID_ROWS - 1;
            }

            for (int gx = minX; gx <= maxX; gx++) {
                int wx = wrapCoord(gx, GRID_COLS);
                for (int gy = minY; gy <= maxY; gy++) {
                    int wy = wrapCoord(gy, GRID_ROWS);
                    grid[wy * GRID_COLS + wx].add(ast);
                }
            }
        }
    }

    private static int cellIndex(double x, double y) {
        int gx = wrapCoord((int) Math.floor(x / CELL_SIZE), GRID_COLS);
        int gy = wrapCoord((int) Math.floor(y / CELL_SIZE), GRID_ROWS);
        return gy * GRID_COLS + gx;
    }

    private static int wrapCoord(int value, int size) {
        int m = value % size;
        return m < 0 ? m + size : m;
    }

    private static boolean intersectsWrapped(double x1, double y1, double r1, double x2, double y2, double r2) {
        double dx = Math.abs(x1 - x2);
        if (dx >= Constants.WIDTH) {
            dx %= Constants.WIDTH;
        }
        if (dx > Constants.WIDTH * 0.5) {
            dx = Constants.WIDTH - dx;
        }
        double sumR = r1 + r2;
        if (dx >= sumR) {
            return false;
        }
        double dy = Math.abs(y1 - y2);
        if (dy >= Constants.HEIGHT) {
            dy %= Constants.HEIGHT;
        }
        if (dy > Constants.HEIGHT * 0.5) {
            dy = Constants.HEIGHT - dy;
        }
        return dy < sumR && (dx * dx + dy * dy) < (sumR * sumR);
    }

    private static boolean intersectsDirect(double x1, double y1, double r1, double x2, double y2, double r2) {
        double dx = Math.abs(x1 - x2);
        double sumR = r1 + r2;
        if (dx >= sumR) {
            return false;
        }
        double dy = Math.abs(y1 - y2);
        return dy < sumR && (dx * dx + dy * dy) < (sumR * sumR);
    }
}
