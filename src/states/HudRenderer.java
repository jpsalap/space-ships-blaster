package states;

import GameObjects.Constantes;
import GameObjects.Jugador;
import GameObjects.PowerUp;
import GameObjects.ShipStyle;
import graphics.Assets;
import input.ControlScheme;
import input.MouseInput;
import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.FontMetrics;
import java.awt.Graphics2D;
import java.awt.Stroke;
import java.util.List;
import main.HighScoreStore;
import main.Sonidos;

public final class HudRenderer {
    public void render(Graphics2D g2d, Estado_juego state) {
        drawScoreHud(g2d, state);
        drawLivesHud(g2d, state);
        drawPowerUpAndDashBars(g2d, state);
        drawWaveHud(g2d, state);

        if (state.getControlScheme() == ControlScheme.MOUSE_AIM
                && !state.isPaused()
                && !state.isGameOver()
                && MouseInput.inside) {
            drawMouseCrosshair(g2d, state.getShipStyle());
        }

        if (state.getWaveManager().isBannerActive() && !state.isGameOver()) {
            drawWaveBanner(g2d, state);
        }
        if (state.isPaused() && !state.isGameOver()) {
            drawPaused(g2d, state);
        }
        if (state.isGameOver()) {
            drawGameOver(g2d, state);
        }
    }

    private void drawLivesHud(Graphics2D g, Estado_juego state) {
        int x = 25;
        int y = 20;
        g.drawImage(state.getShipStyle().getLifeTexture(), x, y, null);
        g.drawImage(Assets.num[10], x + 40, y + 7, null);
        String liveToString = Integer.toString(Math.max(0, state.getLives()));
        int dx = x + 62;
        for (int i = 0; i < liveToString.length(); i++) {
            int numero = Integer.parseInt(liveToString.substring(i, i + 1));
            g.drawImage(Assets.num[numero], dx, y + 7, null);
            dx += 20;
        }
    }

    private void drawScoreHud(Graphics2D g, Estado_juego state) {
        ScoreManager sm = state.getScoreManager();
        String scoreToString = Integer.toString(sm.getScore());
        int digitStep = 20;
        int totalWidth = scoreToString.length() * digitStep;
        int startX = Constantes.WIDTH - 25 - totalWidth;
        int y = 24;
        for (int i = 0; i < scoreToString.length(); i++) {
            g.drawImage(Assets.num[Integer.parseInt(scoreToString.substring(i, i + 1))], startX + i * digitStep, y, null);
        }
        int highScore = sm.getHighScore();
        if (highScore > 0) {
            g.setFont(Assets.fontTiny);
            g.setColor(new Color(175, 190, 215, 200));
            String hi = "HI " + highScore;
            FontMetrics fm = g.getFontMetrics();
            g.drawString(hi, Constantes.WIDTH - 25 - fm.stringWidth(hi), y + 36);
        }
        int mult = sm.getComboMultiplier();
        if (sm.getComboTimer() > 0 && mult > 1 && !state.isGameOver()) {
            Color c = (mult >= 3) ? new Color(255, 120, 240) : new Color(100, 235, 255);
            g.setFont(Assets.fontSmall);
            g.setColor(c);
            String comboTxt = "COMBO x" + mult;
            FontMetrics fm = g.getFontMetrics();
            int cx = Constantes.WIDTH - 25 - fm.stringWidth(comboTxt);
            int cy = y + 60;
            g.drawString(comboTxt, cx, cy);

            int barW = fm.stringWidth(comboTxt);
            float ratio = sm.getComboRatio();
            g.setColor(new Color(20, 28, 48, 190));
            g.fillRoundRect(cx, cy + 5, barW, 5, 3, 3);
            g.setColor(c);
            g.fillRoundRect(cx, cy + 5, Math.max(2, (int) (barW * ratio)), 5, 3, 3);
        }
    }

