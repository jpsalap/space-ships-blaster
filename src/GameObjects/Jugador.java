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
import main.Sonidos;
import math.Vector2D;
import states.Estado_juego;

public class Jugador extends Moving_obj {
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

    private Vector2D direccion;
    private Vector2D aceleracion;
    private boolean acelerando = false;
    private Crono firerate;
    private boolean spawning, visible;
    private Crono spawningTime, titilar;
    private ShipStyle shipStyle;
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

    public Jugador(Vector2D posicion, Vector2D velocidad, double maxV, BufferedImage textura, Estado_juego gameState) {
        this(posicion, velocidad, maxV, textura, gameState, ShipStyle.BLUE);
    }

    public Jugador(Vector2D posicion, Vector2D velocidad, double maxV, BufferedImage textura, Estado_juego gameState, ShipStyle shipStyle) {
        this(posicion, velocidad, maxV, textura, gameState, shipStyle, ControlScheme.CLASSIC);
    }

    public Jugador(Vector2D posicion, Vector2D velocidad, double maxV, BufferedImage textura, Estado_juego gameState, ShipStyle shipStyle, ControlScheme controlScheme) {
        super(posicion, velocidad, shipStyle != null ? shipStyle.getMaxSpeed() : maxV, textura, gameState);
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
        direccion = new Vector2D(0, -1);
        aceleracion = new Vector2D();
        firerate = new Crono();
        spawningTime = new Crono();
        titilar = new Crono();
        visible = true;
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

        // Update fading dash afterimages
        for (int i = afterimages.size() - 1; i >= 0; i--) {
            Afterimage ai = afterimages.get(i);
            ai.life--;
            if (ai.life <= 0) {
                afterimages.remove(i);
            }
        }

        if (!spawningTime.isRunning()) {
            spawning = false;
            visible = true;
        }
        if (spawning) {
            if (!titilar.isRunning()) {
                titilar.run(Constantes.titilar);
                visible = !visible;
            }
        }

        // Determine movement / aiming according to the selected control scheme
        boolean thrustInput = false;
        Vector2D thrustDir = direccion;
        Vector2D dashTargetDir = direccion;
        boolean shootInput = Keyboard.shoot || Keyboard.shootPressed;
        boolean dashInput = Keyboard.dashPressed;

        if (controlScheme == ControlScheme.CLASSIC) {
            if (Keyboard.right) {
                angulo += shipStyle.getTurnSpeed();
            }
            if (Keyboard.left) {
                angulo -= shipStyle.getTurnSpeed();
            }
            direccion = direccion.setDireccion(angulo - Math.PI / 2);
            thrustInput = Keyboard.up;
            thrustDir = direccion;
            dashTargetDir = direccion;
        } else if (controlScheme == ControlScheme.DIRECT) {
            double ix = (Keyboard.right ? 1.0 : 0.0) - (Keyboard.left ? 1.0 : 0.0);
            double iy = (Keyboard.down ? 1.0 : 0.0) - (Keyboard.up ? 1.0 : 0.0);
            if (ix != 0.0 || iy != 0.0) {
                Vector2D moveDir = new Vector2D(ix, iy).normalizar();
                double targetAngle = Math.atan2(moveDir.getY(), moveDir.getX()) + Math.PI / 2.0;
                double diff = wrapAngle(targetAngle - angulo);
                double maxStep = shipStyle.getTurnSpeed() * 2.4;
                if (Math.abs(diff) <= maxStep) {
                    angulo = targetAngle;
                } else {
                    angulo += Math.signum(diff) * maxStep;
                }
                thrustInput = true;
                thrustDir = moveDir;
                dashTargetDir = moveDir;
            }
            direccion = direccion.setDireccion(angulo - Math.PI / 2);
            if (!thrustInput) {
                dashTargetDir = direccion;
            }
        } else {
            // MOUSE_AIM: aim continuously at cursor, fly freely in 8 directions
            Vector2D center = getCenter();
            double dx = MouseInput.x - center.getX();
            double dy = MouseInput.y - center.getY();
            if (dx * dx + dy * dy > 16.0) {
                angulo = Math.atan2(dy, dx) + Math.PI / 2.0;
            }
            direccion = direccion.setDireccion(angulo - Math.PI / 2);

            double ix = (Keyboard.right ? 1.0 : 0.0) - (Keyboard.left ? 1.0 : 0.0);
            double iy = (Keyboard.down ? 1.0 : 0.0) - (Keyboard.up ? 1.0 : 0.0);
            if (ix != 0.0 || iy != 0.0) {
                Vector2D moveDir = new Vector2D(ix, iy).normalizar();
                thrustInput = true;
                thrustDir = moveDir;
                dashTargetDir = moveDir;
            } else {
                dashTargetDir = direccion;
            }
            shootInput = Keyboard.shoot || Keyboard.shootPressed || MouseInput.leftDown || MouseInput.leftPressed;
            dashInput = Keyboard.dashPressed || MouseInput.rightPressed;
        }

        // Trigger Warp Dash
        if (dashInput && dashCooldown <= 0 && dashFrames <= 0 && !spawning) {
            dashFrames = DASH_DURATION;
            dashCooldown = DASH_COOLDOWN;
            dashDir = new Vector2D(dashTargetDir.getX(), dashTargetDir.getY());
            Sonidos.dash.play();
            gameState.onPlayerDash(getCenter(), dashDir, shipStyle.getAccentColor());
        }

        // Fire single or triple-spread laser
        if (shootInput && !firerate.isRunning() && !spawning) {
            int cooldown = shipStyle.getFireCooldownMs();
            if (rapidFireFrames > 0) {
                cooldown = Math.max(45, cooldown / 2);
            }
            if (spreadShotFrames > 0) {
                double[] offsets = { -0.16, 0.0, 0.16 };
                for (double off : offsets) {
                    double a = angulo + off;
                    Vector2D d = new Vector2D(Math.cos(a - Math.PI / 2), Math.sin(a - Math.PI / 2));
                    gameState.getMoving_obj().add(0, new Laser(
                        getCenter().add(d.scale(height * 0.52)),
                        d,
                        Constantes.vlaser,
                        a,
                        shipStyle.getLaserTexture(),
                        gameState,
                        false
                    ));
                }
            } else {
                gameState.getMoving_obj().add(0, new Laser(
                    getCenter().add(direccion.scale(height * 0.52)),
                    direccion,
                    Constantes.vlaser,
                    angulo,
                    shipStyle.getLaserTexture(),
                    gameState,
                    false
                ));
            }
            firerate.run(cooldown);
            Sonidos.Disparo.play();
        }

        double shipAcc = shipStyle.getAcceleration();
        if (dashFrames > 0) {
            dashFrames--;
            double cx = posicion.getX() + width / 2.0;
            double cy = posicion.getY() + height / 2.0;
            afterimages.add(new Afterimage(cx, cy, angulo, 14));
            velocidad = dashDir.scale(15.5);
            acelerando = true;
            thrustVisual = 1.3;
            emitExhaustParticles();
            if (dashFrames == 0) {
                velocidad = dashDir.scale(maxV * 0.85);
            }
            Sonidos.propulsor.updateLoopFade(false);
        } else if (thrustInput) {
            aceleracion = thrustDir.scale(shipAcc);
            acelerando = true;
            thrustVisual = Math.min(1.0, thrustVisual + 0.28);
            emitExhaustParticles();
            velocidad = velocidad.add(aceleracion);
            velocidad = velocidad.limitev(maxV);
            Sonidos.propulsor.updateLoopFade(true);
        } else {
            double decel = shipAcc * 0.48;
            if (velocidad.getMagni() > decel) {
                aceleracion = (velocidad.scale(-1).normalizar()).scale(decel);
            } else {
                velocidad = new Vector2D();
                aceleracion = new Vector2D();
            }
            acelerando = false;
            thrustVisual = Math.max(0.0, thrustVisual - 0.16);
            velocidad = velocidad.add(aceleracion);
            velocidad = velocidad.limitev(maxV);
            Sonidos.propulsor.updateLoopFade(false);
        }

        posicion = posicion.add(velocidad);

        // Seamless center-based wrap-around (paired with ghost rendering in draw)
        double cx = posicion.getX() + width / 2.0;
        double cy = posicion.getY() + height / 2.0;
        if (cx >= Constantes.WIDTH) {
            posicion.setX(posicion.getX() - Constantes.WIDTH);
        } else if (cx < 0) {
            posicion.setX(posicion.getX() + Constantes.WIDTH);
        }
        if (cy >= Constantes.HEIGHT) {
            posicion.setY(posicion.getY() - Constantes.HEIGHT);
        } else if (cy < 0) {
            posicion.setY(posicion.getY() + Constantes.HEIGHT);
        }

        firerate.update();
        spawningTime.update();
        titilar.update();
        collidesWith();
    }

