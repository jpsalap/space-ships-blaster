import { createStubContext, createStubSprite, resetMockStorage } from './setup-env.mjs';
import { Assets } from '../../web/js/assets.js';
import { ASTEROID_SIZE, CONSTANTS, CONTROL_SCHEMES, SHIP_STYLES } from '../../web/js/constants.js';
import { Asteroid, Jugador, Laser } from '../../web/js/entities.js';
import { GameState } from '../../web/js/gameState.js';
import { Keyboard, MouseInput } from '../../web/js/input.js';
import { HighScoreStore } from '../../web/js/storage.js';
import { Vector2D } from '../../web/js/vector2d.js';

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
    return state.movingObj.filter((obj) => obj instanceof Laser && !obj.fromEnemy).length;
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
        state.player.posicion = new Vector2D(cx - Jugador.SHIP_SIZE / 2, cy - Jugador.SHIP_SIZE / 2);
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
                dist >= 240.0,
                `Spawn at (${spawn.x}, ${spawn.y}) too close to player at (${pc.x}, ${pc.y}): wrapped dist=${dist}`
            );
        }
    }
}

function testNoPointsAfterGameOverZeroScore() {
    resetMockStorage();
    const store = new HighScoreStore();
    const state = new GameState(SHIP_STYLES[0], 0, store, CLASSIC);
    state.movingObj = [state.player];

    const target = new Asteroid(
        new Vector2D(700, 300),
        new Vector2D(0, 0),
        0,
        Assets.met_g[0],
        state,
        ASTEROID_SIZE.BIG
    );
    state.movingObj.push(target);
    state.movingObj.push(
        new Laser(
            new Vector2D(target.getCenterX() - 40, target.getCenterY()),
            new Vector2D(1, 0),
            CONSTANTS.VLASER,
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
    assertEquals(0, state.puntaje, 'Score at death should be 0');
    assertTrue(!state.enteringName, '0-point run should not prompt for leaderboard name');

    for (let i = 0; i < 10; i++) {
        state.update();
    }
    assertEquals(0, state.puntaje, 'Score must remain 0 after Game Over updates');
    assertEquals(0, countPlayerLasers(state), 'Active lasers should be cleared on Game Over');
    assertTrue(!state.enteringName, 'Name entry must remain false when score is 0');
    assertEquals(store.qualifies(state.puntaje, state.wave), state.enteringName,
        'Leaderboard qualification must match name-entry prompt');

    state.addScore(40);
    assertEquals(0, state.puntaje, 'addScore after Game Over must not mutate score');
}

function testNoScoreDriftDuringGameOverNameEntry() {
    resetMockStorage();
    const store = new HighScoreStore();
    const state = new GameState(SHIP_STYLES[0], 0, store, CLASSIC);
    state.movingObj = [state.player];
    state.addScore(100);

    const target = new Asteroid(
        new Vector2D(700, 300),
        new Vector2D(0, 0),
        0,
        Assets.met_g[0],
        state,
        ASTEROID_SIZE.BIG
    );
    state.movingObj.push(target);
    state.movingObj.push(
        new Laser(
            new Vector2D(target.getCenterX() - 35, target.getCenterY()),
            new Vector2D(1, 0),
            CONSTANTS.VLASER,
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
    assertEquals(100, state.puntaje, 'Score should be 100 at death');

    for (let i = 0; i < 10; i++) {
        state.update();
    }
    assertEquals(100, state.puntaje, 'Score must not drift during Game Over name entry');
}

function testQuickSpaceTapFiresShot() {
    const state = new GameState(SHIP_STYLES[0], 0, null, CLASSIC);
    state.movingObj = [state.player];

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
    state.movingObj = [state.player];

    Keyboard.clearAllKeys();
    MouseInput.clearButtons();

    // Quick left click (pressed and released before MouseInput.update())
    MouseInput.onMouseDown(0, { x: 600, y: 350 });
    MouseInput.onMouseUp(0);
    MouseInput.update();

    assertTrue(!MouseInput.leftDown, 'leftDown should be false after quick release');
    assertTrue(MouseInput.leftPressed, 'leftPressed should be true for queued quick click');

    state.player.update();
    assertEquals(1, countPlayerLasers(state), 'Quick left mouse click should fire 1 laser');

    MouseInput.update();
    assertTrue(!MouseInput.leftPressed, 'leftPressed must reset after being consumed');

    // Advance past fire cooldown and verify held left mouse button still fires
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
    state.movingObj = [state.player];
    state.update();
    assertEquals(2, state.wave, 'Clearing wave 1 asteroids should advance to wave 2');

    state.movingObj = [state.player];
    state.addScore(100);
    state.lives = 1;
    state.player.destroy();
    state.update();

    assertTrue(state.gameOver, 'State should be in Game Over');
    assertTrue(state.enteringName, '100 pts on wave 2 must trigger name entry against (100, wave 1) 5th place');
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
    ['headless simulation and rendering smoke test', testHeadlessSimulationAndRenderSmoke]
];

let passed = 0;
let failed = 0;

for (const [name, fn] of tests) {
    Keyboard.clearAllKeys();
    MouseInput.clearButtons();
    try {
        fn();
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