    private void drawPowerUpAndDashBars(Graphics2D g2d, Estado_juego state) {
        Jugador player = state.getJugador();
        if (player == null || state.isGameOver()) return;
        int x = 25;
        int y = 66;
        Color dashColor = player.isDashReady()
            ? state.getShipStyle().getAccentColor().brighter()
            : new Color(110, 125, 155);
        String dashKey = (state.getControlScheme() == ControlScheme.MOUSE_AIM) ? "R-CLICK / SHIFT" : "SHIFT";
        String dashLabel = player.isDashReady() ? "DASH READY (" + dashKey + ")" : "DASH";
        drawStatusBar(g2d, x, y, dashLabel, player.getDashCooldownRatio(), dashColor);
        y += 24;

        if (player.hasShield()) {
            drawStatusBar(g2d, x, y, "SHIELD", player.getShieldRatio(), PowerUp.Type.SHIELD.color);
            y += 24;
        }
        if (player.hasRapidFire()) {
            drawStatusBar(g2d, x, y, "RAPID FIRE", player.getRapidFireRatio(), PowerUp.Type.RAPID_FIRE.color);
            y += 24;
        }
        if (player.hasSpreadShot()) {
            drawStatusBar(g2d, x, y, "TRIPLE SHOT", player.getSpreadShotRatio(), PowerUp.Type.SPREAD_SHOT.color);
        }
    }

    private void drawStatusBar(Graphics2D g2d, int x, int y, String label, float ratio, Color c) {
        int barW = 112;
        int barH = 6;
        g2d.setFont(Assets.fontTiny);
        g2d.setColor(c);
        g2d.drawString(label, x, y);
        g2d.setColor(new Color(20, 28, 48, 190));
        g2d.fillRoundRect(x, y + 4, barW, barH, 4, 4);
        g2d.setColor(c);
        g2d.fillRoundRect(x, y + 4, Math.max(2, (int) (barW * Math.min(1f, Math.max(0f, ratio)))), barH, 4, 4);
    }

    private void drawWaveHud(Graphics2D g2d, Estado_juego state) {
        g2d.setFont(Assets.fontSmall);
        g2d.setColor(new Color(185, 205, 235, 210));
        drawCenteredString(g2d, "WAVE " + state.getWave(), 42);
        if (Sonidos.isMuted()) {
            g2d.setFont(Assets.fontTiny);
            g2d.setColor(new Color(235, 110, 100, 210));
            drawCenteredString(g2d, "MUTED (M)", 62);
        }
    }

    private void drawWaveBanner(Graphics2D g2d, Estado_juego state) {
        WaveManager wm = state.getWaveManager();
        int wave = wm.getWave();
        double progress = 1.0 - (double) wm.getWaveBannerTimer() / WaveManager.WAVE_BANNER_DURATION;
        double fade;
        if (progress < 0.2) {
            fade = progress / 0.2;
        } else if (progress > 0.7) {
            fade = (1.0 - progress) / 0.3;
        } else {
            fade = 1.0;
        }
        int alpha = Math.min(255, Math.max(0, (int) (255 * fade)));
        Color accent = state.getShipStyle().getAccentColor();
        g2d.setFont(Assets.fontBig);
        g2d.setColor(new Color(accent.getRed(), accent.getGreen(), accent.getBlue(), alpha / 2));
        drawCenteredString(g2d, "WAVE " + wave, 192);
        g2d.setColor(new Color(255, 255, 255, alpha));
        drawCenteredString(g2d, "WAVE " + wave, 190);
        if (wave == WaveManager.UFO_START_WAVE) {
            g2d.setFont(Assets.fontSmall);
            g2d.setColor(new Color(245, 115, 255, alpha));
            drawCenteredString(g2d, "WARNING: ALIEN SAUCERS DETECTED", 224);
        }
    }

