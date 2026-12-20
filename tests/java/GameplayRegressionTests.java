import GameObjects.Asteroid;
import GameObjects.Constants;
import GameObjects.Laser;
import GameObjects.MovingObject;
import GameObjects.Player;
import GameObjects.ShipStyle;
import GameObjects.Size;
import GameObjects.Ufo;
import graphics.Assets;
import input.ControlScheme;
import input.Keyboard;
import input.MouseInput;
import java.awt.Graphics2D;
import java.awt.event.KeyEvent;
import java.awt.event.MouseEvent;
import java.awt.image.BufferedImage;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import javax.swing.JPanel;
import main.HighScoreStore;
import math.Vector2D;
import states.GameState;
import states.ScoreManager;
import states.WaveManager;

public final class GameplayRegressionTests {
    private static int passed = 0;
    private static int failed = 0;

    private interface TestBody {
        void run() throws Exception;
    }

    public static void main(String[] args) {
        System.setProperty("java.awt.headless", "true");
        Assets.init();

        runTest("wrappedDistance accounts for screen wrapping", new TestBody() {
            @Override
            public void run() {
                testWrappedDistanceMath();
            }
        });
        runTest("safe asteroid spawn respects wrapped distance near edges", new TestBody() {
            @Override
            public void run() {
                testSafeAsteroidSpawnNearEdges();
            }
        });
        runTest("no points awarded after Game Over when score is zero", new TestBody() {
            @Override
            public void run() throws Exception {
                testNoPointsAfterGameOverZeroScore();
            }
        });
        runTest("score does not drift after Game Over during name entry", new TestBody() {
            @Override
            public void run() throws Exception {
                testNoScoreDriftDuringGameOverNameEntry();
            }
        });
        runTest("quick Space press-and-release fires a shot", new TestBody() {
            @Override
            public void run() {
                testQuickSpaceTapFiresShot();
            }
        });
        runTest("quick left mouse click fires a shot in Mouse Aim mode", new TestBody() {
            @Override
            public void run() {
                testQuickLeftClickFiresShotInMouseAim();
            }
        });
        runTest("leaderboard qualification matches ranking tie-breaker", new TestBody() {
            @Override
            public void run() throws Exception {
                testLeaderboardTieQualification();
            }
        });
        runTest("Game Over prompts name entry on wave tie-breaker win", new TestBody() {
            @Override
            public void run() throws Exception {
                testGameOverLeaderboardTiePromptsNameEntry();
            }
        });
        runTest("creating a second game session does not reset first session lives", new TestBody() {
            @Override
            public void run() {
                testIndependentSessionLives();
            }
        });
        runTest("ScoreManager handles combo multipliers and extra-life milestones", new TestBody() {
            @Override
            public void run() {
                testScoreManagerCombosAndExtraLives();
            }
        });
        runTest("WaveManager handles wave progression, speed cap, and UFO gating", new TestBody() {
            @Override
            public void run() {
                testWaveManagerProgressionAndSpeedCap();
            }
        });
        runTest("CollisionSystem handles wrapped hits, shields, and late-wave spatial grid pruning", new TestBody() {
            @Override
            public void run() {
                testCollisionSystemWrappedAndSpatialGrid();
            }
        });
        runTest("Java gameplay constants match shared config/gameplay.json", new TestBody() {
            @Override
            public void run() throws Exception {
                testSharedGameplayConfigParity();
            }
        });
        runTest("headless simulation and rendering smoke test", new TestBody() {
            @Override
            public void run() {
                testHeadlessSimulationAndRenderSmoke();
            }
        });

        System.out.println();
        System.out.println("Java tests completed: " + passed + " passed, " + failed + " failed.");
        if (failed > 0) {
            System.exit(1);
        }
    }

    private static void runTest(String name, TestBody body) {
        Keyboard kb = new Keyboard();
        MouseInput mouse = new MouseInput();
        kb.clearAllKeys();
        mouse.clearButtons();
        try {
            body.run();
            passed++;
            System.out.println("PASS: " + name);
        } catch (Throwable t) {
            failed++;
            System.err.println("FAIL: " + name + " -> " + t.getMessage());
            t.printStackTrace(System.err);
        }
    }

    private static void assertTrue(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }

    private static void assertEquals(int expected, int actual, String message) {
        if (expected != actual) {
            throw new AssertionError(message + " (expected " + expected + ", got " + actual + ")");
        }
    }

