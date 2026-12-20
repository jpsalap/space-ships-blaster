package states;

import GameObjects.Asteroid;
import GameObjects.Constants;
import GameObjects.Laser;
import GameObjects.MovingObject;
import GameObjects.Player;
import GameObjects.PowerUp;
import GameObjects.ShipStyle;
import GameObjects.Size;
import GameObjects.Ufo;
import graphics.Animation;
import graphics.Assets;
import graphics.Particle;
import input.ControlScheme;
import input.Keyboard;
import java.awt.Color;
import java.awt.Font;
import java.awt.FontMetrics;
import java.awt.Graphics;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.util.ArrayList;
import main.HighScoreStore;
import main.SoundManager;
import math.Vector2D;

public final class GameState {
    public static final int STARTING_LIVES = 3;
    public static final int MAX_LIVES = 5;
    private static final int MAX_PARTICLES = 200;

    private static final class FloatingText {
        double x, y;
        String text;
        Color color;
        int life;
        final int maxLife;

        FloatingText(double x, double y, String text, Color color, int maxLife) {
            this.x = x;
            this.y = y;
            this.text = text;
            this.color = color;
            this.life = maxLife;
            this.maxLife = maxLife;
        }
    }

    private final Player player;
    private final ArrayList<MovingObject> movingObjects = new ArrayList<MovingObject>(64);
    private final ArrayList<MovingObject> updateSnapshot = new ArrayList<MovingObject>(64);
    private final ArrayList<Animation> explosions = new ArrayList<Animation>();
    private final ArrayList<Particle> particles = new ArrayList<Particle>();
    private final ArrayList<PowerUp> powerUps = new ArrayList<PowerUp>();
    private final ArrayList<FloatingText> floatingTexts = new ArrayList<FloatingText>();

    private final HighScoreStore highScoreStore;
    private final ScoreManager scoreManager;
    private final WaveManager waveManager;
    private final CollisionSystem collisionSystem;
    private final HudRenderer hudRenderer;

    private int lives = STARTING_LIVES;
    private int leaderboardRank = 0;

    private final ShipStyle shipStyle;
    private ControlScheme controlScheme;
    private boolean paused = false;
    private boolean gameOver = false;
    private boolean enteringName = false;
    private final StringBuilder pilotNameInput = new StringBuilder();
    private int nameBlinkTick = 0;
    private boolean restartArmed = false;
    private boolean returnToTitle = false;
    private long gameOverTime = 0;

    private int shakeFrames = 0;
    private double shakeMagnitude = 0;

    public GameState() {
        this(ShipStyle.BLUE, 0, null, ControlScheme.CLASSIC);
    }

    public GameState(ShipStyle shipStyle, int highScore) {
        this(shipStyle, highScore, null, ControlScheme.CLASSIC);
    }

    public GameState(ShipStyle shipStyle, int highScore, HighScoreStore highScoreStore) {
        this(shipStyle, highScore, highScoreStore, ControlScheme.CLASSIC);
    }

    public GameState(ShipStyle shipStyle, int highScore, HighScoreStore highScoreStore, ControlScheme controlScheme) {
        this.lives = STARTING_LIVES;
        this.shipStyle = shipStyle != null ? shipStyle : ShipStyle.BLUE;
        this.controlScheme = controlScheme != null ? controlScheme : ControlScheme.CLASSIC;
        this.highScoreStore = highScoreStore;
        int storedBest = (highScoreStore != null) ? highScoreStore.getTopScore() : 0;
        this.scoreManager = new ScoreManager(Math.max(Math.max(0, highScore), storedBest));
        this.waveManager = new WaveManager();
        this.collisionSystem = new CollisionSystem();
        this.hudRenderer = new HudRenderer();

        BufferedImage shipTex = this.shipStyle.getShipTexture();
        player = new Player(
            new Vector2D(Constants.WIDTH / 2 - Player.SHIP_SIZE / 2, Constants.HEIGHT / 2 - Player.SHIP_SIZE / 2),
            new Vector2D(),
            this.shipStyle.getMaxSpeed(),
            shipTex,
            this,
            this.shipStyle,
            this.controlScheme
        );
        movingObjects.add(player);
        startWave();
    }

