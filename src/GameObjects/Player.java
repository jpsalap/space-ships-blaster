package GameObjects;

import graphics.Assets;
import input.ControlScheme;
import input.Keyboard;
import input.MouseInput;
import java.awt.AlphaComposite;
import java.awt.Color;
import java.awt.Composite;
import java.awt.Graphics;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.geom.Path2D;
import java.awt.image.BufferedImage;
import java.util.ArrayList;
import main.SoundManager;
import math.Vector2D;
import states.GameState;

public class Player extends MovingObject {
    public static final int SHIP_SIZE = 44;
    public static final int POWERUP_DURATION = 360; // 6 seconds at 60 FPS
    public static final int DASH_DURATION = 10;     // ~165ms burst
    public static final int DASH_COOLDOWN = 450;    // 7.5s tactical cooldown

    private static final class Afterimage {
        final double cx, cy, angle;
        int life;
        final int maxLife;

        Afterimage(double cx, double cy, double angle, int maxLife) {
            this.cx = cx;
            this.cy = cy;
            this.angle = angle;
            this.life = maxLife;
            this.maxLife = maxLife;
        }
    }

    private Vector2D direction;
    private Vector2D acceleration;
    private boolean accelerating = false;
    private final FrameTimer fireRateTimer;
    private boolean spawning, visible;
    private final FrameTimer spawningTimer, blinkTimer;
    private final ShipStyle shipStyle;
    private ControlScheme controlScheme = ControlScheme.CLASSIC;
    private int flameTick = 0;
    private double thrustVisual = 0.0;

    private int shieldFrames = 0;
    private int rapidFireFrames = 0;
    private int spreadShotFrames = 0;

    private int dashFrames = 0;
    private int dashCooldown = 0;
    private Vector2D dashDir = new Vector2D(0, -1);
    private final ArrayList<Afterimage> afterimages = new ArrayList<Afterimage>();

    // Cached rendering assets & reusable geometry to eliminate per-frame allocations & software gradients
    private final BufferedImage thrusterGlowActive;
    private final BufferedImage thrusterGlowIdle;
    private final Color plumeOuterActive;
    private final Color plumeOuterIdle;
    private final Color plumeInnerActive = new Color(255, 255, 255, 245);
    private final Color plumeInnerIdle = new Color(255, 255, 255, 170);
    private final Path2D.Double outerPlume = new Path2D.Double();
    private final Path2D.Double innerPlume = new Path2D.Double();

    public Player(Vector2D position, Vector2D velocity, double maxSpeed, BufferedImage texture, GameState gameState) {
        this(position, velocity, maxSpeed, texture, gameState, ShipStyle.BLUE);
    }

    public Player(Vector2D position, Vector2D velocity, double maxSpeed, BufferedImage texture, GameState gameState, ShipStyle shipStyle) {
        this(position, velocity, maxSpeed, texture, gameState, shipStyle, ControlScheme.CLASSIC);
    }

    public Player(Vector2D position, Vector2D velocity, double maxSpeed, BufferedImage texture, GameState gameState, ShipStyle shipStyle, ControlScheme controlScheme) {
        super(position, velocity, shipStyle != null ? shipStyle.getMaxSpeed() : maxSpeed, texture, gameState);
        this.width = SHIP_SIZE;
        this.height = SHIP_SIZE;
        this.gameState = gameState;
        this.shipStyle = shipStyle != null ? shipStyle : ShipStyle.BLUE;
        this.controlScheme = controlScheme != null ? controlScheme : ControlScheme.CLASSIC;
        Color accent = this.shipStyle.getAccentColor();
        this.thrusterGlowActive = Assets.createRadialGlowSprite(26, accent, 175, 70);
        this.thrusterGlowIdle = Assets.createRadialGlowSprite(16, accent, 85, 25);
        this.plumeOuterActive = new Color(accent.getRed(), accent.getGreen(), accent.getBlue(), 235);
        this.plumeOuterIdle = new Color(accent.getRed(), accent.getGreen(), accent.getBlue(), 150);
        this.direction = new Vector2D(0, -1);
        this.acceleration = new Vector2D();
        this.fireRateTimer = new FrameTimer();
        this.spawningTimer = new FrameTimer();
        this.blinkTimer = new FrameTimer();
        this.visible = true;
    }