    private static void assertEquals(String expected, String actual, String message) {
        if (expected == null ? actual != null : !expected.equals(actual)) {
            throw new AssertionError(message + " (expected " + expected + ", got " + actual + ")");
        }
    }

    private static void assertNear(double expected, double actual, double eps, String message) {
        if (Math.abs(expected - actual) > eps) {
            throw new AssertionError(message + " (expected " + expected + ", got " + actual + ")");
        }
    }

    private static File newTempScoreFile() throws Exception {
        File f = File.createTempFile("ssb_scores_", ".txt");
        f.deleteOnExit();
        if (f.exists()) {
            f.delete();
        }
        return f;
    }

    private static int countPlayerLasers(GameState state) {
        int count = 0;
        for (MovingObject obj : state.getMovingObjects()) {
            if (obj instanceof Laser && !((Laser) obj).isFromEnemy()) {
                count++;
            }
        }
        return count;
    }

    private static void testWrappedDistanceMath() {
        assertNear(5.0, GameState.wrappedDistance(500, 5, 500, Constants.HEIGHT), 1e-6,
            "Vertical wrap distance across top/bottom edges");
        assertNear(10.0, GameState.wrappedDistance(5, 350, Constants.WIDTH - 5, 350), 1e-6,
            "Horizontal wrap distance across left/right edges");
        assertNear(10.0, GameState.wrappedDistance(3, 4, Constants.WIDTH - 3, Constants.HEIGHT - 4), 1e-6,
            "Corner wrap distance");
        assertNear(39.0, GameState.wrappedDistance(Constants.WIDTH + 49, 100, 10, 100), 1e-6,
            "Wrapped distance normalizes coordinates past screen bounds");
    }

    private static void testSafeAsteroidSpawnNearEdges() {
        GameState state = new GameState(ShipStyle.BLUE, 0, null, ControlScheme.CLASSIC);
        Player player = state.getPlayer();
        int spriteW = Assets.met_g[0].getWidth();
        int spriteH = Assets.met_g[0].getHeight();

        double[][] edgeCenters = {
            { 500.0, 5.0 },
            { 500.0, Constants.HEIGHT - 5.0 },
            { 5.0, 350.0 },
            { 5.0, 5.0 }
        };

        for (double[] c : edgeCenters) {
            player.setPosition(new Vector2D(c[0] - Player.SHIP_SIZE / 2.0, c[1] - Player.SHIP_SIZE / 2.0));
            Vector2D pc = player.getCenter();
            for (int i = 0; i < 200; i++) {
                Vector2D spawn = state.findSafeEdgeSpawn(spriteW, spriteH);
                double dist = GameState.wrappedDistance(
                    spawn.getX() + spriteW / 2.0,
                    spawn.getY() + spriteH / 2.0,
                    pc.getX(),
                    pc.getY()
                );
                assertTrue(
                    dist >= WaveManager.SAFE_SPAWN_MIN_DISTANCE,
                    "Spawn at (" + spawn.getX() + ", " + spawn.getY() + ") too close to player at ("
                        + pc.getX() + ", " + pc.getY() + "): wrapped dist=" + dist
                );
            }
        }
    }

    private static void testNoPointsAfterGameOverZeroScore() throws Exception {
        HighScoreStore store = new HighScoreStore(newTempScoreFile());
        GameState state = new GameState(ShipStyle.BLUE, 0, store, ControlScheme.CLASSIC);
        ArrayList<MovingObject> objs = state.getMovingObjects();
        objs.clear();
        Player player = state.getPlayer();
        objs.add(player);

        BufferedImage astTex = Assets.met_g[0];
        Asteroid target = new Asteroid(
            new Vector2D(700, 300),
            new Vector2D(0, 0),
            0.0,
            astTex,
            state,
            Size.BIG
        );
        objs.add(target);
        Laser inFlight = new Laser(
            new Vector2D(target.getCenterX() - 40, target.getCenterY()),
            new Vector2D(1, 0),
            Constants.LASER_SPEED,
            Math.PI / 2.0,
            ShipStyle.BLUE.getLaserTexture(),
            state,
            false
        );
        objs.add(inFlight);

        state.setLives(1);
        player.destroy();
        state.update();

        assertTrue(state.isGameOver(), "State should be in Game Over after losing final life");
        assertEquals(0, state.getScore(), "Score at death should be 0");
        assertTrue(!state.isEnteringName(), "0-point run should not prompt for leaderboard name");

        for (int i = 0; i < 10; i++) {
            state.update();
        }
        assertEquals(0, state.getScore(), "Score must remain 0 after Game Over updates");
        assertEquals(0, countPlayerLasers(state), "Active lasers should be cleared on Game Over");
        assertTrue(!state.isEnteringName(), "Name entry must remain false when score is 0");
        assertTrue(store.qualifies(state.getScore(), state.getWave()) == state.isEnteringName(),
            "Leaderboard qualification must match name-entry prompt");

        state.addScore(40);
        assertEquals(0, state.getScore(), "addScore after Game Over must not mutate score");
    }

