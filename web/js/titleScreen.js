import { Assets } from './assets.js';
import { SoundManager } from './audio.js';
import {
    CONSTANTS,
    CONTROL_SCHEMES,
    SHIP_STYLES,
    brighter,
    drawRoundRect,
    nextControlScheme,
    nextShipStyle,
    prevShipStyle,
    rgba
} from './constants.js';
import { Keyboard, MouseInput } from './input.js';
import { saveControlScheme } from './storage.js';

export class TitleScreen {
    constructor(initialShip, highScore, highScoreStore, controlScheme) {
        this.selectedShip = initialShip || SHIP_STYLES[0];
        this.controlScheme = controlScheme || CONTROL_SCHEMES[0];
        this.highScoreStore = highScoreStore;
        const stored = highScoreStore ? highScoreStore.getTopScore() : 0;
        this.highScore = Math.max(highScore || 0, stored);
        this.tick = 0;
        this.showScores = false;
        this.startRequested = false;

        this.cardBounds = [];
        this.pillBounds = [];
        this.startPromptBounds = { x: 240, y: 526, w: 520, h: 42 };

        this.rocks = [];
        for (let i = 0; i < 7; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 0.4 + Math.random() * 1.1;
            const sprite = i % 2 === 0
                ? Assets.met_g[Math.floor(Math.random() * Assets.met_g.length)]
                : Assets.met_m[Math.floor(Math.random() * Assets.met_m.length)];
            this.rocks.push({
                x: Math.random() * CONSTANTS.WIDTH,
                y: Math.random() * CONSTANTS.HEIGHT,
                vx: Math.cos(a) * sp,
                vy: Math.sin(a) * sp,
                angle: Math.random() * Math.PI * 2,
                rotSpeed: (Math.random() < 0.5 ? 1 : -1) * (0.008 + Math.random() * 0.02),
                sprite
            });
        }
    }

    setHighScore(highScore) {
        const stored = this.highScoreStore ? this.highScoreStore.getTopScore() : 0;
        this.highScore = Math.max(this.highScore, highScore || 0, stored);
    }

    setControlScheme(scheme) {
        if (scheme) {
            this.controlScheme = scheme;
        }
    }

    resetRequests() {
        this.startRequested = false;
        this.showScores = false;
    }

    update() {
        this.tick++;
        for (const r of this.rocks) {
            r.x += r.vx;
            r.y += r.vy;
            r.angle += r.rotSpeed;
            const w = r.sprite.width;
            const h = r.sprite.height;
            if (r.x > CONSTANTS.WIDTH) r.x = -w;
            else if (r.x < -w) r.x = CONSTANTS.WIDTH;
            if (r.y > CONSTANTS.HEIGHT) r.y = -h;
            else if (r.y < -h) r.y = CONSTANTS.HEIGHT;
        }

        if (Keyboard.scoresPressed) {
            this.showScores = !this.showScores;
            return;
        }

        if (this.showScores) {
            if (Keyboard.escapePressed || Keyboard.enterPressed || Keyboard.shootPressed || MouseInput.clickedPoint) {
                this.showScores = false;
            }
            return;
        }

        // Mouse click support on ship cards, control pills, and play prompt
        const click = MouseInput.clickedPoint;
        if (click) {
            for (const card of this.cardBounds) {
                if (this.hitTest(click, card)) {
                    if (this.selectedShip !== card.style) {
                        this.selectedShip = card.style;
                        SoundManager.play('disparo');
                    } else {
                        this.startRequested = true;
                    }
                    return;
                }
            }
            for (const pill of this.pillBounds) {
                if (this.hitTest(click, pill)) {
                    this.controlScheme = pill.scheme;
                    saveControlScheme(this.controlScheme);
                    SoundManager.play('disparo');
                    return;
                }
            }
            if (this.hitTest(click, this.startPromptBounds)) {
                this.startRequested = true;
                return;
            }
        }

        if (Keyboard.leftPressed) {
            this.selectedShip = prevShipStyle(this.selectedShip);
            SoundManager.play('disparo');
        } else if (Keyboard.rightPressed) {
            this.selectedShip = nextShipStyle(this.selectedShip);
            SoundManager.play('disparo');
        }

        if (Keyboard.controlsPressed) {
            this.controlScheme = nextControlScheme(this.controlScheme);
            saveControlScheme(this.controlScheme);
            SoundManager.play('disparo');
        }

        if (Keyboard.enterPressed || Keyboard.shootPressed) {
            this.startRequested = true;
        }
    }

