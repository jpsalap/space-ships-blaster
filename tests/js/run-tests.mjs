import { createStubContext, createStubSprite, resetMockStorage } from './setup-env.mjs';
import { Assets } from '../../web/js/assets.js';
import { ASTEROID_SIZE, CONSTANTS, CONTROL_SCHEMES, SHIP_STYLES } from '../../web/js/constants.js';
import { Asteroid, Laser, Player, Ufo } from '../../web/js/entities.js';
import { GameState } from '../../web/js/gameState.js';
import { Keyboard, MouseInput } from '../../web/js/input.js';
import { ScoreManager } from '../../web/js/scoreManager.js';
import { HighScoreStore } from '../../web/js/storage.js';
import { Vector2D } from '../../web/js/vector2d.js';
import { WaveManager } from '../../web/js/waveManager.js';

function log(msg) {
    if (typeof console !== 'undefined' && console.log) {
        console.log(msg);
    } else if (typeof print === 'function') {
        print(msg);
    }
}

function logErr(msg) {
    if (typeof console !== 'undefined' && console.error) {
        console.error(msg);
    } else if (typeof print === 'function') {
        print(msg);
    }
}

async function loadSharedConfig() {
    if (typeof readFile === 'function') {
        return JSON.parse(readFile('config/gameplay.json'));
    }
    const { readFileSync } = await import('node:fs');
    const raw = readFileSync(new URL('../../config/gameplay.json', import.meta.url), 'utf8');
    return JSON.parse(raw);
}

function initStubAssets() {
    Assets.playerBlue = createStubSprite(96, 96);
    Assets.playerGreen = createStubSprite(96, 96);
    Assets.playerRed = createStubSprite(96, 96);
    Assets.lifeBlue = createStubSprite(32, 26);
    Assets.lifeGreen = createStubSprite(32, 26);
    Assets.lifeRed = createStubSprite(32, 26);
    Assets.ufo = createStubSprite(60, 36);
    Assets.blueLaser = createStubSprite(9, 54);
    Assets.greenLaser = createStubSprite(9, 54);
    Assets.redLaser = createStubSprite(9, 54);
    Assets.enemyPlasmaOrb = createStubSprite(22, 22);
    Assets.shieldBubbleSprite = createStubSprite(72, 72);
    Assets.met_g = [createStubSprite(101, 84), createStubSprite(120, 98)];
    Assets.met_m = [createStubSprite(43, 43), createStubSprite(45, 40)];
    Assets.met_s = [createStubSprite(28, 28), createStubSprite(29, 26)];
    Assets.met_t = [createStubSprite(18, 18), createStubSprite(16, 15)];
    Assets.expl = Array.from({ length: 9 }, () => createStubSprite(64, 64));
    Assets.num = Array.from({ length: 11 }, () => createStubSprite(19, 19));
}

function assertTrue(condition, message) {
    if (!condition) {
        throw new Error(message);
    }
}

function assertEquals(expected, actual, message) {
    if (expected !== actual) {
        throw new Error(`${message} (expected ${expected}, got ${actual})`);
    }
}

function assertNear(expected, actual, eps, message) {
    if (Math.abs(expected - actual) > eps) {
        throw new Error(`${message} (expected ${expected}, got ${actual})`);
    }
}

function countPlayerLasers(state) {
    return state.movingObjects.filter((obj) => obj instanceof Laser && !obj.fromEnemy).length;
}

const CLASSIC = CONTROL_SCHEMES.find((s) => s.id === 'CLASSIC');
const DIRECT = CONTROL_SCHEMES.find((s) => s.id === 'DIRECT');
const MOUSE_AIM = CONTROL_SCHEMES.find((s) => s.id === 'MOUSE_AIM');