    private static void testNoScoreDriftDuringGameOverNameEntry() throws Exception {
        HighScoreStore store = new HighScoreStore(newTempScoreFile());
        GameState state = new GameState(ShipStyle.BLUE, 0, store, ControlScheme.CLASSIC);
        ArrayList<MovingObject> objs = state.getMovingObjects();
        objs.clear();
        Player player = state.getPlayer();
        objs.add(player);

        state.addScore(100);
        BufferedImage astTex = Assets.met_g[0];
        Asteroid target = new Asteroid(
            new Vector2D(700, 300),
            new Vector2D(0, 0),
            0.0,
            astTex,
            state,
            Size.BIG
        );
        objs.add(target);
        objs.add(new Laser(
            new Vector2D(target.getCenterX() - 35, target.getCenterY()),
            new Vector2D(1, 0),
            Constants.LASER_SPEED,
            Math.PI / 2.0,
            ShipStyle.BLUE.getLaserTexture(),
            state,
            false
        ));

        state.setLives(1);
        player.destroy();
        state.update();

        assertTrue(state.isGameOver(), "State should be in Game Over");
        assertTrue(state.isEnteringName(), "Qualifying run should prompt for pilot name");
        assertEquals(100, state.getScore(), "Score should be 100 at death");

        for (int i = 0; i < 10; i++) {
            state.update();
        }
        assertEquals(100, state.getScore(), "Score must not drift during Game Over name entry");
    }

    private static void testQuickSpaceTapFiresShot() {
        GameState state = new GameState(ShipStyle.BLUE, 0, null, ControlScheme.CLASSIC);
        state.getMovingObjects().clear();
        Player player = state.getPlayer();
        state.getMovingObjects().add(player);

        Keyboard kb = new Keyboard();
        kb.clearAllKeys();
        JPanel dummy = new JPanel();

        kb.keyPressed(new KeyEvent(dummy, KeyEvent.KEY_PRESSED, System.currentTimeMillis(), 0, KeyEvent.VK_SPACE, ' '));
        kb.keyReleased(new KeyEvent(dummy, KeyEvent.KEY_RELEASED, System.currentTimeMillis(), 0, KeyEvent.VK_SPACE, ' '));
        kb.update();

        assertTrue(!Keyboard.shoot, "Space held flag should be false after release");
        assertTrue(Keyboard.shootPressed, "Space just-pressed flag should capture quick tap");

        player.update();
        assertEquals(1, countPlayerLasers(state), "Quick Space tap should fire 1 laser");

        kb.update();
        assertTrue(!Keyboard.shootPressed, "shootPressed must reset on next frame");
        player.update();
        assertEquals(1, countPlayerLasers(state), "No second shot should fire without new input");
    }