    @Override
    public double getCollisionRadius() {
        return Math.min(width, height) * 0.36;
    }

    public void setControlScheme(ControlScheme scheme) {
        if (scheme != null) {
            this.controlScheme = scheme;
        }
    }

    public ControlScheme getControlScheme() {
        return controlScheme;
    }

    public void activateShield() { shieldFrames = POWERUP_DURATION; }
    public void activateRapidFire() { rapidFireFrames = POWERUP_DURATION; }
    public void activateSpreadShot() { spreadShotFrames = POWERUP_DURATION; }

    public boolean hasShield() { return shieldFrames > 0; }
    public boolean hasRapidFire() { return rapidFireFrames > 0; }
    public boolean hasSpreadShot() { return spreadShotFrames > 0; }
    public boolean isDashing() { return dashFrames > 0; }
    public boolean isDashReady() { return dashCooldown <= 0 && dashFrames <= 0; }

    public float getShieldRatio() { return (float) shieldFrames / POWERUP_DURATION; }
    public float getRapidFireRatio() { return (float) rapidFireFrames / POWERUP_DURATION; }
    public float getSpreadShotRatio() { return (float) spreadShotFrames / POWERUP_DURATION; }
    public float getDashCooldownRatio() {
        return dashCooldown <= 0 ? 1.0f : 1.0f - (float) dashCooldown / DASH_COOLDOWN;
    }