    hitTest(pt, rect) {
        return pt.x >= rect.x && pt.x <= rect.x + rect.w && pt.y >= rect.y && pt.y <= rect.y + rect.h;
    }

    isPointerHoveringInteractive() {
        if (!MouseInput.inside) return false;
        if (this.showScores) return true;
        const pt = { x: MouseInput.x, y: MouseInput.y };
        for (const card of this.cardBounds) {
            if (this.hitTest(pt, card)) return true;
        }
        for (const pill of this.pillBounds) {
            if (this.hitTest(pt, pill)) return true;
        }
        return this.hitTest(pt, this.startPromptBounds);
    }

    draw(ctx) {
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';

        // Ambient spinning asteroids
        for (const r of this.rocks) {
            ctx.save();
            ctx.translate(r.x + r.sprite.width / 2, r.y + r.sprite.height / 2);
            ctx.rotate(r.angle);
            ctx.drawImage(r.sprite, -r.sprite.width / 2, -r.sprite.height / 2);
            ctx.restore();
        }

        // Subtle dark veil for legibility
        ctx.fillStyle = 'rgba(4, 6, 16, 0.451)';
        ctx.fillRect(0, 0, CONSTANTS.WIDTH, CONSTANTS.HEIGHT);

        const accent = this.selectedShip.accent;

        // Title with glow
        ctx.font = Assets.fontTitle;
        this.drawGlowingCentered(ctx, 'SPACE SHIPS', 112, accent, { r: 255, g: 255, b: 255 });
        ctx.font = Assets.fontBig;
        this.drawGlowingCentered(ctx, 'BLASTER', 164, accent, brighter(accent));

        if (this.highScore > 0) {
            ctx.font = Assets.fontSmall;
            ctx.fillStyle = 'rgb(255, 215, 90)';
            this.drawCentered(ctx, `HIGH SCORE: ${this.highScore}`, 200);
        }

        // Ship picker header
        ctx.font = Assets.fontSmall;
        ctx.fillStyle = 'rgb(195, 210, 235)';
        this.drawCentered(ctx, 'SELECT YOUR STARFIGHTER  -  A / D  OR  CLICK', 242);

        // 3 ship cards
        const cardW = 225;
        const cardH = 248;
        const gap = 30;
        const totalW = SHIP_STYLES.length * cardW + (SHIP_STYLES.length - 1) * gap;
        const startX = Math.floor((CONSTANTS.WIDTH - totalW) / 2);
        const cardY = 262;
        this.cardBounds = [];

        for (let i = 0; i < SHIP_STYLES.length; i++) {
            const style = SHIP_STYLES[i];
            const isSel = style === this.selectedShip;
            const cx = startX + i * (cardW + gap);
            const midX = cx + cardW / 2;
            const c = style.accent;
            this.cardBounds.push({ x: cx, y: cardY, w: cardW, h: cardH, style });

            ctx.fillStyle = isSel ? rgba(c, 42 / 255) : 'rgba(12, 16, 32, 0.588)';
            drawRoundRect(ctx, cx, cardY, cardW, cardH, 18);
            ctx.fill();

            ctx.lineWidth = isSel ? 2.5 : 1.2;
            ctx.strokeStyle = isSel ? rgba(c, 1) : 'rgba(90, 105, 135, 0.471)';
            drawRoundRect(ctx, cx, cardY, cardW, cardH, 18);
            ctx.stroke();

            const laserImg = Assets[style.laserKey];
            const bob = isSel ? Math.floor(Math.sin(this.tick * 0.1) * 3) : 0;
            const laserH = 34;
            ctx.drawImage(laserImg, midX - laserImg.width / 2, cardY + 14 + bob, laserImg.width, laserH);

            const shipImg = Assets[style.shipKey];
            const sw = isSel ? 76 : 62;
            const sh = isSel ? 76 : 62;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(shipImg, midX - sw / 2, cardY + 95 - sh / 2 + bob, sw, sh);

            ctx.font = Assets.fontSmall;
            ctx.fillStyle = isSel ? '#FFFFFF' : 'rgb(165, 180, 205)';
            const nameW = ctx.measureText(style.displayName).width;
            ctx.fillText(style.displayName, midX - nameW / 2, cardY + 150);

            ctx.font = Assets.fontTiny;
            ctx.fillStyle = isSel ? rgba(brighter(c), 1) : 'rgb(120, 135, 165)';
            const tagW = ctx.measureText(style.roleTag).width;
            ctx.fillText(style.roleTag, midX - tagW / 2, cardY + 168);

            this.drawStatRow(ctx, cx + 22, cardY + 188, 'SPD', style.speedRating, c, isSel);
            this.drawStatRow(ctx, cx + 22, cardY + 207, 'FIRE', style.fireRating, c, isSel);
            this.drawStatRow(ctx, cx + 22, cardY + 226, 'TURN', style.agilityRating, c, isSel);
        }

        // Pulsing Start Prompt
        const pulseAlpha = (140 + 115 * (0.5 + 0.5 * Math.sin(this.tick * 0.08))) / 255;
        ctx.font = Assets.fontMed;
        ctx.fillStyle = `rgba(255, 255, 255, ${pulseAlpha.toFixed(3)})`;
        this.drawCentered(ctx, 'PRESS ENTER OR SPACE TO PLAY', 554);

        // Control Scheme Selector pills
        this.drawControlSelector(ctx, 586, accent);

        // Active control hint & secondary shortcuts
        ctx.font = Assets.fontTiny;
        ctx.fillStyle = 'rgb(175, 192, 220)';
        this.drawCentered(ctx, this.controlScheme.hint, 638);

        ctx.fillStyle = 'rgb(125, 140, 168)';
        this.drawCentered(
            ctx,
            `H: TOP SCORES   |   P / ESC: PAUSE   |   M: ${SoundManager.isMuted() ? 'UNMUTE' : 'MUTE'}   |   F3: FPS`,
            666
        );

        if (this.showScores) {
            this.drawLeaderboardOverlay(ctx, accent);
        }

        ctx.restore();
    }