    private static void testQuickLeftClickFiresShotInMouseAim() {
        GameState state = new GameState(ShipStyle.BLUE, 0, null, ControlScheme.MOUSE_AIM);
        state.getMovingObjects().clear();
        Player player = state.getPlayer();
        state.getMovingObjects().add(player);

        Keyboard kb = new Keyboard();
        kb.clearAllKeys();
        MouseInput mouse = new MouseInput();
        mouse.clearButtons();
        JPanel dummy = new JPanel();

        mouse.mousePressed(new MouseEvent(dummy, MouseEvent.MOUSE_PRESSED, System.currentTimeMillis(), 0, 600, 350, 1, false, MouseEvent.BUTTON1));
        mouse.mouseReleased(new MouseEvent(dummy, MouseEvent.MOUSE_RELEASED, System.currentTimeMillis(), 0, 600, 350, 1, false, MouseEvent.BUTTON1));
        mouse.update();

        assertTrue(!MouseInput.leftDown, "leftDown should be false after quick release");
        assertTrue(MouseInput.leftPressed, "leftPressed should be true for queued quick click");

        player.update();
        assertEquals(1, countPlayerLasers(state), "Quick left mouse click should fire 1 laser");

        mouse.update();
        assertTrue(!MouseInput.leftPressed, "leftPressed must reset after being consumed");

        for (int i = 0; i < 20; i++) {
            player.update();
        }
        int beforeHold = countPlayerLasers(state);
        mouse.mousePressed(new MouseEvent(dummy, MouseEvent.MOUSE_PRESSED, System.currentTimeMillis(), 0, 600, 350, 1, false, MouseEvent.BUTTON1));
        mouse.update();
        assertTrue(MouseInput.leftDown, "leftDown should be true while held");
        player.update();
        assertEquals(beforeHold + 1, countPlayerLasers(state), "Held left mouse button should fire");
        mouse.clearButtons();
    }

    private static void testLeaderboardTieQualification() throws Exception {
        HighScoreStore store = new HighScoreStore(newTempScoreFile());
        assertTrue(!store.qualifies(0, 1), "Score 0 should never qualify");
        assertTrue(!store.qualifies(-10, 5), "Negative score should never qualify");
        assertTrue(store.qualifies(20, 1), "Positive score should qualify on non-full board");

        store.record("P1", 500, 5, ShipStyle.BLUE);
        store.record("P2", 400, 4, ShipStyle.BLUE);
        store.record("P3", 300, 3, ShipStyle.BLUE);
        store.record("P4", 200, 2, ShipStyle.BLUE);
        store.record("P5", 100, 1, ShipStyle.BLUE);

        assertTrue(store.qualifies(100, 2), "Score 100 on wave 2 should beat 5th place (100, wave 1)");
        assertEquals(5, store.record("ACE", 100, 2, ShipStyle.RED), "record() should place (100, wave 2) at rank 5");

        assertTrue(!store.qualifies(100, 2), "Exact tie (100, wave 2) should not displace existing 5th place");
        assertEquals(0, store.record("TIE", 100, 2, ShipStyle.GREEN), "record() should return 0 on exact 5th-place tie");

        assertTrue(!store.qualifies(100, 1), "Lower wave tie (100, wave 1) should not qualify");
        assertEquals(0, store.record("LOW", 100, 1, ShipStyle.BLUE), "record() should return 0 on lower wave tie");

        assertTrue(store.qualifies(101, 1), "Score 101 on wave 1 should beat (100, wave 2)");
        assertEquals(5, store.record("HI", 101, 1, ShipStyle.BLUE), "record() should place (101, wave 1) at rank 5");
    }

    private static void testGameOverLeaderboardTiePromptsNameEntry() throws Exception {
        HighScoreStore store = new HighScoreStore(newTempScoreFile());
        store.record("P1", 500, 5, ShipStyle.BLUE);
        store.record("P2", 400, 4, ShipStyle.BLUE);
        store.record("P3", 300, 3, ShipStyle.BLUE);
        store.record("P4", 200, 2, ShipStyle.BLUE);
        store.record("P5", 100, 1, ShipStyle.BLUE);

        GameState state = new GameState(ShipStyle.BLUE, 0, store, ControlScheme.CLASSIC);
        ArrayList<MovingObject> objs = state.getMovingObjects();
        objs.clear();
        Player player = state.getPlayer();
        objs.add(player);
        state.update();
        assertEquals(2, state.getWave(), "Clearing wave 1 asteroids should advance to wave 2");

        objs.clear();
        objs.add(player);
        state.addScore(100);
        state.setLives(1);
        player.destroy();
        state.update();

        assertTrue(state.isGameOver(), "State should be in Game Over");
        assertTrue(state.isEnteringName(), "100 pts on wave 2 must trigger name entry against (100, wave 1) 5th place");
    }

