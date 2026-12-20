package GameObjects;

import graphics.Assets;
import java.awt.Graphics;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import main.SoundManager;
import math.Vector2D;
import states.GameState;

public class Ufo extends MovingObject {
    private final double baseY;
    private double wavePhase;
    private final double waveAmplitude;
    private final double waveFreq;
    private int fireTimer;
    private final int fireInterval;
    private final int waveNumber;

    public Ufo(boolean fromLeft, double y, int waveNumber, GameState gameState) {
        super(
            new Vector2D(fromLeft ? -Assets.ufo.getWidth() : Constants.WIDTH, y),
            new Vector2D(fromLeft ? 1 : -1, 0),
            2.2 + Math.min(1.8, (waveNumber - 3) * 0.22),
            Assets.ufo,
            gameState
        );
        this.baseY = y;
        this.wavePhase = Math.random() * Math.PI * 2;
        this.waveAmplitude = 32 + Math.random() * 28;
        this.waveFreq = 0.04 + Math.random() * 0.025;
        this.waveNumber = waveNumber;
        this.fireInterval = Math.max(42, 96 - (waveNumber - 3) * 9);
        this.fireTimer = 40 + (int) (Math.random() * 30);
        this.velocity = this.velocity.scale(this.maxSpeed);
    }

    @Override
    public void update() {
        wavePhase += waveFreq;
        position.setX(position.getX() + velocity.getX());
        double ny = baseY + Math.sin(wavePhase) * waveAmplitude;
        ny = Math.max(55, Math.min(Constants.HEIGHT - height - 45, ny));
        position.setY(ny);

        if (velocity.getX() > 0 && position.getX() > Constants.WIDTH + 20) {
            super.destroy();
            return;
        }
        if (velocity.getX() < 0 && position.getX() < -width - 20) {
            super.destroy();
            return;
        }

        fireTimer--;
        if (fireTimer <= 0 && !gameState.isGameOver()) {
            fireAtPlayer();
            fireTimer = fireInterval;
        }
    }

    private void fireAtPlayer() {
        Player target = gameState.getPlayer();
        if (target == null || target.isDead()) {
            return;
        }
        Vector2D toPlayer = target.getCenter().subtract(getCenter());
        double aimAngle = Math.atan2(toPlayer.getY(), toPlayer.getX());
        double spread = Math.max(0.04, 0.22 - (waveNumber - 3) * 0.035);
        aimAngle += (Math.random() * 2 - 1) * spread;
        Vector2D dir = new Vector2D(Math.cos(aimAngle), Math.sin(aimAngle));
        double boltSpeed = 6.8 + Math.min(3.2, (waveNumber - 3) * 0.4);
        gameState.getMovingObjects().add(new Laser(
            getCenter().add(dir.scale(width * 0.45)),
            dir,
            boltSpeed,
            aimAngle + Math.PI / 2,
            Assets.redLaser,
            gameState,
            true
        ));
        SoundManager.ufoLaser.play();
    }

    @Override
    public void destroy() {
        if (dead) {
            return;
        }
        super.destroy();
        gameState.onUfoDestroyed(getCenter());
    }

    @Override
    public void draw(Graphics g) {
        Graphics2D g2d = (Graphics2D) g;
        g2d.drawImage(texture, (int) position.getX(), (int) position.getY(), null);
    }

    public BufferedImage getTexture() {
        return texture;
    }
}
