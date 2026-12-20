package GameObjects;

import java.awt.Graphics;
import java.awt.Graphics2D;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import math.Vector2D;
import states.GameState;

public class Asteroid extends MovingObject {
    private final Size size;
    private final double spinSpeed;

    public Asteroid(Vector2D position, Vector2D velocity, double maxSpeed, BufferedImage texture, GameState gameState, Size size) {
        super(position, velocity, maxSpeed, texture, gameState);
        this.size = size;
        this.velocity = velocity.scale(maxSpeed);
        this.angle = Math.random() * Math.PI * 2;
        this.spinSpeed = computeSpinSpeed(size);
    }

    private static double computeSpinSpeed(Size size) {
        double min, max;
        if (size == Size.BIG) {
            min = 0.010; max = 0.025;
        } else if (size == Size.MED) {
            min = 0.022; max = 0.046;
        } else if (size == Size.SMALL) {
            min = 0.040; max = 0.072;
        } else {
            min = 0.060; max = 0.105;
        }
        double dir = Math.random() < 0.5 ? -1.0 : 1.0;
        return dir * (min + Math.random() * (max - min));
    }

    @Override
    public void destroy() {
        if (dead) {
            return;
        }
        super.destroy();
        int points = getPointsForSize();
        gameState.divideAsteroid(this);
        gameState.onAsteroidDestroyed(getCenter(), size, points);
    }

    private int getPointsForSize() {
        if (size == null) {
            return Constants.ASTEROID_BASE_SCORE;
        }
        switch (size) {
            case BIG:
                return Constants.ASTEROID_BASE_SCORE;
            case MED:
                return Constants.ASTEROID_BASE_SCORE * 2;
            case SMALL:
                return Constants.ASTEROID_BASE_SCORE * 3;
            case TINY:
                return Constants.ASTEROID_BASE_SCORE * 4;
            default:
                return Constants.ASTEROID_BASE_SCORE;
        }
    }

    @Override
    public void update() {
        position = position.add(velocity);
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
        angle += spinSpeed;
    }

    @Override
    public void draw(Graphics g) {
        Graphics2D g2d = (Graphics2D) g;
        int[] dxOffsets = { -Constants.WIDTH, 0, Constants.WIDTH };
        int[] dyOffsets = { -Constants.HEIGHT, 0, Constants.HEIGHT };
        for (int dx : dxOffsets) {
            double rx = position.getX() + dx;
            if (rx + width < 0 || rx > Constants.WIDTH) continue;
            for (int dy : dyOffsets) {
                double ry = position.getY() + dy;
                if (ry + height < 0 || ry > Constants.HEIGHT) continue;
                at = AffineTransform.getTranslateInstance(rx, ry);
                at.rotate(angle, width / 2.0, height / 2.0);
                g2d.drawImage(texture, at, null);
            }
        }
    }

    public Size getSize() {
        return size;
    }

    public double getSpinSpeed() {
        return spinSpeed;
    }
}