    public void addScore(int value) {
        if (gameOver || lives <= 0) {
            return;
        }
        boolean canAwardLives = player != null && !player.isDead();
        int earned = scoreManager.addScore(value, canAwardLives);
        grantExtraLives(earned);
    }

    private void grantExtraLives(int earned) {
        for (int i = 0; i < earned; i++) {
            if (lives < MAX_LIVES) {
                lives++;
                SoundManager.extraLife.play();
                floatingTexts.add(new FloatingText(Constants.WIDTH / 2.0, 125, "+1 EXTRA LIFE!", new Color(110, 255, 140), 90));
            }
        }
    }

    public int getComboMultiplier() {
        return scoreManager.getComboMultiplier();
    }

    public double getWaveSpeedMultiplier() {
        return waveManager.getWaveSpeedMultiplier();
    }

    public void addExhaustParticle(Vector2D pos, Vector2D vel, Color color) {
        if (particles.size() < MAX_PARTICLES) {
            particles.add(new Particle(pos, vel, color, 3.0 + Math.random() * 2.4, 18 + (int) (Math.random() * 14), true));
        }
    }

    public void onPlayerDash(Vector2D center, Vector2D dir, Color accent) {
        triggerShake(4, 2.5);
        Vector2D back = dir.scale(-1);
        double backAngle = Math.atan2(back.getY(), back.getX());
        for (int i = 0; i < 16 && particles.size() < MAX_PARTICLES; i++) {
            double a = backAngle + (Math.random() - 0.5) * 1.1;
            double sp = 2.0 + Math.random() * 4.2;
            Color c = (i % 3 == 0) ? Color.WHITE : accent;
            particles.add(new Particle(
                new Vector2D(center.getX(), center.getY()),
                new Vector2D(Math.cos(a) * sp, Math.sin(a) * sp),
                c,
                3.2 + Math.random() * 2.4,
                16 + (int) (Math.random() * 12),
                true
            ));
        }
    }

    public void onAsteroidDestroyed(Vector2D center, Size size, int basePoints) {
        boolean activeRun = !gameOver && lives > 0;
        ScoreManager.KillAward award = null;
        if (activeRun) {
            award = scoreManager.registerKill(basePoints, player != null && !player.isDead());
            grantExtraLives(award.extraLivesEarned);
        }

        SoundManager.explosion.play();
        int count = (size == Size.BIG) ? 18 : (size == Size.MED ? 13 : 9);
        double shake = (size == Size.BIG) ? 6.0 : (size == Size.MED ? 4.0 : 2.5);
        triggerShake(8, shake);
        Color[] sparkPalette = {
            new Color(255, 195, 75),
            new Color(255, 120, 45),
            new Color(255, 240, 175),
            new Color(190, 170, 150)
        };
        spawnParticles(center, count, sparkPalette, 1.5, 4.5, 22, 38);

        if (activeRun && award != null) {
            String label = (award.multiplier > 1) ? ("+" + award.points + " x" + award.multiplier) : ("+" + award.points);
            Color popupColor = (award.multiplier >= 3)
                ? new Color(255, 130, 240)
                : ((award.multiplier == 2) ? new Color(110, 240, 255) : new Color(255, 230, 120));
            floatingTexts.add(new FloatingText(center.getX(), center.getY(), label, popupColor, 44));

            if ((size == Size.BIG || size == Size.MED) && powerUps.isEmpty() && Math.random() < 0.08) {
                spawnRandomPowerUp(center);
            }
        }
    }

