import { createRadialGlowSprite } from './assets.js';

const ALPHA_STEPS = 16;
const COLOR_LUT_CACHE = new Map();
const GLOW_SPRITE_CACHE = new Map();

function colorKey(c) {
    return `${c.r},${c.g},${c.b}`;
}

function getColorSteps(c) {
    const key = colorKey(c);
    let lut = COLOR_LUT_CACHE.get(key);
    if (!lut) {
        lut = [];
        for (let i = 0; i < ALPHA_STEPS; i++) {
            const a = Math.min(1, (i + 1) / ALPHA_STEPS);
            lut.push(`rgba(${c.r}, ${c.g}, ${c.b}, ${a.toFixed(3)})`);
        }
        if (COLOR_LUT_CACHE.size < 64) {
            COLOR_LUT_CACHE.set(key, lut);
        }
    }
    return lut;
}

function getGlowSprite(c) {
    const key = colorKey(c);
    let sprite = GLOW_SPRITE_CACHE.get(key);
    if (!sprite) {
        sprite = createRadialGlowSprite(7, c, 105, 42);
        if (GLOW_SPRITE_CACHE.size < 64) {
            GLOW_SPRITE_CACHE.set(key, sprite);
        }
    }
    return sprite;
}

export class Particle {
    constructor(posicion, velocidad, color, size, maxLife, glow = false) {
        this.posicion = posicion;
        this.velocidad = velocidad;
        this.colorSteps = getColorSteps(color);
        this.glowSprite = glow ? getGlowSprite(color) : null;
        this.size = size;
        this.life = maxLife;
        this.maxLife = maxLife;
        this.glow = glow;
    }

    update() {
        this.posicion = this.posicion.add(this.velocidad);
        this.velocidad = this.velocidad.scale(0.95);
        this.life--;
    }

    isAlive() {
        return this.life > 0;
    }

    draw(ctx) {
        const ratio = Math.max(0, this.life / this.maxLife);
        let idx = Math.floor(ratio * (ALPHA_STEPS - 1));
        if (idx < 0) idx = 0;
        else if (idx >= ALPHA_STEPS) idx = ALPHA_STEPS - 1;

        const curSize = Math.max(2, Math.round(this.size * (0.35 + 0.65 * ratio)));
        const x = Math.floor(this.posicion.x);
        const y = Math.floor(this.posicion.y);

        if (this.glow && this.glowSprite) {
            ctx.save();
            ctx.globalAlpha = Math.max(0.04, (idx + 1) / ALPHA_STEPS);
            ctx.drawImage(this.glowSprite, x - 7, y - 7);
            ctx.restore();
        }

        ctx.fillStyle = this.colorSteps[idx];
        const halfCore = curSize >> 1;
        ctx.fillRect(x - halfCore, y - halfCore, curSize, curSize);
    }
}
