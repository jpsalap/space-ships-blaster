package states;

public final class ScoreManager {
    public static final int UFO_BASE_SCORE = 150;
    public static final int COMBO_WINDOW = 96; // ~1.6 seconds at 60 FPS
    public static final int COMBO_TIER_2_KILLS = 4;
    public static final int COMBO_TIER_3_KILLS = 8;
    public static final int COMBO_TIER_4_KILLS = 14;
    public static final int INITIAL_EXTRA_LIFE_SCORE = 5000;
    public static final int INITIAL_EXTRA_LIFE_STEP = 7500;
    public static final int EXTRA_LIFE_STEP_INCREMENT = 2500;

    public static final class KillAward {
        public final int points;
        public final int multiplier;
        public final int extraLivesEarned;

        KillAward(int points, int multiplier, int extraLivesEarned) {
            this.points = points;
            this.multiplier = multiplier;
            this.extraLivesEarned = extraLivesEarned;
        }
    }

    private int score = 0;
    private int highScore = 0;
    private boolean newHighScore = false;
    private int nextExtraLifeScore = INITIAL_EXTRA_LIFE_SCORE;
    private int extraLifeStep = INITIAL_EXTRA_LIFE_STEP;
    private int comboKills = 0;
    private int comboTimer = 0;

    public ScoreManager(int initialHighScore) {
        this.highScore = Math.max(0, initialHighScore);
    }

    public void tick() {
        if (comboTimer > 0) {
            comboTimer--;
            if (comboTimer == 0) {
                comboKills = 0;
            }
        }
    }

    public void resetCombo() {
        comboKills = 0;
        comboTimer = 0;
    }

    public int getComboMultiplier() {
        if (comboKills >= COMBO_TIER_4_KILLS) return 4;
        if (comboKills >= COMBO_TIER_3_KILLS) return 3;
        if (comboKills >= COMBO_TIER_2_KILLS) return 2;
        return 1;
    }

    public int addScore(int value, boolean canAwardExtraLives) {
        score += value;
        if (score > highScore) {
            highScore = score;
            newHighScore = true;
        }
        int extraLives = 0;
        if (canAwardExtraLives) {
            while (score >= nextExtraLifeScore) {
                nextExtraLifeScore += extraLifeStep;
                extraLifeStep += EXTRA_LIFE_STEP_INCREMENT;
                extraLives++;
            }
        }
        return extraLives;
    }

    public KillAward registerKill(int basePoints, boolean canAwardExtraLives) {
        comboKills++;
        comboTimer = COMBO_WINDOW;
        int mult = getComboMultiplier();
        int awarded = basePoints * mult;
        int extraLives = addScore(awarded, canAwardExtraLives);
        return new KillAward(awarded, mult, extraLives);
    }

    public void syncHighScore(int storedTopScore) {
        highScore = Math.max(highScore, storedTopScore);
    }

    public int getScore() { return score; }
    public int getHighScore() { return highScore; }
    public boolean isNewHighScore() { return newHighScore; }
    public int getComboKills() { return comboKills; }
    public int getComboTimer() { return comboTimer; }
    public float getComboRatio() { return (float) comboTimer / COMBO_WINDOW; }
}
