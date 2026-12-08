import { Assets } from './assets.js';
import { CONSTANTS, rgba } from './constants.js';
import { Vector2D } from './vector2d.js';

export const POWERUP_RADIUS = 16;

export const POWERUP_TYPES = [
    {
        id: 'SHIELD',
        label: 'SHIELD',
        icon: 'S',
        color: { r: 75, g: 220, b: 255 },
        cachedSprite: null
    },
    {
        id: 'RAPID_FIRE',
        label: 'RAPID FIRE',
        icon: 'R',
        color: { r: 255, g: 195, b: 55 },
        cachedSprite: null
    },
    {
        id: 'SPREAD_SHOT',
        label: 'TRIPLE SHOT',
        icon: '3',
        color: { r: 255, g: 95, b: 220 },
        cachedSprite: null
    }
];

function renderPowerUpSprite(type) {
    const half = Math.ceil(POWERUP_RADIUS * 2.05) + 2;
    const size = half * 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const r = POWERUP_RADIUS;
    const cx = half;
    const cy = half;
    const c = type.color;

    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.9);
    glow.addColorStop(0, rgba(c, 120 / 255));
    glow.addColorStop(0.55, rgba(c, 45 / 255));
    glow.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(14, 22, 40, 0.843)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 2.2;
    ctx.strokeStyle = rgba(c, 1);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = Assets.fontSmall;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(type.icon, cx, cy + 1);

    return canvas;
}

function getPowerUpSprite(type) {
    if (!type.cachedSprite) {
        type.cachedSprite = renderPowerUpSprite(type);
    }
    return type.cachedSprite;
}

export class PowerUp {
    constructor(posicion, type) {
        this.posicion = posicion;
        this.type = type;
        this.life = 600; // 10 seconds at 60 FPS
        this.tick = 0;
        const a = Math.random() * Math.PI * 2;
        const sp = 0.5 + Math.random() * 0.6;
        this.velocidad = new Vector2D(Math.cos(a) * sp, Math.sin(a) * sp);
    }

    update() {
        this.tick++;
        this.life--;
        this.posicion = this.posicion.add(this.velocidad);
        if (this.posicion.x > CONSTANTS.WIDTH + POWERUP_RADIUS) this.posicion.x = -POWERUP_RADIUS;
        else if (this.posicion.x < -POWERUP_RADIUS) this.posicion.x = CONSTANTS.WIDTH + POWERUP_RADIUS;
        if (this.posicion.y > CONSTANTS.HEIGHT + POWERUP_RADIUS) this.posicion.y = -POWERUP_RADIUS;
        else if (this.posicion.y < -POWERUP_RADIUS) this.posicion.y = CONSTANTS.HEIGHT + POWERUP_RADIUS;
    }

    isAlive() {
        return this.life > 0;
    }

    getCenter() {
        return this.posicion;
    }

    draw(ctx) {
        if (this.life < 150 && Math.floor(this.tick / 6) % 2 === 0) {
            return;
        }
        const sprite = getPowerUpSprite(this.type);
        const pulse = 1.0 + 0.12 * Math.sin(this.tick * 0.14);
        const drawW = Math.round(sprite.width * pulse);
        const drawH = Math.round(sprite.height * pulse);
        const dx = Math.round(this.posicion.x - drawW / 2);
        const dy = Math.round(this.posicion.y - drawH / 2);
        ctx.drawImage(sprite, dx, dy, drawW, drawH);
    }
}
