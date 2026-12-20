export const CONSTANTS = Object.freeze({
    WIDTH: 1000,
    HEIGHT: 700,
    FIRE_COOLDOWN_MS: 100,
    TURN_STEP: 0.1,
    ACCELERATION: 0.2,
    PLAYER_MAX_SPEED: 7.0,
    BLINK_MS: 200,
    SPAWN_INVULN_MS: 3000,
    LASER_SPEED: 15.0,
    ASTEROID_BASE_SPEED: 2.0,
    ASTEROID_BASE_SCORE: 10,
    FRAME_MS: 1000.0 / 60.0
});

export function rgba(c, alpha = 1) {
    return `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha})`;
}

export function brighter(c, factor = 0.7) {
    let r = c.r;
    let g = c.g;
    let b = c.b;
    const i = Math.floor(1.0 / (1.0 - factor));
    if (r === 0 && g === 0 && b === 0) {
        return { r: i, g: i, b: i };
    }
    if (r > 0 && r < i) r = i;
    if (g > 0 && g < i) g = i;
    if (b > 0 && b < i) b = i;
    return {
        r: Math.min(255, Math.floor(r / factor)),
        g: Math.min(255, Math.floor(g / factor)),
        b: Math.min(255, Math.floor(b / factor))
    };
}

export const SHIP_STYLES = [
    Object.freeze({
        id: 'BLUE',
        displayName: 'INTERCEPTOR',
        roleTag: 'BALANCED',
        accent: Object.freeze({ r: 46, g: 195, b: 250 }),
        maxSpeed: 7.2,
        acceleration: 0.22,
        turnSpeed: 0.105,
        fireCooldownMs: 110,
        speedRating: 4,
        fireRating: 4,
        agilityRating: 4,
        nozzleOffsetX: 6.2,
        shipKey: 'playerBlue',
        laserKey: 'blueLaser',
        lifeKey: 'lifeBlue'
    }),
    Object.freeze({
        id: 'GREEN',
        displayName: 'VIPER',
        roleTag: 'HIGH SPEED',
        accent: Object.freeze({ r: 110, g: 228, b: 72 }),
        maxSpeed: 8.8,
        acceleration: 0.28,
        turnSpeed: 0.128,
        fireCooldownMs: 135,
        speedRating: 5,
        fireRating: 3,
        agilityRating: 5,
        nozzleOffsetX: 5.2,
        shipKey: 'playerGreen',
        laserKey: 'greenLaser',
        lifeKey: 'lifeGreen'
    }),
    Object.freeze({
        id: 'RED',
        displayName: 'STRIKER',
        roleTag: 'RAPID FIRE',
        accent: Object.freeze({ r: 242, g: 74, b: 62 }),
        maxSpeed: 6.2,
        acceleration: 0.18,
        turnSpeed: 0.092,
        fireCooldownMs: 75,
        speedRating: 3,
        fireRating: 5,
        agilityRating: 3,
        nozzleOffsetX: 7.8,
        shipKey: 'playerRed',
        laserKey: 'redLaser',
        lifeKey: 'lifeRed'
    })
];

export function nextShipStyle(style) {
    const idx = SHIP_STYLES.indexOf(style);
    return SHIP_STYLES[(idx + 1) % SHIP_STYLES.length];
}

export function prevShipStyle(style) {
    const idx = SHIP_STYLES.indexOf(style);
    return SHIP_STYLES[(idx - 1 + SHIP_STYLES.length) % SHIP_STYLES.length];
}

export const CONTROL_SCHEMES = [
    Object.freeze({
        id: 'CLASSIC',
        label: 'CLASSIC',
        hint: 'A/D OR ARROWS: ROTATE  |  W / UP: THRUST  |  SPACE: SHOOT  |  SHIFT: DASH'
    }),
    Object.freeze({
        id: 'DIRECT',
        label: 'DIRECT 8-WAY',
        hint: 'WASD / ARROWS: MOVE & AIM  |  SPACE: SHOOT  |  SHIFT: DASH'
    }),
    Object.freeze({
        id: 'MOUSE_AIM',
        label: 'MOUSE AIM',
        hint: 'WASD / ARROWS: MOVE  |  MOUSE: AIM  |  L-CLICK: SHOOT  |  R-CLICK / SHIFT: DASH'
    })
];

export function nextControlScheme(scheme) {
    const idx = CONTROL_SCHEMES.indexOf(scheme);
    return CONTROL_SCHEMES[(idx + 1) % CONTROL_SCHEMES.length];
}

export function controlSchemeFromId(id) {
    if (!id) return CONTROL_SCHEMES[0];
    const upper = String(id).trim().toUpperCase();
    return CONTROL_SCHEMES.find((c) => c.id === upper) || CONTROL_SCHEMES[0];
}

export const ASTEROID_SIZE = Object.freeze({
    BIG: Object.freeze({ name: 'BIG', fragmentCount: 2, childKey: 'met_m', nextSize: 'MED', points: CONSTANTS.ASTEROID_BASE_SCORE }),
    MED: Object.freeze({ name: 'MED', fragmentCount: 2, childKey: 'met_s', nextSize: 'SMALL', points: CONSTANTS.ASTEROID_BASE_SCORE * 2 }),
    SMALL: Object.freeze({ name: 'SMALL', fragmentCount: 2, childKey: 'met_t', nextSize: 'TINY', points: CONSTANTS.ASTEROID_BASE_SCORE * 3 }),
    TINY: Object.freeze({ name: 'TINY', fragmentCount: 0, childKey: null, nextSize: null, points: CONSTANTS.ASTEROID_BASE_SCORE * 4 })
});

export function drawRoundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}