    private void emitExhaustParticles() {
        double cx = posicion.getX() + width / 2.0;
        double cy = posicion.getY() + height / 2.0;
        double cos = Math.cos(angulo);
        double sin = Math.sin(angulo);
        double nx = shipStyle.getNozzleOffsetX();
        double ny = height / 2.0 - 2.0;
        double[] sides = { -nx, nx };
        Color accent = shipStyle.getAccentColor();
        Vector2D back = direccion.scale(-1);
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
        Sonidos.propulsor.stop();
        Sonidos.playerHit.play();
        gameState.onPlayerHit(getCenter(), shipStyle.getAccentColor());
        gameState.restarvida();
        if (gameState.getLives() <= 0) {
            super.destroy();
            return;
        }
        spawning = true;
        spawningTime.run(Constantes.spawing_t);
        restablecer();
    }

    private void restablecer() {
        angulo = 0;
        velocidad = new Vector2D();
        aceleracion = new Vector2D();
        direccion = new Vector2D(0, -1);
        acelerando = false;
        thrustVisual = 0.0;
        dashFrames = 0;
        afterimages.clear();
        posicion = new Vector2D(
            Constantes.WIDTH / 2 - width / 2,
            Constantes.HEIGHT / 2 - height / 2
        );
    }

    @Override
    public void draw(Graphics g) {
        Graphics2D G2D = (Graphics2D) g;

        // Draw dash afterimages behind the ship (full HD texture with fast bilinear interpolation)
        if (!afterimages.isEmpty()) {
            Composite prevComp = G2D.getComposite();
            AffineTransform prevTx = G2D.getTransform();
            for (int i = 0; i < afterimages.size(); i++) {
                Afterimage ai = afterimages.get(i);
                float alpha = Math.max(0.05f, 0.50f * ((float) ai.life / ai.maxLife));
                G2D.setComposite(AlphaComposite.getInstance(AlphaComposite.SRC_OVER, alpha));
                G2D.setTransform(prevTx);
                G2D.translate(ai.cx, ai.cy);
                G2D.rotate(ai.angle);
                G2D.drawImage(textura, -width / 2, -height / 2, width, height, null);
            }
            G2D.setTransform(prevTx);
            G2D.setComposite(prevComp);
        }

        if (!visible) {
            return;
        }

        // Seamless edge ghost-wrapping: render ship at any border offset intersecting the viewport
        int[] dxOffsets = { -Constantes.WIDTH, 0, Constantes.WIDTH };
        int[] dyOffsets = { -Constantes.HEIGHT, 0, Constantes.HEIGHT };
        double pad = 42.0;
        for (int dx : dxOffsets) {
            double rx = posicion.getX() + dx;
            if (rx + width + pad < 0 || rx - pad > Constantes.WIDTH) continue;
            for (int dy : dyOffsets) {
                double ry = posicion.getY() + dy;
                if (ry + height + pad < 0 || ry - pad > Constantes.HEIGHT) continue;
                drawShipAt(G2D, rx + width / 2.0, ry + height / 2.0);
            }
        }
    }