    private void drawMouseCrosshair(Graphics2D g2d, ShipStyle shipStyle) {
        int mx = MouseInput.x;
        int my = MouseInput.y;
        Color accent = shipStyle.getAccentColor();
        Stroke prev = g2d.getStroke();
        g2d.setStroke(new BasicStroke(1.6f));
        g2d.setColor(new Color(accent.getRed(), accent.getGreen(), accent.getBlue(), 210));
        int r = 10;
        g2d.drawOval(mx - r, my - r, r * 2, r * 2);
        g2d.drawLine(mx - r - 5, my, mx - 4, my);
        g2d.drawLine(mx + 4, my, mx + r + 5, my);
        g2d.drawLine(mx, my - r - 5, mx, my - 4);
        g2d.drawLine(mx, my + 4, mx, my + r + 5);
        g2d.setColor(Color.WHITE);
        g2d.fillOval(mx - 2, my - 2, 4, 4);
        g2d.setStroke(prev);
    }

    private void drawPaused(Graphics2D g2d, Estado_juego state) {
        g2d.setColor(new Color(4, 6, 16, 175));
        g2d.fillRect(0, 0, Constantes.WIDTH, Constantes.HEIGHT);

        ShipStyle shipStyle = state.getShipStyle();
        ControlScheme controlScheme = state.getControlScheme();
        int centerY = Constantes.HEIGHT / 2;
        g2d.setFont(Assets.fontBig);
        g2d.setColor(shipStyle.getAccentColor().brighter());
        drawCenteredString(g2d, "PAUSED", centerY - 60);

        g2d.setFont(Assets.fontSmall);
        g2d.setColor(Color.WHITE);
        drawCenteredString(g2d, "PRESS P OR ESC TO RESUME", centerY - 2);

        g2d.setColor(shipStyle.getAccentColor().brighter());
        drawCenteredString(g2d, "PRESS C FOR CONTROLS: " + controlScheme.getLabel(), centerY + 30);

        g2d.setFont(Assets.fontTiny);
        g2d.setColor(new Color(165, 185, 215));
        drawCenteredString(g2d, controlScheme.getHint(), centerY + 54);

        g2d.setFont(Assets.fontSmall);
        g2d.setColor(new Color(185, 195, 215));
        drawCenteredString(g2d, "PRESS ENTER FOR TITLE SCREEN", centerY + 92);

        g2d.setColor(new Color(145, 160, 185));
        drawCenteredString(g2d, "PRESS M TO " + (Sonidos.isMuted() ? "UNMUTE" : "MUTE") + " SOUND", centerY + 122);
    }