function testWrappedDistanceMath() {
    assertNear(5.0, GameState.wrappedDistance(500, 5, 500, CONSTANTS.HEIGHT), 1e-6,
        'Vertical wrap distance across top/bottom edges');
    assertNear(10.0, GameState.wrappedDistance(5, 350, CONSTANTS.WIDTH - 5, 350), 1e-6,
        'Horizontal wrap distance across left/right edges');
    assertNear(10.0, GameState.wrappedDistance(3, 4, CONSTANTS.WIDTH - 3, CONSTANTS.HEIGHT - 4), 1e-6,
        'Corner wrap distance');
    assertNear(39.0, GameState.wrappedDistance(CONSTANTS.WIDTH + 49, 100, 10, 100), 1e-6,
        'Wrapped distance normalizes coordinates past screen bounds');
}

function testSafeAsteroidSpawnNearEdges() {
    const state = new GameState(SHIP_STYLES[0], 0, null, CLASSIC);
    const spriteW = Assets.met_g[0].width;
    const spriteH = Assets.met_g[0].height;

    const edgeCenters = [
        [500, 5],
        [500, CONSTANTS.HEIGHT - 5],
        [5, 350],
        [5, 5]
    ];

    for (const [cx, cy] of edgeCenters) {
        state.player.position = new Vector2D(cx - Player.SHIP_SIZE / 2, cy - Player.SHIP_SIZE / 2);
        const pc = state.player.getCenter();
        for (let i = 0; i < 200; i++) {
            const spawn = state.findSafeEdgeSpawn(spriteW, spriteH);
            const dist = GameState.wrappedDistance(
                spawn.x + spriteW / 2,
                spawn.y + spriteH / 2,
                pc.x,
                pc.y
            );
            assertTrue(
                dist >= WaveManager.SAFE_SPAWN_MIN_DISTANCE,
                `Spawn at (${spawn.x}, ${spawn.y}) too close to player at (${pc.x}, ${pc.y}): wrapped dist=${dist}`
            );
        }
    }
}

function testNoPointsAfterGameOverZeroScore() {
    resetMockStorage();
    const store = new HighScoreStore();
    const state = new GameState(SHIP_STYLES[0], 0, store, CLASSIC);
    state.movingObjects = [state.player];

    const target = new Asteroid(
        new Vector2D(700, 300),
        new Vector2D(0, 0),
        0,
        Assets.met_g[0],
        state,
        ASTEROID_SIZE.BIG
    );
    state.movingObjects.push(target);
    state.movingObjects.push(
        new Laser(
            new Vector2D(target.getCenterX() - 40, target.getCenterY()),
            new Vector2D(1, 0),
            CONSTANTS.LASER_SPEED,
            Math.PI / 2,
            Assets.blueLaser,
            state,
            false
        )
    );

    state.lives = 1;
    state.player.destroy();
    state.update();

    assertTrue(state.gameOver, 'State should be in Game Over after losing final life');
    assertEquals(0, state.score, 'Score at death should be 0');
    assertTrue(!state.enteringName, '0-point run should not prompt for leaderboard name');

    for (let i = 0; i < 10; i++) {
        state.update();
    }
    assertEquals(0, state.score, 'Score must remain 0 after Game Over updates');
    assertEquals(0, countPlayerLasers(state), 'Active lasers should be cleared on Game Over');
    assertTrue(!state.enteringName, 'Name entry must remain false when score is 0');
    assertEquals(store.qualifies(state.score, state.wave), state.enteringName,
        'Leaderboard qualification must match name-entry prompt');

    state.addScore(40);
    assertEquals(0, state.score, 'addScore after Game Over must not mutate score');
}

function testNoScoreDriftDuringGameOverNameEntry() {
    resetMockStorage();
    const store = new HighScoreStore();
    const state = new GameState(SHIP_STYLES[0], 0, store, CLASSIC);
    state.movingObjects = [state.player];
    state.addScore(100);

    const target = new Asteroid(
        new Vector2D(700, 300),
        new Vector2D(0, 0),
        0,
        Assets.met_g[0],
        state,
        ASTEROID_SIZE.BIG
    );
    state.movingObjects.push(target);
    state.movingObjects.push(
        new Laser(
            new Vector2D(target.getCenterX() - 35, target.getCenterY()),
            new Vector2D(1, 0),
            CONSTANTS.LASER_SPEED,
            Math.PI / 2,
            Assets.blueLaser,
            state,
            false
        )
    );

    state.lives = 1;
    state.player.destroy();
    state.update();

    assertTrue(state.gameOver, 'State should be in Game Over');
    assertTrue(state.enteringName, 'Qualifying run should prompt for pilot name');
    assertEquals(100, state.score, 'Score should be 100 at death');

    for (let i = 0; i < 10; i++) {
        state.update();
    }
    assertEquals(100, state.score, 'Score must not drift during Game Over name entry');
}