    private static void testIndependentSessionLives() {
        GameState sessionA = new GameState(ShipStyle.BLUE, 0, null, ControlScheme.CLASSIC);
        sessionA.setLives(1);
        assertEquals(1, sessionA.getLives(), "Session A lives should be 1");

        GameState sessionB = new GameState(ShipStyle.RED, 0, null, ControlScheme.DIRECT);
        assertEquals(GameState.STARTING_LIVES, sessionB.getLives(), "Session B should start with default lives");
        assertEquals(1, sessionA.getLives(), "Creating Session B must not reset Session A lives");

        sessionB.loseLife();
        assertEquals(GameState.STARTING_LIVES - 1, sessionB.getLives(), "Session B should lose 1 life");
        assertEquals(1, sessionA.getLives(), "Session A lives must remain isolated from Session B");
    }

    private static void testScoreManagerCombosAndExtraLives() {
        ScoreManager sm = new ScoreManager(100);
        for (int k = 1; k <= 3; k++) {
            ScoreManager.KillAward a = sm.registerKill(10, true);
            assertEquals(1, a.multiplier, "Kills 1..3 should be x1");
        }
        ScoreManager.KillAward fourth = sm.registerKill(10, true);
        assertEquals(2, fourth.multiplier, "4th kill should reach x2");
        assertEquals(20, fourth.points, "4th kill should award 20 pts");

        for (int k = 5; k <= 8; k++) {
            sm.registerKill(10, true);
        }
        assertEquals(3, sm.getComboMultiplier(), "8 kills should reach x3");

        for (int k = 9; k <= 14; k++) {
            sm.registerKill(10, true);
        }
        assertEquals(4, sm.getComboMultiplier(), "14 kills should reach x4");

        for (int t = 0; t < ScoreManager.COMBO_WINDOW; t++) {
            sm.tick();
        }
        assertEquals(1, sm.getComboMultiplier(), "Expired combo timer should reset multiplier");

        ScoreManager livesSm = new ScoreManager(0);
        assertEquals(0, livesSm.addScore(4999, true), "Below 5000 earns 0 extra lives");
        assertEquals(1, livesSm.addScore(1, true), "Reaching 5000 earns 1st extra life");
        assertEquals(0, livesSm.addScore(7499, true), "12499 earns no 2nd extra life yet");
        assertEquals(1, livesSm.addScore(1, true), "Reaching 12500 earns 2nd extra life");
        assertEquals(1, livesSm.addScore(10000, true), "Reaching 22500 earns 3rd extra life");
    }

    private static void testWaveManagerProgressionAndSpeedCap() {
        WaveManager wm = new WaveManager();
        assertEquals(2, wm.startNextWave(), "Wave 1 spawns 2 big asteroids");
        assertEquals(1, wm.getWave(), "Wave number should be 1");
        assertNear(1.0, wm.getWaveSpeedMultiplier(), 1e-6, "Wave 1 speed multiplier is 1.0");
        assertTrue(!wm.shouldSpawnUfo(false, false), "UFO must not spawn on Wave 1");

        assertEquals(3, wm.startNextWave(), "Wave 2 spawns 3 big asteroids");
        assertNear(1.18, wm.getWaveSpeedMultiplier(), 1e-6, "Wave 2 speed multiplier is 1.18");
        assertTrue(!wm.shouldSpawnUfo(false, false), "UFO must not spawn on Wave 2");

        assertEquals(4, wm.startNextWave(), "Wave 3 spawns 4 big asteroids");
        for (int i = 0; i < 20; i++) {
            wm.startNextWave();
        }
        assertNear(2.8, wm.getWaveSpeedMultiplier(), 1e-6, "Wave speed multiplier caps at 2.8");
    }

