import { Assets } from './assets.js';
import { SoundManager } from './audio.js';
import { CONSTANTS, brighter, drawRoundRect, rgba } from './constants.js';
import { MouseInput } from './input.js';
import { POWERUP_TYPES } from './powerup.js';
import { HighScoreStore } from './storage.js';
import { WaveManager } from './waveManager.js';

function drawCenteredString(ctx, text, y) {
    const x = (CONSTANTS.WIDTH - ctx.measureText(text).width) / 2;
    ctx.fillText(text, x, y);
}

function drawStatusBar(ctx, x, y, label, ratio, c) {
    const barW = 112;
    const barH = 6;
    ctx.font = Assets.fontTiny;
    ctx.fillStyle = rgba(c, 1);
    ctx.fillText(label, x, y);

    ctx.fillStyle = 'rgba(20, 28, 48, 0.745)';
    drawRoundRect(ctx, x, y + 4, barW, barH, 4);
    ctx.fill();

    const clamped = Math.min(1, Math.max(0, ratio));
    ctx.fillStyle = rgba(c, 1);
    drawRoundRect(ctx, x, y + 4, Math.max(2, Math.floor(barW * clamped)), barH, 4);
    ctx.fill();
}

function drawScoreHud(ctx, state) {
    const sm = state.scoreManager;
    const scoreStr = String(sm.score);
    const digitStep = 20;
    const totalWidth = scoreStr.length * digitStep;
    const startX = CONSTANTS.WIDTH - 25 - totalWidth;
    const y = 24;
    for (let i = 0; i < scoreStr.length; i++) {
        const digit = parseInt(scoreStr[i], 10);
        ctx.drawImage(Assets.num[digit], startX + i * digitStep, y);
    }
    if (sm.highScore > 0) {
        ctx.font = Assets.fontTiny;
        ctx.fillStyle = 'rgba(175, 190, 215, 0.784)';
        const hi = `HI ${sm.highScore}`;
        const w = ctx.measureText(hi).width;
        ctx.fillText(hi, CONSTANTS.WIDTH - 25 - w, y + 36);
    }
    const mult = sm.getComboMultiplier();
    if (sm.comboTimer > 0 && mult > 1 && !state.gameOver) {
        const c = mult >= 3 ? { r: 255, g: 120, b: 240 } : { r: 100, g: 235, b: 255 };
        ctx.font = Assets.fontSmall;
        ctx.fillStyle = rgba(c, 1);
        const comboTxt = `COMBO x${mult}`;
        const barW = ctx.measureText(comboTxt).width;
        const cx = CONSTANTS.WIDTH - 25 - barW;
        const cy = y + 60;
        ctx.fillText(comboTxt, cx, cy);

        const ratio = sm.getComboRatio();
        ctx.fillStyle = 'rgba(20, 28, 48, 0.745)';
        drawRoundRect(ctx, cx, cy + 5, barW, 5, 3);
        ctx.fill();
        ctx.fillStyle = rgba(c, 1);
        drawRoundRect(ctx, cx, cy + 5, Math.max(2, Math.floor(barW * ratio)), 5, 3);
        ctx.fill();
    }
}

function drawLivesHud(ctx, state) {
    const x = 25;
    const y = 20;
    ctx.drawImage(Assets[state.shipStyle.lifeKey], x, y);
    ctx.drawImage(Assets.num[10], x + 40, y + 7);
    const liveStr = String(Math.max(0, state.lives));
    let dx = x + 62;
    for (let i = 0; i < liveStr.length; i++) {
        const digit = parseInt(liveStr[i], 10);
        ctx.drawImage(Assets.num[digit], dx, y + 7);
        dx += 20;
    }
}

function drawPowerUpAndDashBars(ctx, state) {
    if (!state.player || state.gameOver) return;
    const x = 25;
    let y = 66;
    const dashColor = state.player.isDashReady()
        ? brighter(state.shipStyle.accent)
        : { r: 110, g: 125, b: 155 };
    const dashKey = state.controlScheme.id === 'MOUSE_AIM' ? 'R-CLICK / SHIFT' : 'SHIFT';
    const dashLabel = state.player.isDashReady() ? `DASH READY (${dashKey})` : 'DASH';
    drawStatusBar(ctx, x, y, dashLabel, state.player.getDashCooldownRatio(), dashColor);
    y += 24;

    if (state.player.hasShield()) {
        drawStatusBar(ctx, x, y, 'SHIELD', state.player.getShieldRatio(), POWERUP_TYPES[0].color);
        y += 24;
    }
    if (state.player.hasRapidFire()) {
        drawStatusBar(ctx, x, y, 'RAPID FIRE', state.player.getRapidFireRatio(), POWERUP_TYPES[1].color);
        y += 24;
    }
    if (state.player.hasSpreadShot()) {
        drawStatusBar(ctx, x, y, 'TRIPLE SHOT', state.player.getSpreadShotRatio(), POWERUP_TYPES[2].color);
    }
}