function testQuickSpaceTapFiresShot() {
    const state = new GameState(SHIP_STYLES[0], 0, null, CLASSIC);
    state.movingObjects = [state.player];

    Keyboard.clearAllKeys();
    Keyboard.onKeyDown({ code: 'Space', key: ' ', repeat: false, preventDefault() {} });
    Keyboard.onKeyUp({ code: 'Space' });
    Keyboard.update();

    assertTrue(!Keyboard.shoot, 'Space held flag should be false after release');
    assertTrue(Keyboard.shootPressed, 'Space just-pressed flag should capture quick tap');

    state.player.update();
    assertEquals(1, countPlayerLasers(state), 'Quick Space tap should fire 1 laser');

    Keyboard.update();
    assertTrue(!Keyboard.shootPressed, 'shootPressed must reset on next frame');
    state.player.update();
    assertEquals(1, countPlayerLasers(state), 'No second shot should fire without new input');
}

function testQuickLeftClickFiresShotInMouseAim() {
    const state = new GameState(SHIP_STYLES[0], 0, null, MOUSE_AIM);
    state.movingObjects = [state.player];

    Keyboard.clearAllKeys();
    MouseInput.clearButtons();

    MouseInput.onMouseDown(0, { x: 600, y: 350 });
    MouseInput.onMouseUp(0);
    MouseInput.update();

    assertTrue(!MouseInput.leftDown, 'leftDown should be false after quick release');
    assertTrue(MouseInput.leftPressed, 'leftPressed should be true for queued quick click');

    state.player.update();
    assertEquals(1, countPlayerLasers(state), 'Quick left mouse click should fire 1 laser');

    MouseInput.update();
    assertTrue(!MouseInput.leftPressed, 'leftPressed must reset after being consumed');

    for (let i = 0; i < 20; i++) {
        state.player.update();
    }
    const beforeHold = countPlayerLasers(state);
    MouseInput.onMouseDown(0, { x: 600, y: 350 });
    MouseInput.update();
    assertTrue(MouseInput.leftDown, 'leftDown should be true while held');
    state.player.update();
    assertEquals(beforeHold + 1, countPlayerLasers(state), 'Held left mouse button should fire');
    MouseInput.clearButtons();
}

function testLeaderboardTieQualification() {
    resetMockStorage();
    const store = new HighScoreStore();
    assertTrue(!store.qualifies(0, 1), 'Score 0 should never qualify');
    assertTrue(!store.qualifies(-10, 5), 'Negative score should never qualify');
    assertTrue(store.qualifies(20, 1), 'Positive score should qualify on non-full board');

    store.record('P1', 500, 5, SHIP_STYLES[0]);
    store.record('P2', 400, 4, SHIP_STYLES[0]);
    store.record('P3', 300, 3, SHIP_STYLES[0]);
    store.record('P4', 200, 2, SHIP_STYLES[0]);
    store.record('P5', 100, 1, SHIP_STYLES[0]);

    assertTrue(store.qualifies(100, 2), 'Score 100 on wave 2 should beat 5th place (100, wave 1)');
    assertEquals(5, store.record('ACE', 100, 2, SHIP_STYLES[2]), 'record() should place (100, wave 2) at rank 5');

    assertTrue(!store.qualifies(100, 2), 'Exact tie (100, wave 2) should not displace existing 5th place');
    assertEquals(0, store.record('TIE', 100, 2, SHIP_STYLES[1]), 'record() should return 0 on exact 5th-place tie');

    assertTrue(!store.qualifies(100, 1), 'Lower wave tie (100, wave 1) should not qualify');
    assertEquals(0, store.record('LOW', 100, 1, SHIP_STYLES[0]), 'record() should return 0 on lower wave tie');

    assertTrue(store.qualifies(101, 1), 'Score 101 on wave 1 should beat (100, wave 2)');
    assertEquals(5, store.record('HI', 101, 1, SHIP_STYLES[0]), 'record() should place (101, wave 1) at rank 5');
}

