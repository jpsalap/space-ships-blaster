const SOUND_SPECS = [
    { key: 'disparo', path: 'assets/sounds/disparo.mp3', gainDb: -4.0 },
    { key: 'propulsor', path: 'assets/sounds/propulsor.mp3', gainDb: -9.5, loop: true },
    { key: 'explosion', path: 'assets/sounds/explosion.mp3', gainDb: -3.0 },
    { key: 'playerHit', path: 'assets/sounds/player_hit.mp3', gainDb: -2.0 },
    { key: 'wave', path: 'assets/sounds/wave.mp3', gainDb: -4.0 },
    { key: 'gameOver', path: 'assets/sounds/gameover.mp3', gainDb: -3.0 },
    { key: 'ufoLaser', path: 'assets/sounds/ufo_laser.mp3', gainDb: -3.5 },
    { key: 'ufoEnter', path: 'assets/sounds/ufo_enter.mp3', gainDb: -4.5 },
    { key: 'dash', path: 'assets/sounds/dash.mp3', gainDb: -4.5 },
    { key: 'powerUp', path: 'assets/sounds/powerup.mp3', gainDb: -3.0 },
    { key: 'extraLife', path: 'assets/sounds/extralife.mp3', gainDb: -2.5 },
    { key: 'espacio', path: 'assets/sounds/espacio.mp3', gainDb: -5.5, loop: true }
];

function dbToLinear(db) {
    return Math.pow(10, db / 20);
}

class SoundController {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.rawBytes = new Map();
        this.buffers = new Map();
        this.gains = new Map();
        this.muted = false;
        this.unlocked = false;
        this.decoded = false;
        this.decodePromise = null;
        this.unlockPromise = null;
        this.wantAmbient = false;

        this.ambientSource = null;
        this.ambientGain = null;

        this.thrusterSource = null;
        this.thrusterGain = null;
        this.thrusterFade = 0;

