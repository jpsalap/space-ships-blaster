import { CONSTANTS } from './constants.js';

export class Crono {
    constructor() {
        this.delta = 0;
        this.time = 0;
        this.running = false;
    }

    run(timeMs) {
        this.running = true;
        this.time = timeMs;
        this.delta = 0;
    }

    update() {
        if (this.running) {
            this.delta += CONSTANTS.FRAME_MS;
            if (this.delta >= this.time) {
                this.running = false;
                this.delta = 0;
            }
        }
    }

    isRunning() {
        return this.running;
    }
}