    private void drawGameOver(Graphics2D g2d, Estado_juego state) {
        g2d.setColor(new Color(4, 6, 16, 190));
        g2d.fillRect(0, 0, Constantes.WIDTH, Constantes.HEIGHT);

        ScoreManager sm = state.getScoreManager();
        int puntaje = sm.getScore();
        int highScore = sm.getHighScore();
        boolean newHighScore = sm.isNewHighScore();
        int wave = state.getWave();
        ShipStyle shipStyle = state.getShipStyle();

        int topY = 155;
        g2d.setFont(Assets.fontBig);
        g2d.setColor(new Color(235, 64, 52));
        drawCenteredString(g2d, "GAME OVER", topY);

        g2d.setFont(Assets.fontMed);
        g2d.setColor(Color.WHITE);
        drawCenteredString(g2d, "SCORE: " + puntaje + "   (WAVE " + wave + ")", topY + 52);

        if (state.isEnteringName()) {
            Color accent = shipStyle.getAccentColor();
            g2d.setFont(Assets.fontSmall);
            g2d.setColor(new Color(255, 215, 80));
            drawCenteredString(
                g2d,
                newHighScore ? "NEW #1 HIGH SCORE! ENTER YOUR PILOT NAME" : "TOP 5 SCORE! ENTER YOUR PILOT NAME",
                topY + 95
            );

            int boxW = 360;
            int boxH = 56;
            int bx = (Constantes.WIDTH - boxW) / 2;
            int by = topY + 122;

            g2d.setColor(new Color(14, 22, 42, 235));
            g2d.fillRoundRect(bx, by, boxW, boxH, 14, 14);
            g2d.setColor(accent);
            g2d.drawRoundRect(bx, by, boxW, boxH, 14, 14);

            String cursor = ((state.getNameBlinkTick() / 20) % 2 == 0) ? "_" : " ";
            String display = state.getPilotNameInput() + cursor;
            g2d.setFont(Assets.fontMed);
            g2d.setColor(Color.WHITE);
            drawCenteredString(g2d, display, by + 37);

            g2d.setFont(Assets.fontTiny);
            g2d.setColor(new Color(175, 195, 225));
            drawCenteredString(g2d, "SHIP: " + shipStyle.getDisplayName() + "   |   MAX " + HighScoreStore.MAX_NAME_LEN + " CHARS", by + 84);

            g2d.setFont(Assets.fontSmall);
            g2d.setColor(Color.WHITE);
            drawCenteredString(g2d, "PRESS ENTER TO SAVE   (ESC TO SKIP)", by + 122);
            return;
        }

        int leaderboardRank = state.getLeaderboardRank();
        g2d.setFont(Assets.fontSmall);
        if (newHighScore && puntaje > 0) {
            g2d.setColor(new Color(255, 215, 80));
            drawCenteredString(g2d, "NEW HIGH SCORE!", topY + 84);
        } else if (leaderboardRank > 0) {
            g2d.setColor(new Color(120, 235, 255));
            drawCenteredString(g2d, "RANK #" + leaderboardRank + " ON LEADERBOARD!", topY + 84);
        } else if (highScore > 0) {
            g2d.setColor(new Color(180, 195, 220));
            drawCenteredString(g2d, "BEST: " + highScore, topY + 84);
        }

        int nextY = topY + 130;
        HighScoreStore highScoreStore = state.getHighScoreStore();
        if (highScoreStore != null && !highScoreStore.getEntries().isEmpty()) {
            List<HighScoreStore.Entry> entries = highScoreStore.getEntries();
            int panelW = 540;
            int rowH = 28;
            int panelH = 42 + entries.size() * rowH;
            int px = (Constantes.WIDTH - panelW) / 2;
            int py = topY + 108;

            g2d.setColor(new Color(12, 18, 36, 200));
            g2d.fillRoundRect(px, py, panelW, panelH, 14, 14);
            g2d.setColor(new Color(90, 115, 160, 140));
            g2d.drawRoundRect(px, py, panelW, panelH, 14, 14);

            g2d.setFont(Assets.fontTiny);
            g2d.setColor(new Color(180, 200, 230));
            drawCenteredString(g2d, "TOP 5 PILOTS", py + 23);

            for (int i = 0; i < entries.size(); i++) {
                HighScoreStore.Entry e = entries.get(i);
                int ry = py + 50 + i * rowH;
                boolean isMine = (i + 1 == leaderboardRank && e.score == puntaje);
                g2d.setColor(isMine ? new Color(255, 220, 85) : new Color(220, 230, 245));
                g2d.drawString("#" + (i + 1) + "  " + e.playerName, px + 22, ry);
                g2d.drawString(Integer.toString(e.score), px + 215, ry);
                g2d.setColor(isMine ? new Color(255, 220, 85) : new Color(155, 175, 205));
                g2d.drawString("W" + e.wave, px + 325, ry);
                g2d.drawString(e.shipName, px + 390, ry);
            }
            nextY = py + panelH + 44;
        }

        g2d.setFont(Assets.fontSmall);
        g2d.setColor(Color.WHITE);
        drawCenteredString(g2d, "PRESS ENTER OR SPACE TO RESTART", nextY);

        g2d.setColor(new Color(185, 200, 225));
        drawCenteredString(g2d, "PRESS T FOR TITLE SCREEN", nextY + 30);

        g2d.setColor(new Color(145, 155, 175));
        drawCenteredString(g2d, "PRESS ESC TO QUIT", nextY + 60);
    }

    private void drawCenteredString(Graphics2D g2d, String text, int y) {
        FontMetrics fm = g2d.getFontMetrics();
        int x = (Constantes.WIDTH - fm.stringWidth(text)) / 2;
        g2d.drawString(text, x, y);
    }
}