function testGameOverLeaderboardTiePromptsNameEntry() {
    resetMockStorage();
    const store = new HighScoreStore();
    store.record('P1', 500, 5, SHIP_STYLES[0]);
    store.record('P2', 400, 4, SHIP_STYLES[0]);
    store.record('P3', 300, 3, SHIP_STYLES[0]);
    store.record('P4', 200, 2, SHIP_STYLES[0]);
    store.record('P5', 100, 1, SHIP_STYLES[0]);

    const state = new GameState(SHIP_STYLES[0], 0, store, CLASSIC);
    state.movingObjects = [state.player];
    state.update();
    assertEquals(2, state.wave, 'Clearing wave 1 asteroids should advance to wave 2');

    state.movingObjects = [state.player];
    state.addScore(100);
    state.lives = 1;
    state.player.destroy();
    state.update();

    assertTrue(state.gameOver, 'State should be in Game Over');
    assertTrue(state.enteringName, '100 pts on wave 2 must trigger name entry against (100, wave 1) 5th place');
}

function testIndependentSessionLives() {
    const sessionA = new GameState(SHIP_STYLES[0], 0, null, CLASSIC);
    sessionA.lives = 1;
    const sessionB = new GameState(SHIP_STYLES[2], 0, null, DIRECT);
    assertEquals(GameState.STARTING_LIVES, sessionB.lives, 'Session B should start with default lives');
    assertEquals(1, sessionA.lives, 'Creating Session B must not reset Session A lives');

    sessionB.loseLife();
    assertEquals(GameState.STARTING_LIVES - 1, sessionB.lives, 'Session B should lose 1 life');
    assertEquals(1, sessionA.lives, 'Session A lives must remain isolated from Session B');
}

function testScoreManagerCombosAndExtraLives() {
    const sm = new ScoreManager(100);
    for (let k = 1; k <= 3; k++) {
        const a = sm.registerKill(10, true);
        assertEquals(1, a.multiplier, 'Kills 1..3 should be x1');
    }
    const fourth = sm.registerKill(10, true);
    assertEquals(2, fourth.multiplier, '4th kill should reach x2');
    assertEquals(20, fourth.points, '4th kill should award 20 pts');

    for (let k = 5; k <= 8; k++) sm.registerKill(10, true);
    assertEquals(3, sm.getComboMultiplier(), '8 kills should reach x3');

    for (let k = 9; k <= 14; k++) sm.registerKill(10, true);
    assertEquals(4, sm.getComboMultiplier(), '14 kills should reach x4');

    for (let t = 0; t < ScoreManager.COMBO_WINDOW; t++) sm.tick();
    assertEquals(1, sm.getComboMultiplier(), 'Expired combo timer should reset multiplier');

    const livesSm = new ScoreManager(0);
    assertEquals(0, livesSm.addScore(4999, true), 'Below 5000 earns 0 extra lives');
    assertEquals(1, livesSm.addScore(1, true), 'Reaching 5000 earns 1st extra life');
    assertEquals(0, livesSm.addScore(7499, true), '12499 earns no 2nd extra life yet');
    assertEquals(1, livesSm.addScore(1, true), 'Reaching 12500 earns 2nd extra life');
    assertEquals(1, livesSm.addScore(10000, true), 'Reaching 22500 earns 3rd extra life');
}