function drawWaveHud(ctx, state) {
    ctx.font = Assets.fontSmall;
    ctx.fillStyle = 'rgba(185, 205, 235, 0.824)';
    drawCenteredString(ctx, `WAVE ${state.wave}`, 42);
    if (SoundManager.isMuted()) {
        ctx.font = Assets.fontTiny;
        ctx.fillStyle = 'rgba(235, 110, 100, 0.824)';
        drawCenteredString(ctx, 'MUTED (M)', 62);
    }
}

function drawWaveBanner(ctx, state) {
    const wm = state.waveManager;
    const progress = 1.0 - wm.waveBannerTimer / WaveManager.WAVE_BANNER_DURATION;
    let fade;
    if (progress < 0.2) fade = progress / 0.2;
    else if (progress > 0.7) fade = (1.0 - progress) / 0.3;
    else fade = 1.0;
    const alpha = Math.min(1, Math.max(0, fade));
    const accent = state.shipStyle.accent;

    ctx.font = Assets.fontBig;
    ctx.fillStyle = rgba(accent, alpha * 0.5);
    drawCenteredString(ctx, `WAVE ${wm.wave}`, 192);
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
    drawCenteredString(ctx, `WAVE ${wm.wave}`, 190);

    if (wm.wave === WaveManager.UFO_START_WAVE) {
        ctx.font = Assets.fontSmall;
        ctx.fillStyle = `rgba(245, 115, 255, ${alpha.toFixed(3)})`;
        drawCenteredString(ctx, 'WARNING: ALIEN SAUCERS DETECTED', 224);
    }
}