    @Override
    public void update() {
        flameTick++;
        if (shieldFrames > 0) shieldFrames--;
        if (rapidFireFrames > 0) rapidFireFrames--;
        if (spreadShotFrames > 0) spreadShotFrames--;
        if (dashCooldown > 0) dashCooldown--;

        for (int i = afterimages.size() - 1; i >= 0; i--) {
            Afterimage ai = afterimages.get(i);
            ai.life--;
            if (ai.life <= 0) {
                afterimages.remove(i);
            }
        }

        if (!spawningTimer.isRunning()) {
            spawning = false;
            visible = true;
        }
        if (spawning) {
            if (!blinkTimer.isRunning()) {
                blinkTimer.run(Constants.BLINK_MS);
                visible = !visible;
            }
        }

        boolean thrustInput = false;
        Vector2D thrustDir = direction;
        Vector2D dashTargetDir = direction;
        boolean shootInput = Keyboard.shoot || Keyboard.shootPressed;
        boolean dashInput = Keyboard.dashPressed;

        if (controlScheme == ControlScheme.CLASSIC) {
            if (Keyboard.right) {
                angle += shipStyle.getTurnSpeed();
            }
            if (Keyboard.left) {
                angle -= shipStyle.getTurnSpeed();
            }
            direction = direction.setDirection(angle - Math.PI / 2);
            thrustInput = Keyboard.up;
            thrustDir = direction;
            dashTargetDir = direction;
        } else if (controlScheme == ControlScheme.DIRECT) {
            double ix = (Keyboard.right ? 1.0 : 0.0) - (Keyboard.left ? 1.0 : 0.0);
            double iy = (Keyboard.down ? 1.0 : 0.0) - (Keyboard.up ? 1.0 : 0.0);
            if (ix != 0.0 || iy != 0.0) {
                Vector2D moveDir = new Vector2D(ix, iy).normalize();
                double targetAngle = Math.atan2(moveDir.getY(), moveDir.getX()) + Math.PI / 2.0;
                double diff = wrapAngle(targetAngle - angle);
                double maxStep = shipStyle.getTurnSpeed() * 2.4;
                if (Math.abs(diff) <= maxStep) {
                    angle = targetAngle;
                } else {
                    angle += Math.signum(diff) * maxStep;
                }
                thrustInput = true;
                thrustDir = moveDir;
                dashTargetDir = moveDir;
            }
            direction = direction.setDirection(angle - Math.PI / 2);
            if (!thrustInput) {
                dashTargetDir = direction;
            }
        } else {
            // MOUSE_AIM: aim continuously at cursor, fly freely in 8 directions
            Vector2D center = getCenter();
            double dx = MouseInput.x - center.getX();
            double dy = MouseInput.y - center.getY();
            if (dx * dx + dy * dy > 16.0) {
                angle = Math.atan2(dy, dx) + Math.PI / 2.0;
            }
            direction = direction.setDirection(angle - Math.PI / 2);

            double ix = (Keyboard.right ? 1.0 : 0.0) - (Keyboard.left ? 1.0 : 0.0);
            double iy = (Keyboard.down ? 1.0 : 0.0) - (Keyboard.up ? 1.0 : 0.0);
            if (ix != 0.0 || iy != 0.0) {
                Vector2D moveDir = new Vector2D(ix, iy).normalize();
                thrustInput = true;
                thrustDir = moveDir;
                dashTargetDir = moveDir;
            } else {
                dashTargetDir = direction;
            }
            shootInput = Keyboard.shoot || Keyboard.shootPressed || MouseInput.leftDown || MouseInput.leftPressed;
            dashInput = Keyboard.dashPressed || MouseInput.rightPressed;
        }

        // Trigger Warp Dash
        if (dashInput && dashCooldown <= 0 && dashFrames <= 0 && !spawning) {
            dashFrames = DASH_DURATION;
            dashCooldown = DASH_COOLDOWN;
            dashDir = new Vector2D(dashTargetDir.getX(), dashTargetDir.getY());
            SoundManager.dash.play();
            gameState.onPlayerDash(getCenter(), dashDir, shipStyle.getAccentColor());
        }

        // Fire single or triple-spread laser
        if (shootInput && !fireRateTimer.isRunning() && !spawning) {
            int cooldown = shipStyle.getFireCooldownMs();
            if (rapidFireFrames > 0) {
                cooldown = Math.max(45, cooldown / 2);
            }
            if (spreadShotFrames > 0) {
                double[] offsets = { -0.16, 0.0, 0.16 };
                for (double off : offsets) {
                    double a = angle + off;
                    Vector2D d = new Vector2D(Math.cos(a - Math.PI / 2), Math.sin(a - Math.PI / 2));
                    gameState.getMovingObjects().add(0, new Laser(
                        getCenter().add(d.scale(height * 0.52)),
                        d,
                        Constants.LASER_SPEED,
                        a,
                        shipStyle.getLaserTexture(),
                        gameState,
                        false
                    ));
                }
            } else {
                gameState.getMovingObjects().add(0, new Laser(
                    getCenter().add(direction.scale(height * 0.52)),
                    direction,
                    Constants.LASER_SPEED,
                    angle,
                    shipStyle.getLaserTexture(),
                    gameState,
                    false
                ));
            }
            fireRateTimer.run(cooldown);
            SoundManager.laser.play();
        }

        double shipAcc = shipStyle.getAcceleration();
        if (dashFrames > 0) {
            dashFrames--;
            double cx = position.getX() + width / 2.0;
            double cy = position.getY() + height / 2.0;
            afterimages.add(new Afterimage(cx, cy, angle, 14));
            velocity = dashDir.scale(15.5);
            accelerating = true;
            thrustVisual = 1.3;
            emitExhaustParticles();
            if (dashFrames == 0) {
                velocity = dashDir.scale(maxSpeed * 0.85);
            }
            SoundManager.thruster.updateLoopFade(false);
        } else if (thrustInput) {
            acceleration = thrustDir.scale(shipAcc);
            accelerating = true;
            thrustVisual = Math.min(1.0, thrustVisual + 0.28);
            emitExhaustParticles();
            velocity = velocity.add(acceleration).limit(maxSpeed);
            SoundManager.thruster.updateLoopFade(true);
        } else {
            double decel = shipAcc * 0.48;
            if (velocity.getMagnitude() > decel) {
                acceleration = velocity.scale(-1).normalize().scale(decel);
            } else {
                velocity = new Vector2D();
                acceleration = new Vector2D();
            }
            accelerating = false;
            thrustVisual = Math.max(0.0, thrustVisual - 0.16);
            velocity = velocity.add(acceleration).limit(maxSpeed);
            SoundManager.thruster.updateLoopFade(false);
        }

        position = position.add(velocity);

        // Seamless center-based wrap-around (paired with ghost rendering in draw)
        double cx = position.getX() + width / 2.0;
        double cy = position.getY() + height / 2.0;
        if (cx >= Constants.WIDTH) {
            position.setX(position.getX() - Constants.WIDTH);
        } else if (cx < 0) {
            position.setX(position.getX() + Constants.WIDTH);
        }
        if (cy >= Constants.HEIGHT) {
            position.setY(position.getY() - Constants.HEIGHT);
        } else if (cy < 0) {
            position.setY(position.getY() + Constants.HEIGHT);
        }

        fireRateTimer.update();
        spawningTimer.update();
        blinkTimer.update();
    }