function testWaveManagerProgressionAndSpeedCap() {
    const wm = new WaveManager();
    assertEquals(2, wm.startNextWave(), 'Wave 1 spawns 2 big asteroids');
    assertEquals(1, wm.wave, 'Wave number should be 1');
    assertNear(1.0, wm.getWaveSpeedMultiplier(), 1e-6, 'Wave 1 speed multiplier is 1.0');
    assertTrue(!wm.shouldSpawnUfo(false, false), 'UFO must not spawn on Wave 1');

    assertEquals(3, wm.startNextWave(), 'Wave 2 spawns 3 big asteroids');
    assertNear(1.18, wm.getWaveSpeedMultiplier(), 1e-6, 'Wave 2 speed multiplier is 1.18');
    assertTrue(!wm.shouldSpawnUfo(false, false), 'UFO must not spawn on Wave 2');

    assertEquals(4, wm.startNextWave(), 'Wave 3 spawns 4 big asteroids');
    for (let i = 0; i < 20; i++) wm.startNextWave();
    assertNear(2.8, wm.getWaveSpeedMultiplier(), 1e-6, 'Wave speed multiplier caps at 2.8');
}

function testCollisionSystemWrappedAndSpatialGrid() {
    const state = new GameState(SHIP_STYLES[0], 0, null, CLASSIC);
    state.movingObjects = [state.player];
    state.player.position = new Vector2D(500, 350);

    const tinyTex = Assets.met_t[0];
    for (let i = 0; i < 120; i++) {
        const ax = (i % 15) * 62 + 30;
        let ay = Math.floor(i / 15) * 80 + 30;
        if (Math.abs(ax - 522) < 60 && Math.abs(ay - 372) < 60) ay = 650;
        state.movingObjects.push(new Asteroid(new Vector2D(ax, ay), new Vector2D(0, 0), 0, tinyTex, state, ASTEROID_SIZE.TINY));
    }

    const wrappedTarget = new Asteroid(
        new Vector2D(2 - tinyTex.width / 2, 10 - tinyTex.height / 2),
        new Vector2D(0, 0),
        0,
        tinyTex,
        state,
        ASTEROID_SIZE.TINY
    );
    state.movingObjects.push(wrappedTarget);

    const wrappedLaser = new Laser(
        new Vector2D(998, 10),
        new Vector2D(0, 0),
        0,
        0,
        Assets.blueLaser,
        state,
        false
    );
    state.movingObjects.push(wrappedLaser);

    for (let i = 0; i < 23; i++) {
        state.movingObjects.push(new Laser(new Vector2D(50 + i * 35, 680), new Vector2D(0, 0), 0, 0, Assets.blueLaser, state, false));
    }

    const enemySafeAst = state.movingObjects[1];
    state.movingObjects.push(
        new Laser(new Vector2D(enemySafeAst.getCenterX(), enemySafeAst.getCenterY()), new Vector2D(0, 0), 0, 0, Assets.redLaser, state, true)
    );
    state.movingObjects.push(new Ufo(true, 350, 3, state));

    state.collisionSystem.resolve(state.movingObjects, state.player, state);
    const checks = state.collisionSystem.lastPairChecks;

    assertTrue(wrappedTarget.dead && wrappedLaser.dead, 'Spatial grid must detect wrapped-edge laser hit');
    assertTrue(!enemySafeAst.dead, 'Enemy laser must never destroy asteroids');
    assertTrue(state.score > 0, 'Wrapped laser hit should award asteroid points');
    assertTrue(checks < 600, `Spatial grid should prune late-wave pair checks well below O(N^2), got ${checks}`);

    const livesBefore = state.lives;
    state.player.activateShield();
    const shieldAst = new Asteroid(
        new Vector2D(state.player.getCenterX() - tinyTex.width / 2, state.player.getCenterY() - tinyTex.height / 2),
        new Vector2D(0, 0),
        0,
        tinyTex,
        state,
        ASTEROID_SIZE.TINY
    );
    state.movingObjects.push(shieldAst);
    state.collisionSystem.resolve(state.movingObjects, state.player, state);
    assertTrue(shieldAst.dead, 'Shield should destroy colliding asteroid');
    assertEquals(livesBefore, state.lives, 'Shield absorb must not reduce player lives');
}