    drawControlSelector(ctx, y, accent) {
        ctx.font = Assets.fontTiny;
        const prefix = 'CONTROLS (C): ';
        const prefixW = ctx.measureText(prefix).width;
        const pillPadX = 14;
        const pillH = 24;
        const pillGap = 10;

        let totalW = prefixW;
        const pillWidths = CONTROL_SCHEMES.map((m) => ctx.measureText(m.label).width + pillPadX * 2);
        for (let i = 0; i < pillWidths.length; i++) {
            totalW += pillWidths[i];
            if (i < pillWidths.length - 1) totalW += pillGap;
        }

        let x = Math.floor((CONSTANTS.WIDTH - totalW) / 2);
        ctx.fillStyle = 'rgb(185, 200, 225)';
        ctx.fillText(prefix, x, y + 16);
        x += prefixW;

        this.pillBounds = [];
        for (let i = 0; i < CONTROL_SCHEMES.length; i++) {
            const mode = CONTROL_SCHEMES[i];
            const active = mode === this.controlScheme;
            const pw = pillWidths[i];
            this.pillBounds.push({ x, y, w: pw, h: pillH, scheme: mode });

            if (active) {
                ctx.fillStyle = rgba(accent, 60 / 255);
                drawRoundRect(ctx, x, y, pw, pillH, 10);
                ctx.fill();
                ctx.lineWidth = 1.8;
                ctx.strokeStyle = rgba(accent, 1);
                drawRoundRect(ctx, x, y, pw, pillH, 10);
                ctx.stroke();
                ctx.fillStyle = '#FFFFFF';
            } else {
                ctx.fillStyle = 'rgba(16, 22, 42, 0.627)';
                drawRoundRect(ctx, x, y, pw, pillH, 10);
                ctx.fill();
                ctx.lineWidth = 1.0;
                ctx.strokeStyle = 'rgba(80, 95, 125, 0.51)';
                drawRoundRect(ctx, x, y, pw, pillH, 10);
                ctx.stroke();
                ctx.fillStyle = 'rgb(145, 160, 188)';
            }
            const lblW = ctx.measureText(mode.label).width;
            ctx.fillText(mode.label, x + (pw - lblW) / 2, y + 16);
            x += pw + pillGap;
        }
    }

