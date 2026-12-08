import { CONSTANTS } from './constants.js';

export class Animacion {
    constructor(frames, velocidadMs, center) {
        this.frames = frames;
        this.velocidad = velocidadMs;
        this.center = center;
        this.index = 0;
        this.running = true;
        this.tiempo = 0;
    }

    update() {
        if (!this.running) return;
        this.tiempo += CONSTANTS.FRAME_MS;
        while (this.tiempo >= this.velocidad && this.running) {
            this.tiempo -= this.velocidad;
            this.index++;
            if (this.index >= this.frames.length) {
                this.index = this.frames.length - 1;
                this.running = false;
            }
        }
    }

    isRunning() {
        return this.running;
    }

    draw(ctx) {
        const frame = this.frames[this.index];
        if (!frame) return;
        const x = Math.floor(this.center.x - frame.width / 2);
        const y = Math.floor(this.center.y - frame.height / 2);
        ctx.drawImage(frame, x, y);
    }
}