async function testSharedGameplayConfigParity() {
    const cfg = await loadSharedConfig();

    assertEquals(cfg.viewport.width, CONSTANTS.WIDTH, 'viewport.width mismatch');
    assertEquals(cfg.viewport.height, CONSTANTS.HEIGHT, 'viewport.height mismatch');

    assertEquals(cfg.player.startingLives, GameState.STARTING_LIVES, 'player.startingLives mismatch');
    assertEquals(cfg.player.maxLives, GameState.MAX_LIVES, 'player.maxLives mismatch');
    assertEquals(cfg.player.shipSize, Player.SHIP_SIZE, 'player.shipSize mismatch');
    assertNear(cfg.player.laserSpeed, CONSTANTS.LASER_SPEED, 1e-6, 'player.laserSpeed mismatch');
    assertEquals(cfg.player.spawnInvulnMs, CONSTANTS.SPAWN_INVULN_MS, 'player.spawnInvulnMs mismatch');
    assertEquals(cfg.player.blinkMs, CONSTANTS.BLINK_MS, 'player.blinkMs mismatch');
    assertEquals(cfg.player.powerupDurationFrames, Player.POWERUP_DURATION, 'player.powerupDurationFrames mismatch');
    assertEquals(cfg.player.dashDurationFrames, Player.DASH_DURATION, 'player.dashDurationFrames mismatch');
    assertEquals(cfg.player.dashCooldownFrames, Player.DASH_COOLDOWN, 'player.dashCooldownFrames mismatch');

    assertEquals(cfg.scoring.asteroidBaseScore, CONSTANTS.ASTEROID_BASE_SCORE, 'scoring.asteroidBaseScore mismatch');
    assertEquals(cfg.scoring.ufoBaseScore, ScoreManager.UFO_BASE_SCORE, 'scoring.ufoBaseScore mismatch');
    assertEquals(cfg.scoring.comboWindowFrames, ScoreManager.COMBO_WINDOW, 'scoring.comboWindowFrames mismatch');
    assertEquals(cfg.scoring.comboTier2Kills, ScoreManager.COMBO_TIER_2_KILLS, 'scoring.comboTier2Kills mismatch');
    assertEquals(cfg.scoring.comboTier3Kills, ScoreManager.COMBO_TIER_3_KILLS, 'scoring.comboTier3Kills mismatch');
    assertEquals(cfg.scoring.comboTier4Kills, ScoreManager.COMBO_TIER_4_KILLS, 'scoring.comboTier4Kills mismatch');
    assertEquals(cfg.scoring.initialExtraLifeScore, ScoreManager.INITIAL_EXTRA_LIFE_SCORE, 'scoring.initialExtraLifeScore mismatch');
    assertEquals(cfg.scoring.initialExtraLifeStep, ScoreManager.INITIAL_EXTRA_LIFE_STEP, 'scoring.initialExtraLifeStep mismatch');
    assertEquals(cfg.scoring.extraLifeStepIncrement, ScoreManager.EXTRA_LIFE_STEP_INCREMENT, 'scoring.extraLifeStepIncrement mismatch');

    assertEquals(cfg.waves.initialAsteroids, WaveManager.INITIAL_ASTEROIDS, 'waves.initialAsteroids mismatch');
    assertNear(cfg.waves.asteroidBaseSpeed, CONSTANTS.ASTEROID_BASE_SPEED, 1e-6, 'waves.asteroidBaseSpeed mismatch');
    assertEquals(cfg.waves.waveBannerDurationFrames, WaveManager.WAVE_BANNER_DURATION, 'waves.waveBannerDurationFrames mismatch');
    assertNear(cfg.waves.speedIncrementPerWave, WaveManager.SPEED_INCREMENT_PER_WAVE, 1e-6, 'waves.speedIncrementPerWave mismatch');
    assertNear(cfg.waves.maxSpeedBonus, WaveManager.MAX_SPEED_BONUS, 1e-6, 'waves.maxSpeedBonus mismatch');
    assertNear(cfg.waves.safeSpawnMinDistance, WaveManager.SAFE_SPAWN_MIN_DISTANCE, 1e-6, 'waves.safeSpawnMinDistance mismatch');
    assertEquals(cfg.waves.ufoStartWave, WaveManager.UFO_START_WAVE, 'waves.ufoStartWave mismatch');

    assertEquals(SHIP_STYLES.length, cfg.ships.length, 'ships count mismatch');
    for (const expected of cfg.ships) {
        const style = SHIP_STYLES.find((s) => s.id === expected.id);
        assertTrue(Boolean(style), `Missing ship style ${expected.id}`);
        assertEquals(expected.displayName, style.displayName, `${expected.id}.displayName mismatch`);
        assertEquals(expected.roleTag, style.roleTag, `${expected.id}.roleTag mismatch`);
        assertNear(expected.maxSpeed, style.maxSpeed, 1e-6, `${expected.id}.maxSpeed mismatch`);
        assertNear(expected.acceleration, style.acceleration, 1e-6, `${expected.id}.acceleration mismatch`);
        assertNear(expected.turnSpeed, style.turnSpeed, 1e-6, `${expected.id}.turnSpeed mismatch`);
        assertEquals(expected.fireCooldownMs, style.fireCooldownMs, `${expected.id}.fireCooldownMs mismatch`);
        assertEquals(expected.speedRating, style.speedRating, `${expected.id}.speedRating mismatch`);
        assertEquals(expected.fireRating, style.fireRating, `${expected.id}.fireRating mismatch`);
        assertEquals(expected.agilityRating, style.agilityRating, `${expected.id}.agilityRating mismatch`);
        assertNear(expected.nozzleOffsetX, style.nozzleOffsetX, 1e-6, `${expected.id}.nozzleOffsetX mismatch`);
    }
}

