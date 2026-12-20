import { CONTROL_SCHEMES, SHIP_STYLES, controlSchemeFromId } from './constants.js';

const SCORES_KEY = 'space_ships_blaster_scores_v1';
const PREFS_KEY = 'space_ships_blaster_prefs_v1';

export class HighScoreStore {
    static MAX_ENTRIES = 5;
    static MAX_NAME_LEN = 10;

    constructor() {
        this.entries = [];
        this.lastPlayerName = '';
        this.load();
    }

    static sanitizeName(raw) {
        if (!raw) return 'PILOT';
        const up = String(raw).trim().toUpperCase();
        let out = '';
        for (let i = 0; i < up.length && out.length < HighScoreStore.MAX_NAME_LEN; i++) {
            const ch = up[i];
            if ((ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9') || ch === ' ' || ch === '-' || ch === '_') {
                out += ch;
            }
        }
        const cleaned = out.trim();
        return cleaned.length === 0 ? 'PILOT' : cleaned;
    }

    static compareEntries(a, b) {
        if (b.score !== a.score) return b.score - a.score;
        return b.wave - a.wave;
    }

    load() {
        this.entries = [];
        try {
            const raw = window.localStorage.getItem(SCORES_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                for (const item of parsed) {
                    const score = parseInt(item.score, 10);
                    const wave = parseInt(item.wave, 10);
                    const shipName = String(item.shipName || SHIP_STYLES[0].displayName).trim();
                    const playerName = HighScoreStore.sanitizeName(item.playerName || 'PILOT');
                    if (score > 0 && wave > 0) {
                        this.entries.push({ playerName, score, wave, shipName });
                    }
                }
                this.entries.sort(HighScoreStore.compareEntries);
                this.entries = this.entries.slice(0, HighScoreStore.MAX_ENTRIES);
                if (this.entries.length > 0) {
                    this.lastPlayerName = this.entries[0].playerName;
                }
            }
        } catch {
            // Ignore localStorage restrictions or malformed data
        }
    }

    save() {
        try {
            window.localStorage.setItem(SCORES_KEY, JSON.stringify(this.entries));
        } catch {
            // Ignore write errors in private/restricted browsers
        }
    }

    qualifies(score, wave = 1) {
        if (score <= 0) return false;
        if (this.entries.length < HighScoreStore.MAX_ENTRIES) return true;
        const candidate = { score, wave: Math.max(1, wave) };
        return HighScoreStore.compareEntries(candidate, this.entries[HighScoreStore.MAX_ENTRIES - 1]) < 0;
    }

    record(playerName, score, wave, ship) {
        if (score <= 0) return 0;
        const cleanName = HighScoreStore.sanitizeName(playerName);
        this.lastPlayerName = cleanName;
        const shipName = ship ? ship.displayName : SHIP_STYLES[0].displayName;
        const candidate = {
            playerName: cleanName,
            score,
            wave: Math.max(1, wave),
            shipName
        };
        this.entries.push(candidate);
        this.entries.sort(HighScoreStore.compareEntries);
        const rank = this.entries.indexOf(candidate) + 1;
        this.entries = this.entries.slice(0, HighScoreStore.MAX_ENTRIES);
        if (rank <= HighScoreStore.MAX_ENTRIES) {
            this.save();
            return rank;
        }
        return 0;
    }

    getLastPlayerName() {
        return this.lastPlayerName;
    }

    getTopScore() {
        return this.entries.length === 0 ? 0 : this.entries[0].score;
    }

    getEntries() {
        return this.entries.slice();
    }
}

export function loadSavedControlScheme() {
    try {
        const raw = window.localStorage.getItem(PREFS_KEY);
        if (!raw) return CONTROL_SCHEMES[0];
        const parsed = JSON.parse(raw);
        return controlSchemeFromId(parsed.controls);
    } catch {
        return CONTROL_SCHEMES[0];
    }
}

export function saveControlScheme(scheme) {
    if (!scheme) return;
    try {
        window.localStorage.setItem(PREFS_KEY, JSON.stringify({ controls: scheme.id }));
    } catch {
        // Ignore storage errors
    }
}
