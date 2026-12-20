package GameObjects;

import graphics.Assets;
import java.awt.Graphics;
import java.awt.Graphics2D;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import math.Vector2D;
import states.GameState;

public class Laser extends MovingObject {
    private final boolean fromEnemy;

    public Laser(Vector2D position, Vector2D velocity, double maxSpeed, double angle, BufferedImage texture, GameState gameState) {
        this(position, velocity, maxSpeed, angle, texture, gameState, false);
    }

    public Laser(Vector2D position, Vector2D velocity, double maxSpeed, double angle, BufferedImage texture, GameState gameState, boolean fromEnemy) {
        super(position, velocity, maxSpeed, texture, gameState);
        this.angle = angle;
        this.velocity = velocity.scale(maxSpeed);
        this.fromEnemy = fromEnemy;
    }

    public boolean isFromEnemy() {
        return fromEnemy;
    }

    @Override
    public double getCollisionRadius() {
        return fromEnemy ? 7.0 : super.getCollisionRadius();
    }

    @Override
    public void update() {
        if (gameState.isGameOver() || gameState.getLives() <= 0) {
            destroy();
            return;
        }
        position = position.add(velocity);
        if (position.getX() < -20 || position.getX() > Constants.WIDTH + 20 || position.getY() < -20 || position.getY() > Constants.HEIGHT + 20) {
            destroy();
        }
    }

    @Override
    public void draw(Graphics g) {
        Graphics2D g2d = (Graphics2D) g;
        if (fromEnemy) {
            BufferedImage orb = Assets.enemyPlasmaOrb;
            if (orb != null) {
                g2d.drawImage(orb, (int) (position.getX() - orb.getWidth() / 2.0), (int) (position.getY() - orb.getHeight() / 2.0), null);
            }
            return;
        }
        at = AffineTransform.getTranslateInstance(position.getX() - width / 2, position.getY() - height / 2);
        at.rotate(angle, width / 2, height / 2);
        g2d.drawImage(texture, at, null);
    }

    @Override
    public Vector2D getCenter() {
        return new Vector2D(position.getX(), position.getY());
    }

    @Override
    public double getCenterX() {
        return position.getX();
    }

    @Override
    public double getCenterY() {
        return position.getY();
    }
}