function testHeadlessSimulationAndRenderSmoke() {
    const state = new GameState(SHIP_STYLES[1], 0, null, DIRECT);
    const ctx = createStubContext();
    for (let i = 0; i < 120; i++) {
        state.update();
        state.draw(ctx);
    }
    assertTrue(state.wave >= 1, 'Wave should remain valid after 120 headless frames');
}

initStubAssets();

const tests = [
    ['wrappedDistance accounts for screen wrapping', testWrappedDistanceMath],
    ['safe asteroid spawn respects wrapped distance near edges', testSafeAsteroidSpawnNearEdges],
    ['no points awarded after Game Over when score is zero', testNoPointsAfterGameOverZeroScore],
    ['score does not drift after Game Over during name entry', testNoScoreDriftDuringGameOverNameEntry],
    ['quick Space press-and-release fires a shot', testQuickSpaceTapFiresShot],
    ['quick left mouse click fires a shot in Mouse Aim mode', testQuickLeftClickFiresShotInMouseAim],
    ['leaderboard qualification matches ranking tie-breaker', testLeaderboardTieQualification],
    ['Game Over prompts name entry on wave tie-breaker win', testGameOverLeaderboardTiePromptsNameEntry],
    ['creating a second game session does not reset first session lives', testIndependentSessionLives],
    ['ScoreManager handles combo multipliers and extra-life milestones', testScoreManagerCombosAndExtraLives],
    ['WaveManager handles wave progression, speed cap, and UFO gating', testWaveManagerProgressionAndSpeedCap],
    ['CollisionSystem handles wrapped hits, shields, and late-wave spatial grid pruning', testCollisionSystemWrappedAndSpatialGrid],
    ['JavaScript gameplay constants match shared config/gameplay.json', testSharedGameplayConfigParity],
    ['headless simulation and rendering smoke test', testHeadlessSimulationAndRenderSmoke]
];

let passed = 0;
let failed = 0;

for (const [name, fn] of tests) {
    Keyboard.clearAllKeys();
    MouseInput.clearButtons();
    try {
        await fn();
        passed++;
        log(`PASS: ${name}`);
    } catch (err) {
        failed++;
        logErr(`FAIL: ${name} -> ${err && err.stack ? err.stack : err}`);
    }
}

log('');
log(`JavaScript tests completed: ${passed} passed, ${failed} failed.`);
if (failed > 0) {
    if (typeof process !== 'undefined' && process.exit) {
        process.exit(1);
    }
    throw new Error(`${failed} test(s) failed`);
}
