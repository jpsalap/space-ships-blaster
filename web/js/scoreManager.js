export class ScoreManager {
    static UFO_BASE_SCORE = 150;
    static COMBO_WINDOW = 96; // ~1.6s at 60 FPS
    static COMBO_TIER_2_KILLS = 4;
    static COMBO_TIER_3_KILLS = 8;
    static COMBO_TIER_4_KILLS = 14;
    static INITIAL_EXTRA_LIFE_SCORE = 5000;
    static INITIAL_EXTRA_LIFE_STEP = 7500;
    static EXTRA_LIFE_STEP_INCREMENT = 2500;

    constructor(initialHighScore = 0) {
        this.score = 0;
        this.highScore = Math.max(0, initialHighScore || 0);
        this.newHighScore = false;
        this.nextExtraLifeScore = ScoreManager.INITIAL_EXTRA_LIFE_SCORE;
        this.extraLifeStep = ScoreManager.INITIAL_EXTRA_LIFE_STEP;
        this.comboKills = 0;
        this.comboTimer = 0;
    }

    tick() {
        if (this.comboTimer > 0) {
            this.comboTimer--;
            if (this.comboTimer === 0) {
                this.comboKills = 0;
            }
        }
    }

    resetCombo() {
        this.comboKills = 0;
        this.comboTimer = 0;
    }

    getComboMultiplier() {
        if (this.comboKills >= ScoreManager.COMBO_TIER_4_KILLS) return 4;
        if (this.comboKills >= ScoreManager.COMBO_TIER_3_KILLS) return 3;
        if (this.comboKills >= ScoreManager.COMBO_TIER_2_KILLS) return 2;
        return 1;
    }

    getComboRatio() {
        return this.comboTimer / ScoreManager.COMBO_WINDOW;
    }

    addScore(value, canAwardExtraLives) {
        this.score += value;
        if (this.score > this.highScore) {
            this.highScore = this.score;
            this.newHighScore = true;
        }
        let extraLives = 0;
        if (canAwardExtraLives) {
            while (this.score >= this.nextExtraLifeScore) {
                this.nextExtraLifeScore += this.extraLifeStep;
                this.extraLifeStep += ScoreManager.EXTRA_LIFE_STEP_INCREMENT;
                extraLives++;
            }
        }
        return extraLives;
    }

    registerKill(basePoints, canAwardExtraLives) {
        this.comboKills++;
        this.comboTimer = ScoreManager.COMBO_WINDOW;
        const multiplier = this.getComboMultiplier();
        const points = basePoints * multiplier;
        const extraLivesEarned = this.addScore(points, canAwardExtraLives);
        return { points, multiplier, extraLivesEarned };
    }

    syncHighScore(storedTopScore) {
        this.highScore = Math.max(this.highScore, storedTopScore || 0);
    }
}
