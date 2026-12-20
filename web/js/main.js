import { Assets } from './assets.js';
import { SoundManager } from './audio.js';
import { CONSTANTS, SHIP_STYLES, nextControlScheme } from './constants.js';
import { GameState } from './gameState.js';
import { Keyboard, MouseInput, attachInputListeners } from './input.js';
import { Starfield } from './starfield.js';
import { HighScoreStore, loadSavedControlScheme, saveControlScheme } from './storage.js';
import { TitleScreen } from './titleScreen.js';

const REPO = 'jpsalap/space-ships-blaster';
const RELEASES_URL = `https://github.com/${REPO}/releases/latest`;
const MAX_ELAPSED_MS = 100;

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const stageEl = document.getElementById('stage-frame');
const loadingOverlay = document.getElementById('loading-overlay');
const loadingBar = document.getElementById('loading-bar');
const loadingLabel = document.getElementById('loading-label');
const audioBadge = document.getElementById('audio-badge');
const btnMute = document.getElementById('btn-mute');
const btnControls = document.getElementById('btn-controls');
const btnFullscreen = document.getElementById('btn-fullscreen');
const releaseTagEl = document.getElementById('release-tag');

let starfield = null;
let highScoreStore = null;
let titleScreen = null;
let gameState = null;

let currentScreen = 'TITLE';
let selectedShip = SHIP_STYLES[0];
let controlScheme = loadSavedControlScheme();
let highScore = 0;
let showFps = false;
let fpsRate = 60;
let cursorMode = 'default';

function configureCanvasResolution() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(CONSTANTS.WIDTH * dpr);
    const targetH = Math.round(CONSTANTS.HEIGHT * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (starfield && titleScreen) {
            drawGame();
        }
    }
}

function updateCursorMode(mode) {
    if (mode !== cursorMode) {
        cursorMode = mode;
        canvas.classList.toggle('cursor-hidden', mode === 'hidden');
        canvas.classList.toggle('cursor-pointer', mode === 'pointer');
    }
}

function syncToolbarUI() {
    if (btnMute) {
        const muted = SoundManager.isMuted();
        btnMute.textContent = muted ? 'Sound: Off (M)' : 'Sound: On (M)';
        btnMute.classList.toggle('is-muted', muted);
    }
    if (btnControls) {
        btnControls.textContent = `Controls: ${controlScheme.label} (C)`;
    }
    if (audioBadge) {
        const showPrompt = !SoundManager.isUnlocked() && !SoundManager.isMuted();
        audioBadge.classList.toggle('is-hidden', !showPrompt);
    }
}

function updateGame() {
    Keyboard.update();
    MouseInput.update();

    const typingName = currentScreen === 'PLAYING' && gameState && gameState.enteringName;
    if (!typingName && Keyboard.mutePressed) {
        SoundManager.toggleMute();
        syncToolbarUI();
    }
    if (Keyboard.fpsPressed) {
        showFps = !showFps;
    }

    if (currentScreen === 'TITLE') {
        starfield.update(-0.45, 0.25);
        titleScreen.update();
        updateCursorMode(titleScreen.isPointerHoveringInteractive() ? 'pointer' : 'default');
        selectedShip = titleScreen.selectedShip;
        if (controlScheme !== titleScreen.controlScheme) {
            controlScheme = titleScreen.controlScheme;
            syncToolbarUI();
        }
        if (titleScreen.startRequested) {
            Keyboard.clearActionKeys();
            MouseInput.clearButtons();
            titleScreen.resetRequests();
            gameState = new GameState(selectedShip, highScore, highScoreStore, controlScheme);
            currentScreen = 'PLAYING';
        }
        return;
    }

    gameState.update();
    if (controlScheme !== gameState.controlScheme) {
        controlScheme = gameState.controlScheme;
        syncToolbarUI();
    }
    highScore = Math.max(highScore, gameState.highScore);

    const hideCursor =
        controlScheme.id === 'MOUSE_AIM' &&
        MouseInput.inside &&
        !gameState.paused &&
        !gameState.gameOver;
    updateCursorMode(hideCursor ? 'hidden' : 'default');

    if (!gameState.paused) {
        const vel = gameState.getPlayerVelocity();
        starfield.update(-vel.x * 0.55 - 0.15, -vel.y * 0.55 + 0.08);
    }

    if (gameState.shouldRestart()) {
        Keyboard.clearActionKeys();
        MouseInput.clearButtons();
        gameState = new GameState(selectedShip, highScore, highScoreStore, controlScheme);
    } else if (gameState.returnToTitle) {
        Keyboard.clearActionKeys();
        MouseInput.clearButtons();
        SoundManager.stopThruster();
        titleScreen.setHighScore(highScore);
        titleScreen.setControlScheme(controlScheme);
        titleScreen.resetRequests();
        currentScreen = 'TITLE';
    }
}