    public void onUfoDestroyed(Vector2D center) {
        boolean activeRun = !gameOver && lives > 0;
        ScoreManager.KillAward award = null;
        if (activeRun) {
            award = scoreManager.registerKill(ScoreManager.UFO_BASE_SCORE, player != null && !player.isDead());
            grantExtraLives(award.extraLivesEarned);
        }
        SoundManager.explosion.play();
        triggerShake(12, 8.0);
        Color[] ufoSparks = {
            new Color(245, 90, 255),
            new Color(120, 240, 255),
            Color.WHITE,
            new Color(255, 180, 255)
        };
        spawnParticles(center, 26, ufoSparks, 2.0, 5.5, 26, 44);
        if (activeRun && award != null) {
            String label = (award.multiplier > 1)
                ? ("+" + award.points + " UFO x" + award.multiplier)
                : ("+" + award.points + " UFO!");
            floatingTexts.add(new FloatingText(center.getX(), center.getY(), label, new Color(245, 130, 255), 65));

            if (powerUps.isEmpty() && Math.random() < 0.35) {
                spawnRandomPowerUp(center);
            }
        }
    }

    public void onShieldAbsorb(Vector2D center) {
        SoundManager.powerUp.play();
        triggerShake(6, 4.0);
        Color[] shieldSparks = {
            new Color(90, 235, 255),
            Color.WHITE,
            new Color(150, 250, 255)
        };
        spawnParticles(center, 16, shieldSparks, 1.8, 4.5, 16, 28);
    }

    private void spawnRandomPowerUp(Vector2D center) {
        PowerUp.Type[] types = PowerUp.Type.values();
        PowerUp.Type type = types[(int) (Math.random() * types.length)];
        powerUps.add(new PowerUp(new Vector2D(center.getX(), center.getY()), type));
    }

    public void onPlayerHit(Vector2D center, Color shipAccent) {
        scoreManager.resetCombo();
        triggerShake(16, 10.0);
        Color[] sparkPalette = {
            shipAccent,
            Color.WHITE,
            new Color(255, 140, 50),
            new Color(255, 220, 90)
        };
        spawnParticles(center, 28, sparkPalette, 2.0, 6.0, 28, 48);
    }

    private void spawnParticles(Vector2D center, int count, Color[] palette, double minSpeed, double maxSpeed, int minLife, int maxLife) {
        for (int i = 0; i < count && particles.size() < MAX_PARTICLES; i++) {
            double angle = Math.random() * Math.PI * 2;
            double speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
            Vector2D vel = new Vector2D(Math.cos(angle) * speed, Math.sin(angle) * speed);
            Color c = palette[(int) (Math.random() * palette.length)];
            double sz = 2.5 + Math.random() * 3.5;
            int life = minLife + (int) (Math.random() * (maxLife - minLife));
            particles.add(new Particle(new Vector2D(center.getX(), center.getY()), vel, c, sz, life));
        }
    }

    private void triggerShake(int frames, double magnitude) {
        if (magnitude >= shakeMagnitude || shakeFrames <= 0) {
            shakeFrames = Math.max(shakeFrames, frames);
            shakeMagnitude = Math.max(shakeMagnitude, magnitude);
        }
    }

    public void divideAsteroid(Asteroid asteroid) {
        Size size = asteroid.getSize();
        BufferedImage[] textures = size.textures;
        Size newSize = null;
        switch (size) {
            case BIG:
                newSize = Size.MED;
                break;
            case MED:
                newSize = Size.SMALL;
                break;
            case SMALL:
                newSize = Size.TINY;
                break;
            case TINY:
                break;
            default:
                return;
        }
        double speedScale = waveManager.getWaveSpeedMultiplier();
        double fragBoost = (newSize == Size.TINY) ? 1.25 : ((newSize == Size.SMALL) ? 1.12 : 1.0);
        Vector2D parentCenter = asteroid.getCenter();
        for (int i = 0; i < size.fragmentCount; i++) {
            BufferedImage childTex = textures[(int) (Math.random() * textures.length)];
            Vector2D childPos = new Vector2D(
                parentCenter.getX() - childTex.getWidth() / 2.0,
                parentCenter.getY() - childTex.getHeight() / 2.0
            );
            movingObjects.add(new Asteroid(
                childPos,
                new Vector2D(0, 1).setDirection(Math.random() * Math.PI * 2),
                (Constants.ASTEROID_BASE_SPEED * Math.random() + 1) * speedScale * fragBoost,
                childTex,
                this,
                newSize
            ));
        }
    }

