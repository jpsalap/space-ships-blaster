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

    scale(valor) {
        return new Vector2D(this.x * valor, this.y * valor);
    }

    getMagni() {
        return Math.hypot(this.x, this.y);
    }

    limitev(valor) {
        if (this.getMagni() > valor) {
            return this.normalizar().scale(valor);
        }
        return this;
    }

    normalizar() {
        const magni = this.getMagni();
        if (magni === 0) {
            return new Vector2D(0, 0);
        }
        return new Vector2D(this.x / magni, this.y / magni);
    }

    setDireccion(angle) {
        const magni = this.getMagni();
        return new Vector2D(Math.cos(angle) * magni, Math.sin(angle) * magni);
    }
}
