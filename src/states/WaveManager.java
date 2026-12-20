package states;

import GameObjects.Constants;
import math.Vector2D;

public final class WaveManager {
    public static final int INITIAL_ASTEROIDS = 2;
    public static final int WAVE_BANNER_DURATION = 110;
    public static final double SPEED_INCREMENT_PER_WAVE = 0.18;
    public static final double MAX_SPEED_BONUS = 1.8;
    public static final double SAFE_SPAWN_MIN_DISTANCE = 240.0;
    public static final int UFO_START_WAVE = 3;

    private int wave = 0;
    private int nextAsteroidCount = INITIAL_ASTEROIDS;
    private int waveBannerTimer = 0;
    private int ufoSpawnCooldown = 0;

    public int startNextWave() {
        wave++;
        waveBannerTimer = WAVE_BANNER_DURATION;
        if (wave >= UFO_START_WAVE) {
            ufoSpawnCooldown = 260 + (int) (Math.random() * 180);
        }
        int count = nextAsteroidCount;
        nextAsteroidCount++;
        return count;
    }

    public void tickBanner() {
        if (waveBannerTimer > 0) {
            waveBannerTimer--;
        }
    }

    public boolean shouldSpawnUfo(boolean gameOver, boolean hasActiveUfo) {
        if (gameOver || wave < UFO_START_WAVE || hasActiveUfo) {
            return false;
        }
        ufoSpawnCooldown--;
        if (ufoSpawnCooldown <= 0) {
            ufoSpawnCooldown = Math.max(400, 780 - (wave - UFO_START_WAVE) * 75);
            return true;
        }
        return false;
    }

    public double getWaveSpeedMultiplier() {
        return 1.0 + Math.min(MAX_SPEED_BONUS, (wave - 1) * SPEED_INCREMENT_PER_WAVE);
    }

    public static double wrappedDistance(double x1, double y1, double x2, double y2) {
        double dx = Math.abs(x1 - x2) % Constants.WIDTH;
        if (dx > Constants.WIDTH * 0.5) {
            dx = Constants.WIDTH - dx;
        }
        double dy = Math.abs(y1 - y2) % Constants.HEIGHT;
        if (dy > Constants.HEIGHT * 0.5) {
            dy = Constants.HEIGHT - dy;
        }
        return Math.hypot(dx, dy);
    }

    public Vector2D findSafeEdgeSpawn(int spriteW, int spriteH, Vector2D playerCenter) {
        Vector2D center = (playerCenter != null)
            ? playerCenter
            : new Vector2D(Constants.WIDTH / 2.0, Constants.HEIGHT / 2.0);
        Vector2D best = new Vector2D(0, 0);
        double bestDist = -1;

        for (int attempt = 0; attempt < 20; attempt++) {
            int edge = (int) (Math.random() * 4);
            double x, y;
            if (edge == 0) {
                x = Math.random() * Constants.WIDTH;
                y = -spriteH * 0.5;
            } else if (edge == 1) {
                x = Math.random() * Constants.WIDTH;
                y = Constants.HEIGHT - spriteH * 0.5;
            } else if (edge == 2) {
                x = -spriteW * 0.5;
                y = Math.random() * Constants.HEIGHT;
            } else {
                x = Constants.WIDTH - spriteW * 0.5;
                y = Math.random() * Constants.HEIGHT;
            }
            double d = wrappedDistance(x + spriteW / 2.0, y + spriteH / 2.0, center.getX(), center.getY());
            if (d >= SAFE_SPAWN_MIN_DISTANCE) {
                return new Vector2D(x, y);
            }
            if (d > bestDist) {
                bestDist = d;
                best = new Vector2D(x, y);
            }
        }
        return best;
    }

    public int getWave() { return wave; }
    public int getWaveBannerTimer() { return waveBannerTimer; }
    public boolean isBannerActive() { return waveBannerTimer > 0; }
}