    public static double wrappedDistance(double x1, double y1, double x2, double y2) {
        return WaveManager.wrappedDistance(x1, y1, x2, y2);
    }

    public Vector2D findSafeEdgeSpawn(int spriteW, int spriteH) {
        Vector2D playerCenter = (player != null) ? player.getCenter() : null;
        return waveManager.findSafeEdgeSpawn(spriteW, spriteH, playerCenter);
    }

    private void startWave() {
        int count = waveManager.startNextWave();
        if (waveManager.getWave() > 1) {
            SoundManager.wave.play();
        }
        double speedScale = waveManager.getWaveSpeedMultiplier();
        for (int i = 0; i < count; i++) {
            BufferedImage texture = Assets.met_g[(int) (Math.random() * Assets.met_g.length)];
            Vector2D pos = findSafeEdgeSpawn(texture.getWidth(), texture.getHeight());
            movingObjects.add(new Asteroid(
                pos,
                new Vector2D(0, 1).setDirection(Math.random() * Math.PI * 2),
                (Constants.ASTEROID_BASE_SPEED * Math.random() + 1) * speedScale,
                texture,
                this,
                Size.BIG
            ));
        }
    }

    private boolean hasActiveUfo() {
        for (int i = 0, n = movingObjects.size(); i < n; i++) {
            MovingObject obj = movingObjects.get(i);
            if (!obj.isDead() && obj instanceof Ufo) {
                return true;
            }
        }
        return false;
    }

    public void playExplosion(Vector2D position) {
        explosions.add(new Animation(Assets.expl, 45, new Vector2D(position.getX(), position.getY())));
    }

    public void update() {
        if (!gameOver) {
            if (Keyboard.pausePressed || Keyboard.escapePressed) {
                paused = !paused;
                if (paused) {
                    SoundManager.thruster.stop();
                }
                return;
            }
            if (paused) {
                if (Keyboard.controlsPressed) {
                    controlScheme = controlScheme.next();
                    controlScheme.save();
                    if (player != null) {
                        player.setControlScheme(controlScheme);
                    }
                    SoundManager.laser.play();
                } else if (Keyboard.enterPressed || Keyboard.titlePressed) {
                    SoundManager.thruster.stop();
                    returnToTitle = true;
                }
                return;
            }
        }

        if (shakeFrames > 0) {
            shakeFrames--;
            if (shakeFrames == 0) {
                shakeMagnitude = 0;
            }
        }
        waveManager.tickBanner();
        scoreManager.tick();

        if (waveManager.shouldSpawnUfo(gameOver, hasActiveUfo())) {
            boolean fromLeft = Math.random() < 0.5;
            double y = 90 + Math.random() * (Constants.HEIGHT - 200);
            movingObjects.add(new Ufo(fromLeft, y, waveManager.getWave(), this));
            SoundManager.ufoEnter.play();
            floatingTexts.add(new FloatingText(Constants.WIDTH / 2.0, 92, "UFO INCOMING!", new Color(245, 115, 255), 75));
        }

        // Reuse snapshot list to avoid per-frame allocations while safely allowing spawns during update()
        updateSnapshot.clear();
        updateSnapshot.addAll(movingObjects);
        for (int i = 0, n = updateSnapshot.size(); i < n; i++) {
            MovingObject obj = updateSnapshot.get(i);
            if (!obj.isDead()) {
                obj.update();
            }
        }

        collisionSystem.resolve(movingObjects, player, this);
        compactDeadObjects();

        for (int i = explosions.size() - 1; i >= 0; i--) {
            Animation anim = explosions.get(i);
            anim.update();
            if (!anim.isRunning()) {
                explosions.remove(i);
            }
        }
        for (int i = particles.size() - 1; i >= 0; i--) {
            Particle p = particles.get(i);
            p.update();
            if (!p.isAlive()) {
                particles.remove(i);
            }
        }
        for (int i = powerUps.size() - 1; i >= 0; i--) {
            PowerUp pu = powerUps.get(i);
            pu.update();
            if (!pu.isAlive()) {
                powerUps.remove(i);
                continue;
            }
            if (!gameOver && player != null && !player.isDead()) {
                double dist = pu.getCenter().subtract(player.getCenter()).getMagnitude();
                if (dist < PowerUp.RADIUS + 26) {
                    applyPowerUp(pu);
                    powerUps.remove(i);
                }
            }
        }
        for (int i = floatingTexts.size() - 1; i >= 0; i--) {
            FloatingText ft = floatingTexts.get(i);
            ft.y -= 0.9;
            ft.life--;
            if (ft.life <= 0) {
                floatingTexts.remove(i);
            }
        }

        if (lives <= 0) {
            updateGameOverState();
            return;
        }
        for (int i = 0, n = movingObjects.size(); i < n; i++) {
            if (movingObjects.get(i) instanceof Asteroid) {
                return;
            }
        }
        startWave();
    }