    private void emitExhaustParticles() {
        double cx = position.getX() + width / 2.0;
        double cy = position.getY() + height / 2.0;
        double cos = Math.cos(angle);
        double sin = Math.sin(angle);
        double nx = shipStyle.getNozzleOffsetX();
        double ny = height / 2.0 - 2.0;
        double[] sides = { -nx, nx };
        Color accent = shipStyle.getAccentColor();
        Vector2D back = direction.scale(-1);
        double backAngle = Math.atan2(back.getY(), back.getX());

        for (double lx : sides) {
            double wx = cx + lx * cos - ny * sin;
            double wy = cy + lx * sin + ny * cos;
            double spread = (Math.random() - 0.5) * 0.36;
            double a = backAngle + spread;
            double sp = 1.8 + Math.random() * 2.2;
            Vector2D pVel = new Vector2D(Math.cos(a) * sp, Math.sin(a) * sp);
            Color c = (Math.random() < 0.32) ? Color.WHITE : ((Math.random() < 0.65) ? accent : accent.brighter());
            gameState.addExhaustParticle(new Vector2D(wx, wy), pVel, c);
        }
    }

    @Override
    public void destroy() {
        if (dead) {
            return;
        }
        SoundManager.thruster.stop();
        SoundManager.playerHit.play();
        gameState.onPlayerHit(getCenter(), shipStyle.getAccentColor());
        gameState.loseLife();
        if (gameState.getLives() <= 0) {
            super.destroy();
            return;
        }
        spawning = true;
        spawningTimer.run(Constants.SPAWN_INVULN_MS);
        respawn();
    }

    private void respawn() {
        angle = 0;
        velocity = new Vector2D();
        acceleration = new Vector2D();
        direction = new Vector2D(0, -1);
        accelerating = false;
        thrustVisual = 0.0;
        dashFrames = 0;
        afterimages.clear();
        position = new Vector2D(
            Constants.WIDTH / 2 - width / 2,
            Constants.HEIGHT / 2 - height / 2
        );
    }

    @Override
    public void draw(Graphics g) {
        Graphics2D g2d = (Graphics2D) g;

        if (!afterimages.isEmpty()) {
            Composite prevComp = g2d.getComposite();
            AffineTransform prevTx = g2d.getTransform();
            for (int i = 0; i < afterimages.size(); i++) {
                Afterimage ai = afterimages.get(i);
                float alpha = Math.max(0.05f, 0.50f * ((float) ai.life / ai.maxLife));
                g2d.setComposite(AlphaComposite.getInstance(AlphaComposite.SRC_OVER, alpha));
                g2d.setTransform(prevTx);
                g2d.translate(ai.cx, ai.cy);
                g2d.rotate(ai.angle);
                g2d.drawImage(texture, -width / 2, -height / 2, width, height, null);
            }
            g2d.setTransform(prevTx);
            g2d.setComposite(prevComp);
        }

        if (!visible) {
            return;
        }

        int[] dxOffsets = { -Constants.WIDTH, 0, Constants.WIDTH };
        int[] dyOffsets = { -Constants.HEIGHT, 0, Constants.HEIGHT };
        double pad = 42.0;
        for (int dx : dxOffsets) {
            double rx = position.getX() + dx;
            if (rx + width + pad < 0 || rx - pad > Constants.WIDTH) continue;
            for (int dy : dyOffsets) {
                double ry = position.getY() + dy;
                if (ry + height + pad < 0 || ry - pad > Constants.HEIGHT) continue;
                drawShipAt(g2d, rx + width / 2.0, ry + height / 2.0);
            }
        }
    }