    drawLeaderboardOverlay(ctx, accent) {
        ctx.fillStyle = 'rgba(4, 6, 16, 0.804)';
        ctx.fillRect(0, 0, CONSTANTS.WIDTH, CONSTANTS.HEIGHT);

        const panelW = 620;
        const panelH = 330;
        const px = Math.floor((CONSTANTS.WIDTH - panelW) / 2);
        const py = Math.floor((CONSTANTS.HEIGHT - panelH) / 2);

        ctx.fillStyle = 'rgba(12, 18, 36, 0.933)';
        drawRoundRect(ctx, px, py, panelW, panelH, 18);
        ctx.fill();
        ctx.lineWidth = 2.0;
        ctx.strokeStyle = rgba(accent, 1);
        drawRoundRect(ctx, px, py, panelW, panelH, 18);
        ctx.stroke();

        ctx.font = Assets.fontMed;
        ctx.fillStyle = '#FFFFFF';
        this.drawCentered(ctx, 'TOP 5 PILOTS', py + 46);

        const entries = this.highScoreStore ? this.highScoreStore.getEntries() : [];
        if (entries.length === 0) {
            ctx.font = Assets.fontSmall;
            ctx.fillStyle = 'rgb(165, 180, 205)';
            this.drawCentered(ctx, 'NO SCORES RECORDED YET', py + 170);
        } else {
            ctx.font = Assets.fontTiny;
            ctx.fillStyle = 'rgb(135, 155, 185)';
            ctx.fillText('PILOT', px + 34, py + 82);
            ctx.fillText('SCORE', px + 260, py + 82);
            ctx.fillText('WAVE', px + 380, py + 82);
            ctx.fillText('SHIP', px + 460, py + 82);

            for (let i = 0; i < entries.length; i++) {
                const e = entries[i];
                const ry = py + 114 + i * 36;
                ctx.font = Assets.fontSmall;
                ctx.fillStyle = i === 0 ? 'rgb(255, 215, 80)' : '#FFFFFF';
                ctx.fillText(`#${i + 1}  ${e.playerName}`, px + 34, ry);
                ctx.fillText(String(e.score), px + 260, ry);
                ctx.fillStyle = i === 0 ? 'rgb(255, 215, 80)' : 'rgb(165, 185, 215)';
                ctx.fillText(`W${e.wave}`, px + 380, ry);
                ctx.font = Assets.fontTiny;
                ctx.fillText(e.shipName, px + 460, ry);
            }
        }

        ctx.font = Assets.fontTiny;
        ctx.fillStyle = 'rgb(165, 180, 205)';
        this.drawCentered(ctx, 'PRESS H, ESC, OR CLICK TO CLOSE', py + panelH - 22);
    }

    drawStatRow(ctx, x, y, label, rating, accent, selected) {
        ctx.font = Assets.fontTiny;
        ctx.fillStyle = selected ? 'rgb(210, 222, 240)' : 'rgb(130, 145, 170)';
        ctx.fillText(label, x, y);

        const barX = x + 58;
        const segW = 20;
        const segH = 7;
        const segGap = 5;
        for (let s = 0; s < 5; s++) {
            const sx = barX + s * (segW + segGap);
            if (s < rating) {
                ctx.fillStyle = selected ? rgba(accent, 1) : rgba(accent, 130 / 255);
            } else {
                ctx.fillStyle = 'rgba(45, 55, 78, 0.627)';
            }
            drawRoundRect(ctx, sx, y - 8, segW, segH, 3);
            ctx.fill();
        }
    }

    drawGlowingCentered(ctx, text, y, glow, fill) {
        const x = (CONSTANTS.WIDTH - ctx.measureText(text).width) / 2;
        ctx.fillStyle = rgba(glow, 75 / 255);
        ctx.fillText(text, x - 2, y + 2);
        ctx.fillText(text, x + 2, y + 2);
        ctx.fillText(text, x, y + 3);
        ctx.fillStyle = rgba(fill, 1);
        ctx.fillText(text, x, y);
    }

    drawCentered(ctx, text, y) {
        const x = (CONSTANTS.WIDTH - ctx.measureText(text).width) / 2;
        ctx.fillText(text, x, y);
    }
}
