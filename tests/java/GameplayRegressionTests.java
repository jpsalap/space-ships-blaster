import GameObjects.Asteroid;
import GameObjects.Constantes;
import GameObjects.Jugador;
import GameObjects.Laser;
import GameObjects.Moving_obj;
import GameObjects.ShipStyle;
import GameObjects.Size;
import graphics.Assets;
import input.ControlScheme;
import input.Keyboard;
import input.MouseInput;
import java.awt.Graphics2D;
import java.awt.event.KeyEvent;
import java.awt.event.MouseEvent;
import java.awt.image.BufferedImage;
import java.io.File;
import java.util.ArrayList;
import javax.swing.JPanel;
import main.HighScoreStore;
import math.Vector2D;
import states.Estado_juego;

public final class GameplayRegressionTests {
    private static int passed = 0;
    private static int failed = 0;

    private interface TestBody {
        void run() throws Exception;
    }

    public static void main(String[] args) {
        System.setProperty("java.awt.headless", "true");
        Assets.inicio();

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

    private static int countPlayerLasers(Estado_juego state) {
        int count = 0;
        for (Moving_obj obj : state.getMoving_obj()) {
            if (obj instanceof Laser && !((Laser) obj).isFromEnemy()) {
                count++;
            }
        }
        return count;
    }

    private static void testWrappedDistanceMath() {
        assertNear(5.0, Estado_juego.wrappedDistance(500, 5, 500, Constantes.HEIGHT), 1e-6,
            "Vertical wrap distance across top/bottom edges");
        assertNear(10.0, Estado_juego.wrappedDistance(5, 350, Constantes.WIDTH - 5, 350), 1e-6,
            "Horizontal wrap distance across left/right edges");
        assertNear(10.0, Estado_juego.wrappedDistance(3, 4, Constantes.WIDTH - 3, Constantes.HEIGHT - 4), 1e-6,
            "Corner wrap distance");
        assertNear(39.0, Estado_juego.wrappedDistance(Constantes.WIDTH + 49, 100, 10, 100), 1e-6,
            "Wrapped distance normalizes coordinates past screen bounds");
    }

    private static void testSafeAsteroidSpawnNearEdges() {
        Estado_juego state = new Estado_juego(ShipStyle.BLUE, 0, null, ControlScheme.CLASSIC);
        Jugador player = state.getJugador();
        int spriteW = Assets.met_g[0].getWidth();
        int spriteH = Assets.met_g[0].getHeight();

        double[][] edgeCenters = {
            { 500.0, 5.0 },
            { 500.0, Constantes.HEIGHT - 5.0 },
            { 5.0, 350.0 },
            { 5.0, 5.0 }
        };

        for (double[] c : edgeCenters) {
            player.setPosicion(new Vector2D(c[0] - Jugador.SHIP_SIZE / 2.0, c[1] - Jugador.SHIP_SIZE / 2.0));
            Vector2D pc = player.getCenter();
            for (int i = 0; i < 200; i++) {
                Vector2D spawn = state.findSafeEdgeSpawn(spriteW, spriteH);
                double dist = Estado_juego.wrappedDistance(
                    spawn.getX() + spriteW / 2.0,
                    spawn.getY() + spriteH / 2.0,
                    pc.getX(),
                    pc.getY()
                );
                assertTrue(
                    dist >= 240.0,
                    "Spawn at (" + spawn.getX() + ", " + spawn.getY() + ") too close to player at ("
                        + pc.getX() + ", " + pc.getY() + "): wrapped dist=" + dist
                );
            }
        }
    }

    private static void testNoPointsAfterGameOverZeroScore() throws Exception {
        HighScoreStore store = new HighScoreStore(newTempScoreFile());
        Estado_juego state = new Estado_juego(ShipStyle.BLUE, 0, store, ControlScheme.CLASSIC);
        ArrayList<Moving_obj> objs = state.getMoving_obj();
        objs.clear();
        Jugador player = state.getJugador();
        objs.add(player);

        // Place an asteroid and a player laser heading straight into it a few frames away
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
            Constantes.vlaser,
            Math.PI / 2.0,
            ShipStyle.BLUE.getLaserTexture(),
            state,
            false
        );
        objs.add(inFlight);

        // Player dies on their final life with 0 points
        Estado_juego.lives = 1;
        player.destroy();
        state.update();

        assertTrue(state.isGameOver(), "State should be in Game Over after losing final life");
        assertEquals(0, state.getPuntaje(), "Score at death should be 0");
        assertTrue(!state.isEnteringName(), "0-point run should not prompt for leaderboard name");

        // Advance simulation; in-flight laser must not award points after Game Over
        for (int i = 0; i < 10; i++) {
            state.update();
        }
        assertEquals(0, state.getPuntaje(), "Score must remain 0 after Game Over updates");
        assertEquals(0, countPlayerLasers(state), "Active lasers should be cleared on Game Over");
        assertTrue(!state.isEnteringName(), "Name entry must remain false when score is 0");
        assertTrue(store.qualifies(state.getPuntaje(), state.getWave()) == state.isEnteringName(),
            "Leaderboard qualification must match name-entry prompt");

        // Direct addScore after Game Over must also be ignored
        state.addScore(40);
        assertEquals(0, state.getPuntaje(), "addScore after Game Over must not mutate score");
    }

