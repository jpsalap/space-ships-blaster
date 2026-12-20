package main;

import GameObjects.Constants;
import GameObjects.ShipStyle;
import graphics.Assets;
import graphics.Starfield;
import input.ControlScheme;
import input.Keyboard;
import input.MouseInput;
import java.awt.Canvas;
import java.awt.Color;
import java.awt.Cursor;
import java.awt.Dimension;
import java.awt.Graphics;
import java.awt.Graphics2D;
import java.awt.GraphicsEnvironment;
import java.awt.Point;
import java.awt.Toolkit;
import java.awt.event.WindowAdapter;
import java.awt.event.WindowEvent;
import java.awt.image.BufferStrategy;
import java.awt.image.BufferedImage;
import javax.swing.JFrame;
import javax.swing.SwingUtilities;
import math.Vector2D;
import states.GameState;
import states.TitleScreen;

public final class GameWindow extends JFrame implements Runnable {

    private static final long serialVersionUID = 1L;
    private static final long MAX_ELAPSED_NS = 100_000_000L; // cap at 100ms to prevent sleep/drag fast-forward bursts

    private enum Screen {
        TITLE,
        PLAYING
    }

    private final Canvas canvas;
    private transient Thread gameThread;
    private volatile boolean running = false;

    private transient BufferStrategy bs;
    private transient Graphics g;

    private final int fps = 60;
    private final double targetTimeNs = 1_000_000_000.0 / fps;
    private double delta = 0;
    private int fpsRate = fps;
    private boolean showFps = false;

    private transient Starfield starfield;
    private transient HighScoreStore highScoreStore;
    private transient TitleScreen titleScreen;
    private transient GameState gameState;
    private Screen currentScreen = Screen.TITLE;
    private ShipStyle selectedShip = ShipStyle.BLUE;
    private ControlScheme controlScheme = ControlScheme.CLASSIC;
    private int highScore = 0;
    private final transient Keyboard keyboard;
    private final transient MouseInput mouse;
    private final transient Cursor blankCursor;
    private boolean cursorHidden = false;

    public GameWindow() {
        setTitle("Space Ships Blaster");
        setDefaultCloseOperation(JFrame.EXIT_ON_CLOSE);
        setResizable(false);

        canvas = new Canvas();
        keyboard = new Keyboard();
        mouse = new MouseInput();
        blankCursor = createBlankCursor();

        canvas.setPreferredSize(new Dimension(Constants.WIDTH, Constants.HEIGHT));
        canvas.setMaximumSize(new Dimension(Constants.WIDTH, Constants.HEIGHT));
        canvas.setMinimumSize(new Dimension(Constants.WIDTH, Constants.HEIGHT));
        canvas.setFocusable(true);
        canvas.setIgnoreRepaint(true);
        setIgnoreRepaint(true);

        add(canvas);
        pack();
        setLocationRelativeTo(null);
        canvas.addKeyListener(keyboard);
        canvas.addFocusListener(keyboard);
        canvas.addMouseListener(mouse);
        canvas.addMouseMotionListener(mouse);
        canvas.addFocusListener(mouse);
        addWindowListener(new WindowAdapter() {
            @Override
            public void windowClosing(WindowEvent e) {
                running = false;
                SoundManager.closeAll();
            }
        });
        setVisible(true);
        canvas.requestFocus();
    }

    private static Cursor createBlankCursor() {
        if (GraphicsEnvironment.isHeadless()) {
            return Cursor.getDefaultCursor();
        }
        BufferedImage cursorImg = new BufferedImage(16, 16, BufferedImage.TYPE_INT_ARGB);
        return Toolkit.getDefaultToolkit().createCustomCursor(cursorImg, new Point(0, 0), "blank");
    }

    private void updateCursorVisibility(boolean hide) {
        if (hide != cursorHidden) {
            cursorHidden = hide;
            final Cursor targetCursor = hide ? blankCursor : Cursor.getDefaultCursor();
            SwingUtilities.invokeLater(new Runnable() {
                @Override
                public void run() {
                    canvas.setCursor(targetCursor);
                }
            });
        }
    }

    private void syncMouseFromCanvas() {
        if (GraphicsEnvironment.isHeadless()) {
            return;
        }
        try {
            if (canvas.isShowing()) {
                Point p = canvas.getMousePosition();
                if (p != null) {
                    mouse.syncPointer(p.x, p.y, true);
                }
            }
        } catch (Exception ignored) {
        }
    }

    public static void main(String[] args) {
        new GameWindow().start();
    }