        this.onStateChange = null;
    }

    async preload(onProgress) {
        let done = 0;
        const total = SOUND_SPECS.length;
        await Promise.all(
            SOUND_SPECS.map(async (spec) => {
                this.gains.set(spec.key, dbToLinear(spec.gainDb));
                try {
                    const res = await fetch(spec.path);
                    if (res.ok) {
                        const arr = await res.arrayBuffer();
                        this.rawBytes.set(spec.key, arr);
                    }
                } catch {
                    // Gracefully allow silent fallback if offline/missing
                } finally {
                    done++;
                    if (onProgress) onProgress(done, total);
                }
            })
        );
    }

    ensureContext() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return null;
            this.ctx = new AudioCtx();
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = this.muted ? 0 : 1;
            this.masterGain.connect(this.ctx.destination);
        }
        return this.ctx;
    }

    decodeAllIfNeeded() {
        if (!this.ctx || this.decoded) return Promise.resolve();
        if (this.decodePromise) return this.decodePromise;

        const jobs = [];
        for (const [key, raw] of this.rawBytes.entries()) {
            if (!this.buffers.has(key)) {
                const copy = raw.slice(0);
                jobs.push(
                    this.ctx
                        .decodeAudioData(copy)
                        .then((buf) => {
                            this.buffers.set(key, buf);
                        })
                        .catch(() => {})
                );
            }
        }
        this.decodePromise = Promise.all(jobs).then(() => {
            this.decoded = true;
            this.decodePromise = null;
        });
        return this.decodePromise;
    }

    unlock() {
        if (this.isUnlocked() && this.decoded) {
            if (this.wantAmbient && !this.muted && !this.ambientSource) {
                this.startAmbient();
            }
            return Promise.resolve();
        }
        if (this.unlockPromise) return this.unlockPromise;

        this.unlockPromise = (async () => {
            try {
                const ctx = this.ensureContext();
                if (!ctx) return;
                if (ctx.state === 'suspended') {
                    try {
                        await ctx.resume();
                    } catch {
                        return;
                    }
                }
                if (ctx.state !== 'running') return;

                const wasUnlocked = this.unlocked;
                this.unlocked = true;
                await this.decodeAllIfNeeded();

                if (this.wantAmbient && !this.muted) {
                    this.startAmbient();
                }
                if (!wasUnlocked && this.onStateChange) {
                    this.onStateChange();
                }
            } finally {
                this.unlockPromise = null;
            }
        })();

        return this.unlockPromise;
    }

    isUnlocked() {
        return this.unlocked && this.ctx && this.ctx.state === 'running';
    }

    isMuted() {
        return this.muted;
    }

    toggleMute() {
        this.muted = !this.muted;
        if (this.masterGain && this.ctx) {
            this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.02);
        }
        if (this.muted) {
            this.stopThruster();
        } else {
            this.unlock().then(() => {
                if (!this.muted && this.wantAmbient) {
                    this.startAmbient();
                }
            });
        }
        if (this.onStateChange) this.onStateChange();
    }

    play(key) {
        if (this.muted || !this.isUnlocked()) return;
        const buf = this.buffers.get(key);
        if (!buf) return;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const g = this.ctx.createGain();
        g.gain.value = this.gains.get(key) ?? 0.6;
        src.connect(g);
        g.connect(this.masterGain);
        src.start(0);
    }

    loopAmbient() {
        this.wantAmbient = true;
        if (!this.muted && this.isUnlocked()) {
            this.startAmbient();
        }
    }

    startAmbient() {
        if (this.ambientSource || this.muted || !this.isUnlocked()) return;
        const buf = this.buffers.get('espacio');
        if (!buf) return;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const g = this.ctx.createGain();
        const target = this.gains.get('espacio') ?? 0.53;
        g.gain.setValueAtTime(0.001, this.ctx.currentTime);
        g.gain.linearRampToValueAtTime(target, this.ctx.currentTime + 0.6);
        src.connect(g);
        g.connect(this.masterGain);
        src.start(0);
        this.ambientSource = src;
        this.ambientGain = g;
    }

    updateThrusterFade(active) {
        if (this.muted || !this.isUnlocked()) {
            this.stopThruster();
            return;
        }
        if (active) {
            this.thrusterFade = Math.min(1.0, this.thrusterFade + 0.14);
        } else {
            this.thrusterFade = Math.max(0.0, this.thrusterFade - 0.08);
        }

        if (this.thrusterFade > 0.01) {
            if (!this.thrusterSource) {
                const buf = this.buffers.get('propulsor');
                if (!buf) return;
                const src = this.ctx.createBufferSource();
                src.buffer = buf;
                src.loop = true;
                const g = this.ctx.createGain();
                g.gain.value = 0.0001;
                src.connect(g);
                g.connect(this.masterGain);
                src.start(0);
                this.thrusterSource = src;
                this.thrusterGain = g;
            }
            const base = this.gains.get('propulsor') ?? 0.33;
            this.thrusterGain.gain.setTargetAtTime(base * this.thrusterFade, this.ctx.currentTime, 0.015);
        } else {
            this.stopThruster();
        }
    }

    stopThruster() {
        this.thrusterFade = 0;
        if (this.thrusterSource) {
            const src = this.thrusterSource;
            const gain = this.thrusterGain;
            this.thrusterSource = null;
            this.thrusterGain = null;
            try {
                if (gain && this.ctx && this.ctx.state === 'running') {
                    const now = this.ctx.currentTime;
                    gain.gain.cancelScheduledValues(now);
                    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
                    gain.gain.linearRampToValueAtTime(0.0001, now + 0.02);
                    src.stop(now + 0.025);
                    src.onended = () => {
                        try {
                            src.disconnect();
                            gain.disconnect();
                        } catch {
                            // Already disconnected
                        }
                    };
                } else {
                    src.stop();
                    src.disconnect();
                }
            } catch {
                // Already stopped
            }
        }
    }
}

export const SoundManager = new SoundController();
