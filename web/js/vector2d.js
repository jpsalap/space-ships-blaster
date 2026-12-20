export class Vector2D {
    constructor(x = 0, y = 0) {
        this.x = x;
        this.y = y;
    }

    add(v) {
        return new Vector2D(this.x + v.x, this.y + v.y);
    }

    subtract(v) {
        return new Vector2D(this.x - v.x, this.y - v.y);
    }

    scale(factor) {
        return new Vector2D(this.x * factor, this.y * factor);
    }

    getMagnitude() {
        return Math.hypot(this.x, this.y);
    }

    limit(maxMagnitude) {
        if (this.getMagnitude() > maxMagnitude) {
            return this.normalize().scale(maxMagnitude);
        }
        return this;
    }

    normalize() {
        const mag = this.getMagnitude();
        if (mag === 0) {
            return new Vector2D(0, 0);
        }
        return new Vector2D(this.x / mag, this.y / mag);
    }

    setDirection(angle) {
        const mag = this.getMagnitude();
        return new Vector2D(Math.cos(angle) * mag, Math.sin(angle) * mag);
    }
}