function drawGame() {
    starfield.draw(ctx);
    if (currentScreen === 'TITLE') {
        titleScreen.draw(ctx);
    } else {
        gameState.draw(ctx);
    }

    if (showFps) {
        ctx.save();
        ctx.font = Assets.fontTiny;
        ctx.fillStyle = 'rgba(180, 255, 180, 0.784)';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(`FPS: ${fpsRate}`, 12, CONSTANTS.HEIGHT - 12);
        ctx.restore();
    }
}

function detectPlatform() {
    const ua = navigator.userAgent || '';
    const plat = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
    const combined = `${ua} ${plat}`.toLowerCase();
    if (combined.includes('mac')) return 'macos';
    if (combined.includes('win')) return 'windows';
    if (combined.includes('linux')) return 'linux';
    return 'jar';
}

function highlightPlatformDownload() {
    const platform = detectPlatform();
    const target = document.querySelector(`.dl-btn[data-platform="${platform}"]`);
    if (target) {
        target.classList.add('is-recommended');
    }
}

async function hydrateLatestReleaseLinks() {
    highlightPlatformDownload();
    try {
        const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
            headers: { Accept: 'application/vnd.github+json' }
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.tag_name && releaseTagEl) {
            releaseTagEl.textContent = data.tag_name;
            releaseTagEl.classList.remove('is-hidden');
        }
        const assets = Array.isArray(data.assets) ? data.assets : [];
        const mapAsset = (selector, matcher) => {
            const found = assets.find((a) => matcher(a.name || ''));
            const el = document.querySelector(selector);
            if (found && found.browser_download_url && el) {
                el.href = found.browser_download_url;
            }
        };
        mapAsset('.dl-btn[data-platform="macos"]', (n) => n.endsWith('-macos-arm64.dmg'));
        mapAsset('.dl-btn[data-platform="macos-intel"]', (n) => n.endsWith('-macos-x64.dmg'));
        mapAsset('.dl-btn[data-platform="windows"]', (n) => n.endsWith('-windows-x64.zip'));
        mapAsset('.dl-btn[data-platform="linux"]', (n) => n.endsWith('-linux-x64.tar.gz'));
        mapAsset('.dl-btn[data-platform="jar"]', (n) => n.endsWith('.jar'));
    } catch {
        // Fallback links already point to /releases/latest
        document.querySelectorAll('.dl-btn').forEach((el) => {
            if (!el.getAttribute('href')) el.href = RELEASES_URL;
        });
    }
}