    private void drawShipAt(Graphics2D g2d, double cx, double cy) {
        AffineTransform prev = g2d.getTransform();
        g2d.translate(cx, cy);
        g2d.rotate(angle);

        double nozzleX = shipStyle.getNozzleOffsetX();
        double nozzleY = height / 2.0 - 4.0;
        double speedBoost = Math.min(0.45, velocity.getMagnitude() / maxSpeed * 0.45);
        double power = Math.max(0.18, thrustVisual + (accelerating ? speedBoost : 0.0));
        drawThrusterPlume(g2d, -nozzleX, nozzleY, power, accelerating);
        drawThrusterPlume(g2d, nozzleX, nozzleY, power, accelerating);

        Object prevInterp = g2d.getRenderingHint(RenderingHints.KEY_INTERPOLATION);
        g2d.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g2d.drawImage(texture, -width / 2, -height / 2, width, height, null);
        g2d.setRenderingHint(
            RenderingHints.KEY_INTERPOLATION,
            prevInterp != null ? prevInterp : RenderingHints.VALUE_INTERPOLATION_BILINEAR
        );

        g2d.setTransform(prev);

        if (shieldFrames > 0) {
            if (shieldFrames > 120 || (flameTick / 4 + shieldFrames / 5) % 2 == 0) {
                drawShieldBubble(g2d, cx, cy);
            }
        }
    }

    private void drawThrusterPlume(Graphics2D g2d, double nx, double ny, double power, boolean active) {
        double flicker = 0.85 + 0.30 * Math.sin(flameTick * 1.15 + nx * 1.7);
        double len = (active ? 26.0 : 12.0) * power * flicker + (active ? Math.random() * 6.0 : 0.0);
        double wOuter = (active ? 5.2 : 3.2) * Math.min(1.15, power);

        int haloR = (int) Math.max(7.0, len * 0.9);
        BufferedImage glowSprite = active ? thrusterGlowActive : thrusterGlowIdle;
        if (glowSprite != null) {
            g2d.drawImage(glowSprite, (int) (nx - haloR), (int) (ny + len * 0.32 - haloR), haloR * 2, haloR * 2, null);
        }

        outerPlume.reset();
        outerPlume.moveTo(nx - wOuter, ny);
        outerPlume.quadTo(nx - wOuter * 0.65, ny + len * 0.55, nx, ny + len);
        outerPlume.quadTo(nx + wOuter * 0.65, ny + len * 0.55, nx + wOuter, ny);
        outerPlume.closePath();
        g2d.setColor(active ? plumeOuterActive : plumeOuterIdle);
        g2d.fill(outerPlume);

        double coreLen = len * 0.62;
        double wCore = wOuter * 0.54;
        innerPlume.reset();
        innerPlume.moveTo(nx - wCore, ny);
        innerPlume.quadTo(nx - wCore * 0.5, ny + coreLen * 0.55, nx, ny + coreLen);
        innerPlume.quadTo(nx + wCore * 0.5, ny + coreLen * 0.55, nx + wCore, ny);
        innerPlume.closePath();
        g2d.setColor(active ? plumeInnerActive : plumeInnerIdle);
        g2d.fill(innerPlume);
    }

    private void drawShieldBubble(Graphics2D g2d, double cx, double cy) {
        BufferedImage bubble = Assets.shieldBubbleSprite;
        if (bubble != null) {
            g2d.drawImage(bubble, (int) (cx - bubble.getWidth() / 2.0), (int) (cy - bubble.getHeight() / 2.0), null);
        }
    }

    private static double wrapAngle(double a) {
        while (a > Math.PI) a -= Math.PI * 2.0;
        while (a < -Math.PI) a += Math.PI * 2.0;
        return a;
    }

    public boolean isSpawning() { return spawning; }
    public Vector2D getVelocity() { return velocity; }
    public ShipStyle getShipStyle() { return shipStyle; }
}
