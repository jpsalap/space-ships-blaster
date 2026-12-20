import { CONSTANTS } from './constants.js';

export class FrameTimer {
    constructor() {
        this.elapsedMs = 0;
        this.durationMs = 0;
        this.running = false;
    }

    run(durationMs) {
        this.running = true;
        this.durationMs = durationMs;
        this.elapsedMs = 0;
    }

    update() {
        if (this.running) {
            this.elapsedMs += CONSTANTS.FRAME_MS;
            if (this.elapsedMs >= this.durationMs) {
                this.running = false;
                this.elapsedMs = 0;
            }
        }
    }

    isRunning() {
        return this.running;
    }
}