function bindToolbarButtons() {
    if (btnMute) {
        btnMute.addEventListener('click', () => {
            SoundManager.unlock();
            SoundManager.toggleMute();
            syncToolbarUI();
            btnMute.blur();
        });
    }
    if (btnControls) {
        btnControls.addEventListener('click', () => {
            SoundManager.unlock();
            controlScheme = nextControlScheme(controlScheme);
            saveControlScheme(controlScheme);
            if (titleScreen) titleScreen.setControlScheme(controlScheme);
            if (gameState) gameState.setControlScheme(controlScheme);
            SoundManager.play('disparo');
            syncToolbarUI();
            btnControls.blur();
        });
    }
    if (btnFullscreen) {
        btnFullscreen.addEventListener('click', () => {
            SoundManager.unlock();
            if (!document.fullscreenElement) {
                stageEl.requestFullscreen?.().catch(() => {});
            } else {
                document.exitFullscreen?.().catch(() => {});
            }
            btnFullscreen.blur();
        });
        document.addEventListener('fullscreenchange', () => {
            btnFullscreen.textContent = document.fullscreenElement ? 'Exit Fullscreen' : 'Fullscreen';
        });
    }
    if (audioBadge) {
        audioBadge.addEventListener('click', () => {
            SoundManager.unlock().then(syncToolbarUI);
            audioBadge.blur();
            canvas.focus({ preventScroll: true });
        });
    }
}

async function boot() {
    configureCanvasResolution();
    window.addEventListener('resize', configureCanvasResolution);

    let assetDone = 0;
    let assetTotal = 41;
    let soundDone = 0;
    let soundTotal = 12;

    const updateProgress = () => {
        const pct = Math.min(100, Math.round(((assetDone + soundDone) / Math.max(1, assetTotal + soundTotal)) * 100));
        if (loadingBar) loadingBar.style.width = `${pct}%`;
        if (loadingLabel) loadingLabel.textContent = `Loading starfighters & space audio... ${pct}%`;
    };

    try {
        await Promise.all([
            Assets.loadAll((d, t) => {
                assetDone = d;
                assetTotal = t;
                updateProgress();
            }),
            SoundManager.preload((d, t) => {
                soundDone = d;
                soundTotal = t;
                updateProgress();
            })
        ]);
    } catch (err) {
        if (loadingLabel) {
            loadingLabel.textContent = `Could not load game assets: ${err.message}`;
        }
        return;
    }

    highScoreStore = new HighScoreStore();
    highScore = highScoreStore.getTopScore();
    starfield = new Starfield(CONSTANTS.WIDTH, CONSTANTS.HEIGHT);
    titleScreen = new TitleScreen(selectedShip, highScore, highScoreStore, controlScheme);

    Keyboard.isTextEntryActive = () => currentScreen === 'PLAYING' && Boolean(gameState && gameState.enteringName);
    SoundManager.onStateChange = syncToolbarUI;

    attachInputListeners(
        canvas,
        () => {
            SoundManager.unlock().then(syncToolbarUI);
        },
        () => {
            if (currentScreen === 'PLAYING' && gameState) {
                gameState.forcePause();
            }
        }
    );

    bindToolbarButtons();
    SoundManager.loopAmbient();
    syncToolbarUI();
    hydrateLatestReleaseLinks();

    if (loadingOverlay) {
        loadingOverlay.classList.add('is-hidden');
    }

    // 60 Hz fixed-timestep loop matching desktop GameWindow.java
    let lastTime = performance.now();
    let delta = 0;
    let frames = 0;
    let fpsClock = 0;

    function tick(now) {
        const elapsed = Math.min(Math.max(0, now - lastTime), MAX_ELAPSED_MS);
        delta = Math.min(delta + elapsed / CONSTANTS.FRAME_MS, 3.0);
        // Snap near-1.0 vsync jitter (60Hz / 120Hz ProMotion) to prevent dropped-frame micro-stutter
        if (delta >= 0.94 && delta <= 1.06) {
            delta = 1.0;
        }
        fpsClock += elapsed;
        lastTime = now;

        let updates = 0;
        while (delta >= 1.0 && updates < 3) {
            updateGame();
            delta -= 1.0;
            updates++;
        }

        if (updates > 0) {
            drawGame();
            frames++;
        }

        if (fpsClock >= 1000) {
            fpsRate = frames;
            frames = 0;
            fpsClock = 0;
        }

        requestAnimationFrame(tick);
    }

    drawGame();
    requestAnimationFrame(tick);
}

boot();