    private void compactDeadObjects() {
        int writeIdx = 0;
        int n = movingObjects.size();
        for (int readIdx = 0; readIdx < n; readIdx++) {
            MovingObject obj = movingObjects.get(readIdx);
            if (!obj.isDead()) {
                if (writeIdx != readIdx) {
                    movingObjects.set(writeIdx, obj);
                }
                writeIdx++;
            }
        }
        for (int i = n - 1; i >= writeIdx; i--) {
            movingObjects.remove(i);
        }
    }

    private void updateGameOverState() {
        if (!gameOver) {
            gameOver = true;
            gameOverTime = System.currentTimeMillis();
            restartArmed = false;
            clearActiveLasers();
            SoundManager.gameOver.play();
            if (highScoreStore != null && highScoreStore.qualifies(scoreManager.getScore(), waveManager.getWave())) {
                enteringName = true;
                pilotNameInput.setLength(0);
                String prev = highScoreStore.getLastPlayerName();
                if (prev != null && !prev.isEmpty()) {
                    pilotNameInput.append(prev);
                }
                Keyboard.frameTypedChars = "";
                Keyboard.frameBackspaces = 0;
            }
        } else if (enteringName) {
            nameBlinkTick++;
            long sinceDeath = System.currentTimeMillis() - gameOverTime;
            if (sinceDeath >= 250) {
                for (int b = 0; b < Keyboard.frameBackspaces; b++) {
                    if (pilotNameInput.length() > 0) {
                        pilotNameInput.deleteCharAt(pilotNameInput.length() - 1);
                    }
                }
                String typed = Keyboard.frameTypedChars;
                if (typed != null && !typed.isEmpty()) {
                    for (int idx = 0; idx < typed.length() && pilotNameInput.length() < HighScoreStore.MAX_NAME_LEN; idx++) {
                        char ch = typed.charAt(idx);
                        if (ch == ' ' && pilotNameInput.length() == 0) {
                            continue;
                        }
                        pilotNameInput.append(ch);
                    }
                }
                if (Keyboard.enterPressed || Keyboard.escapePressed) {
                    String chosenName = Keyboard.escapePressed ? "PILOT" : pilotNameInput.toString();
                    leaderboardRank = highScoreStore.record(chosenName, scoreManager.getScore(), waveManager.getWave(), shipStyle);
                    scoreManager.syncHighScore(highScoreStore.getTopScore());
                    enteringName = false;
                    restartArmed = false;
                    gameOverTime = System.currentTimeMillis();
                    SoundManager.powerUp.play();
                }
            }
        } else {
            if (!restartArmed && !Keyboard.enter && !Keyboard.shoot && !Keyboard.escape && System.currentTimeMillis() - gameOverTime >= 350) {
                restartArmed = true;
            }
            if (restartArmed && Keyboard.titlePressed) {
                returnToTitle = true;
            }
        }
    }

    private void applyPowerUp(PowerUp pu) {
        SoundManager.powerUp.play();
        switch (pu.getType()) {
            case SHIELD:
                player.activateShield();
                break;
            case RAPID_FIRE:
                player.activateRapidFire();
                break;
            case SPREAD_SHOT:
                player.activateSpreadShot();
                break;
        }
        floatingTexts.add(new FloatingText(
            pu.getCenter().getX(),
            pu.getCenter().getY(),
            pu.getType().label + "!",
            pu.getType().color,
            60
        ));
    }

