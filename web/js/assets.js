import { rgba } from './constants.js';

const IMAGE_MANIFEST = {
    playerBlue: 'assets/naves/ship_blue.png',
    playerGreen: 'assets/naves/ship_green.png',
    playerRed: 'assets/naves/ship_red.png',
    lifeBlue: 'assets/vidas/life_blue.png',
    lifeGreen: 'assets/vidas/life_green.png',
    lifeRed: 'assets/vidas/life_red.png',
    ufo: 'assets/naves/ufo.png',
    blueLaser: 'assets/lasers/laserBlue01.png',
    greenLaser: 'assets/lasers/laserGreen11.png',
    redLaser: 'assets/lasers/laserRed01.png'
};

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
        img.src = src;
    });
}

export function createRadialGlowSprite(radius, color, innerAlpha, midAlpha) {
    const size = radius * 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius);
    grad.addColorStop(0, rgba(color, innerAlpha / 255));
    grad.addColorStop(0.5, rgba(color, midAlpha / 255));
    grad.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return canvas;
}

function createEnemyPlasmaOrb() {
    const r = 11;
    const size = r * 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.45, 'rgba(255, 70, 235, 0.86)');
    grad.addColorStop(1, 'rgba(200, 20, 220, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(r, r, r, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
}

function createShieldBubbleSprite() {
    const r = 44 * 0.72;
    const pad = 4;
    const half = Math.ceil(r) + pad;
    const size = half * 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createRadialGradient(half, half, 0, half, half, r);
    grad.addColorStop(0.45, 'rgba(75, 220, 255, 0.063)');
    grad.addColorStop(0.82, 'rgba(75, 220, 255, 0.255)');
    grad.addColorStop(1.0, 'rgba(140, 245, 255, 0.647)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(half, half, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 1.8;
    ctx.strokeStyle = 'rgba(120, 240, 255, 0.765)';
    ctx.beginPath();
    ctx.arc(half, half, r, 0, Math.PI * 2);
    ctx.stroke();
    return canvas;
}

export const Assets = {
    playerBlue: null,
    playerGreen: null,
    playerRed: null,
    lifeBlue: null,
    lifeGreen: null,
    lifeRed: null,
    ufo: null,
    blueLaser: null,
    greenLaser: null,
    redLaser: null,
    enemyPlasmaOrb: null,
    shieldBubbleSprite: null,
    met_g: [],
    met_m: [],
    met_s: [],
    met_t: [],
    expl: [],
    num: [],

    fontTitle: '52px "KenVector Future", sans-serif',
    fontBig: '44px "KenVector Future", sans-serif',
    fontMed: '22px "KenVector Future", sans-serif',
    fontSmall: '15px "KenVector Future", sans-serif',
    fontTiny: '11px "KenVector Future", sans-serif',

    async loadAll(onProgress) {
        const jobs = [];
        let done = 0;

        for (const [key, src] of Object.entries(IMAGE_MANIFEST)) {
            jobs.push({ type: 'single', key, src });
        }
        for (let i = 0; i < 4; i++) jobs.push({ type: 'array', key: 'met_g', idx: i, src: `assets/asteroids/big${i + 1}.png` });
        for (let i = 0; i < 2; i++) jobs.push({ type: 'array', key: 'met_m', idx: i, src: `assets/asteroids/med${i + 1}.png` });
        for (let i = 0; i < 2; i++) jobs.push({ type: 'array', key: 'met_s', idx: i, src: `assets/asteroids/small${i + 1}.png` });
        for (let i = 0; i < 2; i++) jobs.push({ type: 'array', key: 'met_t', idx: i, src: `assets/asteroids/tiny${i + 1}.png` });
        for (let i = 0; i < 9; i++) jobs.push({ type: 'array', key: 'expl', idx: i, src: `assets/explosion/${i}.png` });
        for (let i = 0; i < 11; i++) jobs.push({ type: 'array', key: 'num', idx: i, src: `assets/numeros/num${i}.png` });

        const total = jobs.length + 1; // +1 for font

        const fontPromise = (async () => {
            try {
                if (typeof FontFace !== 'undefined') {
                    const face = new FontFace('KenVector Future', 'url(assets/fuente/kenvector_future.ttf)', {
                        weight: '400',
                        style: 'normal'
                    });
                    await face.load();
                    document.fonts.add(face);
                    await document.fonts.ready;
                }
            } catch {
                // Fallback to sans-serif if font fails
            } finally {
                done++;
                if (onProgress) onProgress(done, total);
            }
        })();

        const imagePromises = jobs.map(async (job) => {
            const img = await loadImage(job.src);
            if (job.type === 'single') {
                this[job.key] = img;
            } else {
                this[job.key][job.idx] = img;
            }
            done++;
            if (onProgress) onProgress(done, total);
        });

        await Promise.all([fontPromise, ...imagePromises]);

        this.enemyPlasmaOrb = createEnemyPlasmaOrb();
        this.shieldBubbleSprite = createShieldBubbleSprite();
    }
};