    private void drawShipAt(Graphics2D G2D, double cx, double cy) {
        AffineTransform prev = G2D.getTransform();
        G2D.translate(cx, cy);
        G2D.rotate(angulo);

        // Dynamic glowing plasma thruster jets behind engine nozzles (with subtle idle pilot glow)
        double nozzleX = shipStyle.getNozzleOffsetX();
        double nozzleY = height / 2.0 - 4.0;
        double speedBoost = Math.min(0.45, velocidad.getMagni() / maxV * 0.45);
        double power = Math.max(0.18, thrustVisual + (acelerando ? speedBoost : 0.0));
        drawThrusterPlume(G2D, -nozzleX, nozzleY, power, acelerando);
        drawThrusterPlume(G2D, nozzleX, nozzleY, power, acelerando);

        // Draw full 96x96 HD ship crisp on both 1x and Retina displays, restoring hint immediately so other sprites stay fast
        Object prevInterp = G2D.getRenderingHint(RenderingHints.KEY_INTERPOLATION);
        G2D.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        G2D.drawImage(textura, -width / 2, -height / 2, width, height, null);
        G2D.setRenderingHint(
            RenderingHints.KEY_INTERPOLATION,
            prevInterp != null ? prevInterp : RenderingHints.VALUE_INTERPOLATION_BILINEAR
        );

        G2D.setTransform(prev);

        // Pre-rendered energy shield bubble when active
        if (shieldFrames > 0) {
            if (shieldFrames > 120 || (flameTick / 4 + shieldFrames / 5) % 2 == 0) {
                drawShieldBubble(G2D, cx, cy);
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
    public Vector2D getVelocidad() { return velocidad; }
    public ShipStyle getShipStyle() { return shipStyle; }
}