    private static void testCollisionSystemWrappedAndSpatialGrid() {
        GameState state = new GameState(ShipStyle.BLUE, 0, null, ControlScheme.CLASSIC);
        ArrayList<MovingObject> objs = state.getMovingObjects();
        objs.clear();
        Player player = state.getPlayer();
        player.setPosition(new Vector2D(500, 350));
        objs.add(player);

        // Populate 120 non-overlapping small asteroids across the playfield to activate the spatial grid
        BufferedImage tinyTex = Assets.met_t[0];
        for (int i = 0; i < 120; i++) {
            double ax = (i % 15) * 62.0 + 30.0;
            double ay = (i / 15) * 80.0 + 30.0;
            if (Math.abs(ax - 522) < 60 && Math.abs(ay - 372) < 60) {
                ay = 650.0;
            }
            objs.add(new Asteroid(new Vector2D(ax, ay), new Vector2D(0, 0), 0.0, tinyTex, state, Size.TINY));
        }

        // Place one target asteroid right on the left edge (center x=2, y=10) and a player laser on the right edge (x=998, y=10)
        Asteroid wrappedTarget = new Asteroid(
            new Vector2D(2 - tinyTex.getWidth() / 2.0, 10 - tinyTex.getHeight() / 2.0),
            new Vector2D(0, 0),
            0.0,
            tinyTex,
            state,
            Size.TINY
        );
        objs.add(wrappedTarget);
        Laser wrappedLaser = new Laser(
            new Vector2D(998, 10),
            new Vector2D(0, 0),
            0.0,
            0.0,
            ShipStyle.BLUE.getLaserTexture(),
            state,
            false
        );
        objs.add(wrappedLaser);

        // Add 23 more player lasers in empty regions to verify grid pruning drastically cuts pair checks
        for (int i = 0; i < 23; i++) {
            objs.add(new Laser(
                new Vector2D(50 + i * 35, 680),
                new Vector2D(0, 0),
                0.0,
                0.0,
                ShipStyle.BLUE.getLaserTexture(),
                state,
                false
            ));
        }

        // Add an enemy laser overlapping an asteroid: enemy laser must NOT destroy asteroids
        Asteroid enemySafeAst = (Asteroid) objs.get(1);
        Laser enemyBolt = new Laser(
            new Vector2D(enemySafeAst.getCenterX(), enemySafeAst.getCenterY()),
            new Vector2D(0, 0),
            0.0,
            0.0,
            Assets.redLaser,
            state,
            true
        );
        objs.add(enemyBolt);

        // Add a UFO on opposite side of screen from player (non-wrapped!)
        Ufo ufo = new Ufo(true, 350, 3, state);
        objs.add(ufo);

        state.getCollisionSystem().resolve(objs, player, state);
        long checks = state.getCollisionSystem().getLastPairChecks();

        assertTrue(wrappedTarget.isDead() && wrappedLaser.isDead(), "Spatial grid must detect wrapped-edge laser hit");
        assertTrue(!enemySafeAst.isDead(), "Enemy laser must never destroy asteroids");
        assertTrue(state.getScore() > 0, "Wrapped laser hit should award asteroid points");
        assertTrue(checks < 600, "Spatial grid should prune late-wave pair checks well below O(N^2) (24*121=2904), got " + checks);

        // Verify shield absorbs asteroid impact without costing a life
        int livesBefore = state.getLives();
        player.activateShield();
        Asteroid shieldAst = new Asteroid(
            new Vector2D(player.getCenterX() - tinyTex.getWidth() / 2.0, player.getCenterY() - tinyTex.getHeight() / 2.0),
            new Vector2D(0, 0),
            0.0,
            tinyTex,
            state,
            Size.TINY
        );
        objs.add(shieldAst);
        state.getCollisionSystem().resolve(objs, player, state);
        assertTrue(shieldAst.isDead(), "Shield should destroy colliding asteroid");
        assertEquals(livesBefore, state.getLives(), "Shield absorb must not reduce player lives");
    }

