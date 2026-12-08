import { CONSTANTS } from './constants.js';

function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export class Starfield {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.alphaSteps = 16;
        this.nebulaBackdrop = this.createNebulaBackdrop(width, height);

        const rng = mulberry32(2018);
        const palette = [
            [220, 235, 255],
            [255, 255, 255],
            [180, 220, 255],
            [255, 232, 195],
            [210, 200, 255]
        ];

        this.colorLut = palette.map(([r, g, b]) => {
            const steps = [];
            for (let a = 0; a < this.alphaSteps; a++) {
                const alpha = (70 + (255 - 70) * (a / (this.alphaSteps - 1))) / 255;
                steps.push(`rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`);
            }
            return steps;
        });

        this.stars = [];
        for (let i = 0; i < 150; i++) {
            const r = rng();
            const layer = r < 0.55 ? 0 : r < 0.85 ? 1 : 2;
            this.stars.push({
                x: rng() * width,
                y: rng() * height,
                layer,
                sizePx: layer === 0 ? 1 : layer === 1 ? 2 : 3,
                twinklePhase: rng() * Math.PI * 2,
                twinkleSpeed: 0.02 + rng() * 0.05,
                paletteIdx: Math.floor(rng() * palette.length)
            });
        }
    }

    createNebulaBackdrop(width, height) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        // Deep midnight-indigo base
        ctx.fillStyle = 'rgb(7, 10, 24)';
        ctx.fillRect(0, 0, width, height);

        // Layered cosmic nebula clouds
        this.drawNebulaCloud(ctx, width * 0.20, height * 0.26, 460, 'rgba(78, 34, 155, 0.529)', 'rgba(34, 18, 86, 0.255)');
        this.drawNebulaCloud(ctx, width * 0.80, height * 0.72, 500, 'rgba(18, 110, 160, 0.490)', 'rgba(12, 48, 92, 0.216)');
        this.drawNebulaCloud(ctx, width * 0.68, height * 0.20, 350, 'rgba(145, 36, 115, 0.353)', 'rgba(55, 16, 66, 0.149)');
        this.drawNebulaCloud(ctx, width * 0.34, height * 0.82, 380, 'rgba(28, 72, 155, 0.392)', 'rgba(12, 30, 74, 0.165)');

        // Faint distant star dust baked into backdrop
        const rng = mulberry32(1337);
        for (let i = 0; i < 240; i++) {
            const sx = Math.floor(rng() * width);
            const sy = Math.floor(rng() * height);
            const alpha = (25 + Math.floor(rng() * 55)) / 255;
            ctx.fillStyle = `rgba(200, 215, 255, ${alpha.toFixed(3)})`;
            ctx.fillRect(sx, sy, 1, 1);
        }

        // Subtle dark vignette at edges
        const vigR = Math.max(width, height) * 0.68;
        const vig = ctx.createRadialGradient(width / 2, height / 2, vigR * 0.55, width / 2, height / 2, vigR);
        vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vig.addColorStop(1, 'rgba(0, 0, 0, 0.431)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, width, height);

        return canvas;
    }

    drawNebulaCloud(ctx, cx, cy, radius, inner, mid) {
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        grad.addColorStop(0.0, inner);
        grad.addColorStop(0.45, mid);
        grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
    }

    update(driftX, driftY) {
        for (let i = 0; i < this.stars.length; i++) {
            const s = this.stars[i];
            const speedFactor = s.layer === 0 ? 0.08 : s.layer === 1 ? 0.18 : 0.32;
            s.x += driftX * speedFactor;
            s.y += driftY * speedFactor;
            s.twinklePhase += s.twinkleSpeed;

            if (s.x < 0) s.x += CONSTANTS.WIDTH;
            if (s.x >= CONSTANTS.WIDTH) s.x -= CONSTANTS.WIDTH;
            if (s.y < 0) s.y += CONSTANTS.HEIGHT;
            if (s.y >= CONSTANTS.HEIGHT) s.y -= CONSTANTS.HEIGHT;
        }
    }

    draw(ctx) {
        ctx.drawImage(this.nebulaBackdrop, 0, 0);
        for (let i = 0; i < this.stars.length; i++) {
            const s = this.stars[i];
            const twinkle = 0.55 + 0.45 * Math.sin(s.twinklePhase);
            const minIdx = s.layer === 0 ? 0 : s.layer === 1 ? 4 : 8;
            const idx = Math.min(this.alphaSteps - 1, minIdx + Math.floor((this.alphaSteps - 1 - minIdx) * twinkle));
            ctx.fillStyle = this.colorLut[s.paletteIdx][idx];
            const sx = Math.floor(s.x);
            const sy = Math.floor(s.y);
            if (s.sizePx <= 2) {
                ctx.fillRect(sx, sy, s.sizePx, s.sizePx);
            } else {
                ctx.beginPath();
                ctx.arc(sx + 1.5, sy + 1.5, 1.5, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }
}