    public void draw(Graphics g) {
        Graphics2D g2d = (Graphics2D) g;
        Font prevFont = g2d.getFont();
        Color prevColor = g2d.getColor();
        AffineTransform prevTransform = g2d.getTransform();

        g2d.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g2d.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        g2d.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);

        if (shakeFrames > 0 && !paused) {
            double dx = (Math.random() * 2 - 1) * shakeMagnitude;
            double dy = (Math.random() * 2 - 1) * shakeMagnitude;
            g2d.translate(dx, dy);
        }

        for (int i = 0; i < powerUps.size(); i++) {
            powerUps.get(i).draw(g2d);
        }
        g2d.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_OFF);
        for (int i = 0; i < particles.size(); i++) {
            particles.get(i).draw(g2d);
        }
        g2d.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        for (int i = 0; i < movingObjects.size(); i++) {
            movingObjects.get(i).draw(g);
        }
        for (int i = 0; i < explosions.size(); i++) {
            explosions.get(i).draw(g2d);
        }
        for (int i = 0; i < floatingTexts.size(); i++) {
            FloatingText ft = floatingTexts.get(i);
            int alpha = Math.min(255, Math.max(0, (int) (255.0 * ft.life / ft.maxLife)));
            g2d.setFont(Assets.fontSmall);
            g2d.setColor(new Color(ft.color.getRed(), ft.color.getGreen(), ft.color.getBlue(), alpha));
            FontMetrics fm = g2d.getFontMetrics();
            g2d.drawString(ft.text, (int) (ft.x - fm.stringWidth(ft.text) / 2.0), (int) ft.y);
        }

        g2d.setTransform(prevTransform);
        hudRenderer.render(g2d, this);

        g2d.setFont(prevFont);
        g2d.setColor(prevColor);
    }

    public ControlScheme getControlScheme() { return controlScheme; }
    public ShipStyle getShipStyle() { return shipStyle; }
    public ScoreManager getScoreManager() { return scoreManager; }
    public WaveManager getWaveManager() { return waveManager; }
    public CollisionSystem getCollisionSystem() { return collisionSystem; }
    public HighScoreStore getHighScoreStore() { return highScoreStore; }
    public boolean isPaused() { return paused; }
    public boolean isGameOver() { return gameOver; }
    public boolean isEnteringName() { return enteringName; }
    public boolean isRestartArmed() { return restartArmed; }
    public String getPilotNameInput() { return pilotNameInput.toString(); }
    public int getNameBlinkTick() { return nameBlinkTick; }
    public int getLeaderboardRank() { return leaderboardRank; }
    public boolean shouldRestart() { return gameOver && !enteringName && restartArmed && (Keyboard.enter || Keyboard.shoot); }
    public boolean shouldQuitFromGameOver() { return gameOver && !enteringName && restartArmed && Keyboard.escapePressed; }
    public boolean shouldReturnToTitle() { return returnToTitle; }
    public int getHighScore() { return scoreManager.getHighScore(); }
    public int getScore() { return scoreManager.getScore(); }
    public int getWave() { return waveManager.getWave(); }
    public ArrayList<PowerUp> getPowerUps() { return powerUps; }
    public ArrayList<MovingObject> getMovingObjects() { return movingObjects; }
    public Player getPlayer() { return player; }
    public int getLives() { return lives; }

    public void setLives(int lives) {
        this.lives = Math.max(0, Math.min(MAX_LIVES, lives));
    }

    public Vector2D getPlayerVelocity() {
        if (player != null && !player.isDead()) {
            return player.getVelocity();
        }
        return new Vector2D(0, 0);
    }

    private void clearActiveLasers() {
        for (int i = movingObjects.size() - 1; i >= 0; i--) {
            if (movingObjects.get(i) instanceof Laser) {
                movingObjects.get(i).destroy();
                movingObjects.remove(i);
            }
        }
    }

    public void loseLife() {
        if (lives > 0) {
            lives--;
        }
    }
}