    @SuppressWarnings("unchecked")
    private static void testSharedGameplayConfigParity() throws Exception {
        File cfgFile = new File("config/gameplay.json");
        assertTrue(cfgFile.isFile(), "config/gameplay.json must exist at repository root");
        String json = new String(Files.readAllBytes(cfgFile.toPath()), StandardCharsets.UTF_8);
        Map<String, Object> root = (Map<String, Object>) new MiniJsonParser(json).parseValue();

        Map<String, Object> viewport = (Map<String, Object>) root.get("viewport");
        assertEquals(asInt(viewport.get("width")), Constants.WIDTH, "viewport.width mismatch");
        assertEquals(asInt(viewport.get("height")), Constants.HEIGHT, "viewport.height mismatch");

        Map<String, Object> player = (Map<String, Object>) root.get("player");
        assertEquals(asInt(player.get("startingLives")), GameState.STARTING_LIVES, "player.startingLives mismatch");
        assertEquals(asInt(player.get("maxLives")), GameState.MAX_LIVES, "player.maxLives mismatch");
        assertEquals(asInt(player.get("shipSize")), Player.SHIP_SIZE, "player.shipSize mismatch");
        assertNear(asDouble(player.get("laserSpeed")), Constants.LASER_SPEED, 1e-6, "player.laserSpeed mismatch");
        assertEquals(asInt(player.get("spawnInvulnMs")), (int) Constants.SPAWN_INVULN_MS, "player.spawnInvulnMs mismatch");
        assertEquals(asInt(player.get("blinkMs")), (int) Constants.BLINK_MS, "player.blinkMs mismatch");
        assertEquals(asInt(player.get("powerupDurationFrames")), Player.POWERUP_DURATION, "player.powerupDurationFrames mismatch");
        assertEquals(asInt(player.get("dashDurationFrames")), Player.DASH_DURATION, "player.dashDurationFrames mismatch");
        assertEquals(asInt(player.get("dashCooldownFrames")), Player.DASH_COOLDOWN, "player.dashCooldownFrames mismatch");

        Map<String, Object> scoring = (Map<String, Object>) root.get("scoring");
        assertEquals(asInt(scoring.get("asteroidBaseScore")), Constants.ASTEROID_BASE_SCORE, "scoring.asteroidBaseScore mismatch");
        assertEquals(asInt(scoring.get("ufoBaseScore")), ScoreManager.UFO_BASE_SCORE, "scoring.ufoBaseScore mismatch");
        assertEquals(asInt(scoring.get("comboWindowFrames")), ScoreManager.COMBO_WINDOW, "scoring.comboWindowFrames mismatch");
        assertEquals(asInt(scoring.get("comboTier2Kills")), ScoreManager.COMBO_TIER_2_KILLS, "scoring.comboTier2Kills mismatch");
        assertEquals(asInt(scoring.get("comboTier3Kills")), ScoreManager.COMBO_TIER_3_KILLS, "scoring.comboTier3Kills mismatch");
        assertEquals(asInt(scoring.get("comboTier4Kills")), ScoreManager.COMBO_TIER_4_KILLS, "scoring.comboTier4Kills mismatch");
        assertEquals(asInt(scoring.get("initialExtraLifeScore")), ScoreManager.INITIAL_EXTRA_LIFE_SCORE, "scoring.initialExtraLifeScore mismatch");
        assertEquals(asInt(scoring.get("initialExtraLifeStep")), ScoreManager.INITIAL_EXTRA_LIFE_STEP, "scoring.initialExtraLifeStep mismatch");
        assertEquals(asInt(scoring.get("extraLifeStepIncrement")), ScoreManager.EXTRA_LIFE_STEP_INCREMENT, "scoring.extraLifeStepIncrement mismatch");

        Map<String, Object> waves = (Map<String, Object>) root.get("waves");
        assertEquals(asInt(waves.get("initialAsteroids")), WaveManager.INITIAL_ASTEROIDS, "waves.initialAsteroids mismatch");
        assertNear(asDouble(waves.get("asteroidBaseSpeed")), Constants.ASTEROID_BASE_SPEED, 1e-6, "waves.asteroidBaseSpeed mismatch");
        assertEquals(asInt(waves.get("waveBannerDurationFrames")), WaveManager.WAVE_BANNER_DURATION, "waves.waveBannerDurationFrames mismatch");
        assertNear(asDouble(waves.get("speedIncrementPerWave")), WaveManager.SPEED_INCREMENT_PER_WAVE, 1e-6, "waves.speedIncrementPerWave mismatch");
        assertNear(asDouble(waves.get("maxSpeedBonus")), WaveManager.MAX_SPEED_BONUS, 1e-6, "waves.maxSpeedBonus mismatch");
        assertNear(asDouble(waves.get("safeSpawnMinDistance")), WaveManager.SAFE_SPAWN_MIN_DISTANCE, 1e-6, "waves.safeSpawnMinDistance mismatch");
        assertEquals(asInt(waves.get("ufoStartWave")), WaveManager.UFO_START_WAVE, "waves.ufoStartWave mismatch");

        List<Object> ships = (List<Object>) root.get("ships");
        assertEquals(ShipStyle.values().length, ships.size(), "ships count mismatch");
        for (Object item : ships) {
            Map<String, Object> s = (Map<String, Object>) item;
            String id = (String) s.get("id");
            ShipStyle style = ShipStyle.valueOf(id);
            assertEquals((String) s.get("displayName"), style.getDisplayName(), id + ".displayName mismatch");
            assertEquals((String) s.get("roleTag"), style.getRoleTag(), id + ".roleTag mismatch");
            assertNear(asDouble(s.get("maxSpeed")), style.getMaxSpeed(), 1e-6, id + ".maxSpeed mismatch");
            assertNear(asDouble(s.get("acceleration")), style.getAcceleration(), 1e-6, id + ".acceleration mismatch");
            assertNear(asDouble(s.get("turnSpeed")), style.getTurnSpeed(), 1e-6, id + ".turnSpeed mismatch");
            assertEquals(asInt(s.get("fireCooldownMs")), style.getFireCooldownMs(), id + ".fireCooldownMs mismatch");
            assertEquals(asInt(s.get("speedRating")), style.getSpeedRating(), id + ".speedRating mismatch");
            assertEquals(asInt(s.get("fireRating")), style.getFireRating(), id + ".fireRating mismatch");
            assertEquals(asInt(s.get("agilityRating")), style.getAgilityRating(), id + ".agilityRating mismatch");
            assertNear(asDouble(s.get("nozzleOffsetX")), style.getNozzleOffsetX(), 1e-6, id + ".nozzleOffsetX mismatch");
        }
    }