function drawMouseCrosshair(ctx, shipStyle) {
    const mx = Math.floor(MouseInput.x);
    const my = Math.floor(MouseInput.y);
    const accent = shipStyle.accent;
    const r = 10;

    ctx.save();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = rgba(accent, 210 / 255);
    ctx.beginPath();
    ctx.arc(mx, my, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(mx - r - 5, my);
    ctx.lineTo(mx - 4, my);
    ctx.moveTo(mx + 4, my);
    ctx.lineTo(mx + r + 5, my);
    ctx.moveTo(mx, my - r - 5);
    ctx.lineTo(mx, my - 4);
    ctx.moveTo(mx, my + 4);
    ctx.lineTo(mx, my + r + 5);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(mx, my, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawPaused(ctx, state) {
    ctx.fillStyle = 'rgba(4, 6, 16, 0.686)';
    ctx.fillRect(0, 0, CONSTANTS.WIDTH, CONSTANTS.HEIGHT);

    const centerY = Math.floor(CONSTANTS.HEIGHT / 2);
    ctx.font = Assets.fontBig;
    ctx.fillStyle = rgba(brighter(state.shipStyle.accent), 1);
    drawCenteredString(ctx, 'PAUSED', centerY - 60);

    ctx.font = Assets.fontSmall;
    ctx.fillStyle = '#FFFFFF';
    drawCenteredString(ctx, 'PRESS P OR ESC TO RESUME', centerY - 2);

    ctx.fillStyle = rgba(brighter(state.shipStyle.accent), 1);
    drawCenteredString(ctx, `PRESS C FOR CONTROLS: ${state.controlScheme.label}`, centerY + 30);

    ctx.font = Assets.fontTiny;
    ctx.fillStyle = 'rgb(165, 185, 215)';
    drawCenteredString(ctx, state.controlScheme.hint, centerY + 54);

    ctx.font = Assets.fontSmall;
    ctx.fillStyle = 'rgb(185, 195, 215)';
    drawCenteredString(ctx, 'PRESS ENTER FOR TITLE SCREEN', centerY + 92);

    ctx.fillStyle = 'rgb(145, 160, 185)';
    drawCenteredString(ctx, `PRESS M TO ${SoundManager.isMuted() ? 'UNMUTE' : 'MUTE'} SOUND`, centerY + 122);
}

function drawGameOver(ctx, state) {
    ctx.fillStyle = 'rgba(4, 6, 16, 0.745)';
    ctx.fillRect(0, 0, CONSTANTS.WIDTH, CONSTANTS.HEIGHT);

    const sm = state.scoreManager;
    const score = sm.score;
    const highScore = sm.highScore;
    const newHighScore = sm.newHighScore;
    const wave = state.wave;

    const topY = 155;
    ctx.font = Assets.fontBig;
    ctx.fillStyle = 'rgb(235, 64, 52)';
    drawCenteredString(ctx, 'GAME OVER', topY);

    ctx.font = Assets.fontMed;
    ctx.fillStyle = '#FFFFFF';
    drawCenteredString(ctx, `SCORE: ${score}   (WAVE ${wave})`, topY + 52);

    if (state.enteringName) {
        const accent = state.shipStyle.accent;
        ctx.font = Assets.fontSmall;
        ctx.fillStyle = 'rgb(255, 215, 80)';
        drawCenteredString(
            ctx,
            newHighScore ? 'NEW #1 HIGH SCORE! ENTER YOUR PILOT NAME' : 'TOP 5 SCORE! ENTER YOUR PILOT NAME',
            topY + 95
        );

        const boxW = 360;
        const boxH = 56;
        const bx = Math.floor((CONSTANTS.WIDTH - boxW) / 2);
        const by = topY + 122;

        ctx.fillStyle = 'rgba(14, 22, 42, 0.922)';
        drawRoundRect(ctx, bx, by, boxW, boxH, 14);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = rgba(accent, 1);
        drawRoundRect(ctx, bx, by, boxW, boxH, 14);
        ctx.stroke();

        const cursor = Math.floor(state.nameBlinkTick / 20) % 2 === 0 ? '_' : ' ';
        ctx.font = Assets.fontMed;
        ctx.fillStyle = '#FFFFFF';
        drawCenteredString(ctx, `${state.pilotNameInput}${cursor}`, by + 37);

        ctx.font = Assets.fontTiny;
        ctx.fillStyle = 'rgb(175, 195, 225)';
        drawCenteredString(
            ctx,
            `SHIP: ${state.shipStyle.displayName}   |   MAX ${HighScoreStore.MAX_NAME_LEN} CHARS`,
            by + 84
        );

        ctx.font = Assets.fontSmall;
        ctx.fillStyle = '#FFFFFF';
        drawCenteredString(ctx, 'PRESS ENTER TO SAVE   (ESC TO SKIP)', by + 122);
        return;
    }

    ctx.font = Assets.fontSmall;
    if (newHighScore && score > 0) {
        ctx.fillStyle = 'rgb(255, 215, 80)';
        drawCenteredString(ctx, 'NEW HIGH SCORE!', topY + 84);
    } else if (state.leaderboardRank > 0) {
        ctx.fillStyle = 'rgb(120, 235, 255)';
        drawCenteredString(ctx, `RANK #${state.leaderboardRank} ON LEADERBOARD!`, topY + 84);
    } else if (highScore > 0) {
        ctx.fillStyle = 'rgb(180, 195, 220)';
        drawCenteredString(ctx, `BEST: ${highScore}`, topY + 84);
    }

    let nextY = topY + 130;
    const entries = state.highScoreStore ? state.highScoreStore.getEntries() : [];
    if (entries.length > 0) {
        const panelW = 540;
        const rowH = 28;
        const panelH = 42 + entries.length * rowH;
        const px = Math.floor((CONSTANTS.WIDTH - panelW) / 2);
        const py = topY + 108;

        ctx.fillStyle = 'rgba(12, 18, 36, 0.784)';
        drawRoundRect(ctx, px, py, panelW, panelH, 14);
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = 'rgba(90, 115, 160, 0.549)';
        drawRoundRect(ctx, px, py, panelW, panelH, 14);
        ctx.stroke();

        ctx.font = Assets.fontTiny;
        ctx.fillStyle = 'rgb(180, 200, 230)';
        drawCenteredString(ctx, 'TOP 5 PILOTS', py + 23);

        for (let i = 0; i < entries.length; i++) {
            const e = entries[i];
            const ry = py + 50 + i * rowH;
            const isMine = i + 1 === state.leaderboardRank && e.score === score;
            ctx.fillStyle = isMine ? 'rgb(255, 220, 85)' : 'rgb(220, 230, 245)';
            ctx.fillText(`#${i + 1}  ${e.playerName}`, px + 22, ry);
            ctx.fillText(String(e.score), px + 215, ry);
            ctx.fillStyle = isMine ? 'rgb(255, 220, 85)' : 'rgb(155, 175, 205)';
            ctx.fillText(`W${e.wave}`, px + 325, ry);
            ctx.fillText(e.shipName, px + 390, ry);
        }
        nextY = py + panelH + 44;
    }

    ctx.font = Assets.fontSmall;
    ctx.fillStyle = '#FFFFFF';
    drawCenteredString(ctx, 'PRESS ENTER OR SPACE TO RESTART', nextY);

    ctx.fillStyle = 'rgb(185, 200, 225)';
    drawCenteredString(ctx, 'PRESS T OR ESC FOR TITLE SCREEN', nextY + 30);
}

export function renderHud(ctx, state) {
    drawScoreHud(ctx, state);
    drawLivesHud(ctx, state);
    drawPowerUpAndDashBars(ctx, state);
    drawWaveHud(ctx, state);

    if (state.controlScheme.id === 'MOUSE_AIM' && !state.paused && !state.gameOver && MouseInput.inside) {
        drawMouseCrosshair(ctx, state.shipStyle);
    }

    if (state.waveManager.isBannerActive() && !state.gameOver) {
        drawWaveBanner(ctx, state);
    }
    if (state.paused && !state.gameOver) {
        drawPaused(ctx, state);
    }
    if (state.gameOver) {
        drawGameOver(ctx, state);
    }
}