    private void update() {
        keyboard.update();
        mouse.update();
        boolean typingName = (currentScreen == Screen.PLAYING && gameState != null && gameState.isEnteringName());
        if (!typingName && Keyboard.mutePressed) {
            SoundManager.toggleMute();
        }
        if (Keyboard.fpsPressed) {
            showFps = !showFps;
        }

        if (currentScreen == Screen.TITLE) {
            updateCursorVisibility(false);
            starfield.update(-0.45, 0.25);
            titleScreen.update();
            selectedShip = titleScreen.getSelectedShip();
            controlScheme = titleScreen.getControlScheme();
            if (titleScreen.shouldStart()) {
                keyboard.clearActionKeys();
                mouse.clearButtons();
                syncMouseFromCanvas();
                titleScreen.resetRequests();
                gameState = new GameState(selectedShip, highScore, highScoreStore, controlScheme);
                currentScreen = Screen.PLAYING;
            } else if (titleScreen.shouldQuit()) {
                exitGame();
            }
            return;
        }

        ControlScheme prevScheme = controlScheme;
        gameState.update();
        controlScheme = gameState.getControlScheme();
        if (controlScheme == ControlScheme.MOUSE_AIM && prevScheme != ControlScheme.MOUSE_AIM) {
            syncMouseFromCanvas();
        }
        highScore = Math.max(highScore, gameState.getHighScore());

        boolean hideCursor = (controlScheme == ControlScheme.MOUSE_AIM
            && MouseInput.inside
            && !gameState.isPaused()
            && !gameState.isGameOver());
        updateCursorVisibility(hideCursor);

        if (!gameState.isPaused()) {
            Vector2D vel = gameState.getPlayerVelocity();
            starfield.update(-vel.getX() * 0.55 - 0.15, -vel.getY() * 0.55 + 0.08);
        }

        if (gameState.shouldRestart()) {
            keyboard.clearActionKeys();
            mouse.clearButtons();
            syncMouseFromCanvas();
            gameState = new GameState(selectedShip, highScore, highScoreStore, controlScheme);
        } else if (gameState.shouldReturnToTitle()) {
            keyboard.clearActionKeys();
            mouse.clearButtons();
            SoundManager.thruster.stop();
            titleScreen.setHighScore(highScore);
            titleScreen.setControlScheme(controlScheme);
            titleScreen.resetRequests();
            currentScreen = Screen.TITLE;
        } else if (gameState.shouldQuitFromGameOver()) {
            exitGame();
        }
    }

    private void exitGame() {
        running = false;
        SoundManager.closeAll();
        dispose();
        System.exit(0);
    }

    private void draw() {
        if (!canvas.isDisplayable()) {
            return;
        }
        try {
            bs = canvas.getBufferStrategy();
            if (bs == null) {
                canvas.createBufferStrategy(3);
                return;
            }
            do {
                do {
                    g = bs.getDrawGraphics();
                    try {
                        Graphics2D g2d = (Graphics2D) g;
                        starfield.draw(g2d);
                        if (currentScreen == Screen.TITLE) {
                            titleScreen.draw(g2d);
                        } else {
                            gameState.draw(g);
                        }

                        if (showFps) {
                            g2d.setFont(Assets.fontTiny);
                            g2d.setColor(new Color(180, 255, 180, 200));
                            g2d.drawString("FPS: " + fpsRate, 12, Constants.HEIGHT - 12);
                        }
                    } finally {
                        g.dispose();
                    }
                } while (bs.contentsRestored());
                bs.show();
            } while (bs.contentsLost());
        } catch (IllegalStateException ignored) {
        }
    }

    private void init() {
        Assets.init();
        highScoreStore = new HighScoreStore();
        highScore = highScoreStore.getTopScore();
        controlScheme = ControlScheme.loadSaved();
        starfield = new Starfield(Constants.WIDTH, Constants.HEIGHT);
        titleScreen = new TitleScreen(selectedShip, highScore, highScoreStore, controlScheme);
        currentScreen = Screen.TITLE;
        SoundManager.ambient.loop();
    }

    @Override
    public void run() {
        long now;
        long lastTime;
        int frames = 0;
        long time = 0;

        init();
        lastTime = System.nanoTime();

        while (running) {
            now = System.nanoTime();
            long elapsed = Math.min(Math.max(0L, now - lastTime), MAX_ELAPSED_NS);
            delta = Math.min(delta + elapsed / targetTimeNs, 3.0);
            time += elapsed;
            lastTime = now;

            int updates = 0;
            while (delta >= 1.0 && updates < 3) {
                update();
                delta -= 1.0;
                updates++;
            }
            if (updates > 0) {
                draw();
                frames++;
            } else {
                long remainingNs = (long) ((1.0 - delta) * targetTimeNs);
                long sleepMs = (remainingNs - 1_500_000L) / 1_000_000L;
                try {
                    if (sleepMs >= 1L) {
                        Thread.sleep(sleepMs);
                    } else {
                        Thread.yield();
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            }
            if (time >= 1_000_000_000L) {
                fpsRate = frames;
                frames = 0;
                time = 0;
            }
        }
    }

    private void start() {
        running = true;
        gameThread = new Thread(this);
        gameThread.start();
    }
}