    private static int asInt(Object val) {
        return ((Number) val).intValue();
    }

    private static double asDouble(Object val) {
        return ((Number) val).doubleValue();
    }

    private static void testHeadlessSimulationAndRenderSmoke() {
        GameState state = new GameState(ShipStyle.GREEN, 0, null, ControlScheme.DIRECT);
        BufferedImage frame = new BufferedImage(Constants.WIDTH, Constants.HEIGHT, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g2d = frame.createGraphics();
        try {
            for (int i = 0; i < 120; i++) {
                state.update();
                state.draw(g2d);
            }
        } finally {
            g2d.dispose();
        }
        assertTrue(state.getWave() >= 1, "Wave should remain valid after 120 headless frames");
    }

    private static final class MiniJsonParser {
        private final String s;
        private int pos = 0;

        MiniJsonParser(String s) {
            this.s = s;
        }

        Object parseValue() {
            skipWs();
            char ch = s.charAt(pos);
            if (ch == '{') return parseObject();
            if (ch == '[') return parseArray();
            if (ch == '"') return parseString();
            if (ch == 't') { pos += 4; return Boolean.TRUE; }
            if (ch == 'f') { pos += 5; return Boolean.FALSE; }
            if (ch == 'n') { pos += 4; return null; }
            return parseNumber();
        }

        private Map<String, Object> parseObject() {
            Map<String, Object> map = new LinkedHashMap<String, Object>();
            pos++;
            skipWs();
            if (s.charAt(pos) == '}') {
                pos++;
                return map;
            }
            while (true) {
                skipWs();
                String key = parseString();
                skipWs();
                pos++;
                Object val = parseValue();
                map.put(key, val);
                skipWs();
                char c = s.charAt(pos++);
                if (c == '}') break;
            }
            return map;
        }

        private List<Object> parseArray() {
            List<Object> list = new ArrayList<Object>();
            pos++;
            skipWs();
            if (s.charAt(pos) == ']') {
                pos++;
                return list;
            }
            while (true) {
                list.add(parseValue());
                skipWs();
                char c = s.charAt(pos++);
                if (c == ']') break;
            }
            return list;
        }

        private String parseString() {
            pos++;
            StringBuilder sb = new StringBuilder();
            while (pos < s.length()) {
                char c = s.charAt(pos++);
                if (c == '"') break;
                if (c == '\\') {
                    char esc = s.charAt(pos++);
                    if (esc == 'n') sb.append('\n');
                    else if (esc == 't') sb.append('\t');
                    else sb.append(esc);
                } else {
                    sb.append(c);
                }
            }
            return sb.toString();
        }

        private Number parseNumber() {
            int start = pos;
            while (pos < s.length()) {
                char c = s.charAt(pos);
                if ((c >= '0' && c <= '9') || c == '-' || c == '.' || c == 'e' || c == 'E' || c == '+') {
                    pos++;
                } else {
                    break;
                }
            }
            String token = s.substring(start, pos);
            if (token.indexOf('.') >= 0 || token.indexOf('e') >= 0 || token.indexOf('E') >= 0) {
                return Double.valueOf(token);
            }
            return Long.valueOf(token);
        }

        private void skipWs() {
            while (pos < s.length() && Character.isWhitespace(s.charAt(pos))) {
                pos++;
            }
        }
    }
}