    private static void testNoScoreDriftDuringGameOverNameEntry() throws Exception {
        HighScoreStore store = new HighScoreStore(newTempScoreFile());
        Estado_juego state = new Estado_juego(ShipStyle.BLUE, 0, store, ControlScheme.CLASSIC);
        ArrayList<Moving_obj> objs = state.getMoving_obj();
        objs.clear();
        Jugador player = state.getJugador();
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
            Constantes.vlaser,
            Math.PI / 2.0,
            ShipStyle.BLUE.getLaserTexture(),
            state,
            false
        ));

        Estado_juego.lives = 1;
        player.destroy();
        state.update();

        assertTrue(state.isGameOver(), "State should be in Game Over");
        assertTrue(state.isEnteringName(), "Qualifying run should prompt for pilot name");
        assertEquals(100, state.getPuntaje(), "Score should be 100 at death");

        for (int i = 0; i < 10; i++) {
            state.update();
        }
        assertEquals(100, state.getPuntaje(), "Score must not drift during Game Over name entry");
    }

    private static void testQuickSpaceTapFiresShot() {
        Estado_juego state = new Estado_juego(ShipStyle.BLUE, 0, null, ControlScheme.CLASSIC);
        state.getMoving_obj().clear();
        Jugador player = state.getJugador();
        state.getMoving_obj().add(player);

        Keyboard kb = new Keyboard();
        kb.clearAllKeys();
        JPanel dummy = new JPanel();

        // Press and immediately release Space between two update() frames
        kb.keyPressed(new KeyEvent(dummy, KeyEvent.KEY_PRESSED, System.currentTimeMillis(), 0, KeyEvent.VK_SPACE, ' '));
        kb.keyReleased(new KeyEvent(dummy, KeyEvent.KEY_RELEASED, System.currentTimeMillis(), 0, KeyEvent.VK_SPACE, ' '));
        kb.update();

        assertTrue(!Keyboard.shoot, "Space held flag should be false after release");
        assertTrue(Keyboard.shootPressed, "Space just-pressed flag should capture quick tap");

        player.update();
        assertEquals(1, countPlayerLasers(state), "Quick Space tap should fire 1 laser");

        // Next update with no input should not fire again
        kb.update();
        assertTrue(!Keyboard.shootPressed, "shootPressed must reset on next frame");
        player.update();
        assertEquals(1, countPlayerLasers(state), "No second shot should fire without new input");
    }

    private static void testQuickLeftClickFiresShotInMouseAim() {
        Estado_juego state = new Estado_juego(ShipStyle.BLUE, 0, null, ControlScheme.MOUSE_AIM);
        state.getMoving_obj().clear();
        Jugador player = state.getJugador();
        state.getMoving_obj().add(player);

        Keyboard kb = new Keyboard();
        kb.clearAllKeys();
        MouseInput mouse = new MouseInput();
        mouse.clearButtons();
        JPanel dummy = new JPanel();

        // Quick left click (pressed and released before mouse.update())
        mouse.mousePressed(new MouseEvent(dummy, MouseEvent.MOUSE_PRESSED, System.currentTimeMillis(), 0, 600, 350, 1, false, MouseEvent.BUTTON1));
        mouse.mouseReleased(new MouseEvent(dummy, MouseEvent.MOUSE_RELEASED, System.currentTimeMillis(), 0, 600, 350, 1, false, MouseEvent.BUTTON1));
        mouse.update();

        assertTrue(!MouseInput.leftDown, "leftDown should be false after quick release");
        assertTrue(MouseInput.leftPressed, "leftPressed should be true for queued quick click");

        player.update();
        assertEquals(1, countPlayerLasers(state), "Quick left mouse click should fire 1 laser");

        // Next update clears leftPressed
        mouse.update();
        assertTrue(!MouseInput.leftPressed, "leftPressed must reset after being consumed");

        // Advance past fire cooldown and verify held left mouse button still fires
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

        // Fill all 5 leaderboard slots; 5th place is (100, wave 1)
        store.record("P1", 500, 5, ShipStyle.BLUE);
        store.record("P2", 400, 4, ShipStyle.BLUE);
        store.record("P3", 300, 3, ShipStyle.BLUE);
        store.record("P4", 200, 2, ShipStyle.BLUE);
        store.record("P5", 100, 1, ShipStyle.BLUE);

        // Same score as 5th place, higher wave -> qualifies and takes rank 5
        assertTrue(store.qualifies(100, 2), "Score 100 on wave 2 should beat 5th place (100, wave 1)");
        assertEquals(5, store.record("ACE", 100, 2, ShipStyle.RED), "record() should place (100, wave 2) at rank 5");

        // Exact tie with new 5th place (100, wave 2) -> does NOT qualify and record returns 0
        assertTrue(!store.qualifies(100, 2), "Exact tie (100, wave 2) should not displace existing 5th place");
        assertEquals(0, store.record("TIE", 100, 2, ShipStyle.GREEN), "record() should return 0 on exact 5th-place tie");

        // Lower wave tie (100, wave 1) -> does NOT qualify
        assertTrue(!store.qualifies(100, 1), "Lower wave tie (100, wave 1) should not qualify");
        assertEquals(0, store.record("LOW", 100, 1, ShipStyle.BLUE), "record() should return 0 on lower wave tie");

        // Higher score with wave 1 -> qualifies and takes rank 5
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

        Estado_juego state = new Estado_juego(ShipStyle.BLUE, 0, store, ControlScheme.CLASSIC);
        // Clear wave 1 asteroids so update() advances to wave 2
        ArrayList<Moving_obj> objs = state.getMoving_obj();
        objs.clear();
        Jugador player = state.getJugador();
        objs.add(player);
        state.update();
        assertEquals(2, state.getWave(), "Clearing wave 1 asteroids should advance to wave 2");

        // Score 100 on wave 2 and die -> should qualify and prompt name entry
        objs.clear();
        objs.add(player);
        state.addScore(100);
        Estado_juego.lives = 1;
        player.destroy();
        state.update();

        assertTrue(state.isGameOver(), "State should be in Game Over");
        assertTrue(state.isEnteringName(), "100 pts on wave 2 must trigger name entry against (100, wave 1) 5th place");
    }

    private static void testHeadlessSimulationAndRenderSmoke() {
        Estado_juego state = new Estado_juego(ShipStyle.GREEN, 0, null, ControlScheme.DIRECT);
        BufferedImage frame = new BufferedImage(Constantes.WIDTH, Constantes.HEIGHT, BufferedImage.TYPE_INT_ARGB);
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
}
