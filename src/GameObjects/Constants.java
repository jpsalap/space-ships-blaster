package GameObjects;

public final class Constants {
    private Constants() {}

    // Viewport dimensions
    public static final int WIDTH = 1000;
    public static final int HEIGHT = 700;

    // Player defaults
    public static final int FIRE_COOLDOWN_MS = 100;
    public static final double TURN_STEP = 0.1;
    public static final double ACCELERATION = 0.2;
    public static final double PLAYER_MAX_SPEED = 7.0;
    public static final long BLINK_MS = 200;
    public static final long SPAWN_INVULN_MS = 3000;

    // Projectile & asteroid tuning
    public static final double LASER_SPEED = 15.0;
    public static final double ASTEROID_BASE_SPEED = 2.0;
    public static final int ASTEROID_BASE_SCORE = 10;
}
