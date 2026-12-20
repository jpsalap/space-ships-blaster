package GameObjects;

import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import math.Vector2D;
import states.GameState;

public abstract class MovingObject extends GameObject {

    protected Vector2D velocity;
    protected AffineTransform at;
    protected double angle;
    protected double maxSpeed;
    protected int width;
    protected int height;
    protected GameState gameState;
    protected boolean dead = false;

    public MovingObject(Vector2D position, Vector2D velocity, double maxSpeed, BufferedImage texture, GameState gameState) {
        super(position, texture);
        this.velocity = velocity;
        this.maxSpeed = maxSpeed;
        this.gameState = gameState;
        this.width = texture.getWidth();
        this.height = texture.getHeight();
        this.angle = 0;
    }

    public double getCollisionRadius() {
        return Math.min(width, height) * 0.46;
    }

    public void destroy() {
        dead = true;
    }

    public boolean isDead() {
        return dead;
    }

    public double getCenterX() {
        return position.getX() + width * 0.5;
    }

    public double getCenterY() {
        return position.getY() + height * 0.5;
    }

    public Vector2D getCenter() {
        return new Vector2D(position.getX() + width / 2.0, position.getY() + height / 2.0);
    }
}
