import { CONSTANTS } from './constants.js';

export class Animation {
    constructor(frames, frameDurationMs, center) {
        this.frames = frames;
        this.frameDurationMs = frameDurationMs;
        this.center = center;
        this.index = 0;
        this.running = true;
        this.elapsedMs = 0;
    }

    update() {
        if (!this.running) return;
        this.elapsedMs += CONSTANTS.FRAME_MS;
        while (this.elapsedMs >= this.frameDurationMs && this.running) {
            this.elapsedMs -= this.frameDurationMs;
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
