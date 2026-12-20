import { CONSTANTS } from './constants.js';

const PREVENT_KEYS = new Set([
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Space',
    'F3'
]);

class KeyboardState {
    constructor() {
        this.keys = new Set();
        this.prevKeys = new Set();
        this.pressedSinceUpdate = new Set();
        this.justPressed = new Set();
        this.typedBuffer = '';
        this.pendingBackspaces = 0;

        this.up = false;
        this.down = false;
        this.left = false;
        this.right = false;
        this.shoot = false;
        this.enter = false;
        this.escape = false;

        this.leftPressed = false;
        this.rightPressed = false;
        this.enterPressed = false;
        this.shootPressed = false;
        this.escapePressed = false;
        this.pausePressed = false;
        this.mutePressed = false;
        this.fpsPressed = false;
        this.titlePressed = false;
        this.dashPressed = false;
        this.scoresPressed = false;
        this.controlsPressed = false;

        this.frameTypedChars = '';
        this.frameBackspaces = 0;
        this.isTextEntryActive = () => false;
    }

    onKeyDown(e) {
        if (e.metaKey || e.ctrlKey || e.altKey) {
            return;
        }
        const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
        if ((tag === 'BUTTON' || tag === 'A') && (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter')) {
            return;
        }

        const code = e.code;
        const typing = this.isTextEntryActive();

        if (PREVENT_KEYS.has(code) || (typing && (code === 'Backspace' || code === 'Space'))) {
            e.preventDefault();
        }

        if (code === 'Backspace') {
            this.pendingBackspaces++;
        }

        // Ignore OS key-repeat for discrete gameplay/menu actions so held keys don't double-trigger across screens
        if (!e.repeat) {
            if (!this.keys.has(code)) {
                this.pressedSinceUpdate.add(code);
            }
            this.keys.add(code);
        }

        if (typing && e.key && e.key.length === 1) {
            const ch = e.key;
            if (
                (ch >= 'a' && ch <= 'z') ||
                (ch >= 'A' && ch <= 'Z') ||
                (ch >= '0' && ch <= '9') ||
                ch === ' ' ||
                ch === '-' ||
                ch === '_'
            ) {
                if (this.typedBuffer.length < 32) {
                    this.typedBuffer += ch.toUpperCase();
                }
            }
        }
    }

    onKeyUp(e) {
        this.keys.delete(e.code);
    }

    update() {
        this.justPressed.clear();
        for (const code of this.pressedSinceUpdate) {
            this.justPressed.add(code);
        }
        for (const code of this.keys) {
            if (!this.prevKeys.has(code)) {
                this.justPressed.add(code);
            }
        }
        this.pressedSinceUpdate.clear();
        this.prevKeys = new Set(this.keys);

        const k = (c) => this.keys.has(c);
        const jp = (c) => this.justPressed.has(c);

        this.up = k('ArrowUp') || k('KeyW');
        this.down = k('ArrowDown') || k('KeyS');
        this.left = k('ArrowLeft') || k('KeyA');
        this.right = k('ArrowRight') || k('KeyD');
        this.shoot = k('Space');
        this.enter = k('Enter') || k('NumpadEnter');
        this.escape = k('Escape');

        this.leftPressed = jp('ArrowLeft') || jp('KeyA');
        this.rightPressed = jp('ArrowRight') || jp('KeyD');
        this.enterPressed = jp('Enter') || jp('NumpadEnter');
        this.shootPressed = jp('Space');
        this.escapePressed = jp('Escape');
        this.pausePressed = jp('KeyP');
        this.mutePressed = jp('KeyM');
        this.fpsPressed = jp('F3');
        this.titlePressed = jp('KeyT');
        this.dashPressed = jp('ShiftLeft') || jp('ShiftRight');
        this.scoresPressed = jp('KeyH');
        this.controlsPressed = jp('KeyC');

        this.frameTypedChars = this.typedBuffer;
        this.typedBuffer = '';
        this.frameBackspaces = this.pendingBackspaces;
        this.pendingBackspaces = 0;
    }

    clearActionKeys() {
        const toClear = [
            'Space', 'Enter', 'NumpadEnter', 'Escape',
            'KeyP', 'KeyT', 'ShiftLeft', 'ShiftRight', 'KeyH', 'KeyC'
        ];
        for (const c of toClear) {
            this.keys.delete(c);
            this.prevKeys.delete(c);
            this.pressedSinceUpdate.delete(c);
            this.justPressed.delete(c);
        }
        this.shoot = false;
        this.enter = false;
        this.escape = false;
        this.shootPressed = false;
        this.enterPressed = false;
        this.escapePressed = false;
        this.pausePressed = false;
        this.titlePressed = false;
        this.dashPressed = false;
        this.scoresPressed = false;
        this.controlsPressed = false;
        this.typedBuffer = '';
        this.pendingBackspaces = 0;
        this.frameTypedChars = '';
        this.frameBackspaces = 0;
    }

    clearAllKeys() {
        this.keys.clear();
        this.prevKeys.clear();
        this.pressedSinceUpdate.clear();
        this.justPressed.clear();
        this.up = false;
        this.down = false;
        this.left = false;
        this.right = false;
        this.shoot = false;
        this.enter = false;
        this.escape = false;
        this.leftPressed = false;
        this.rightPressed = false;
        this.enterPressed = false;
        this.shootPressed = false;
        this.escapePressed = false;
        this.pausePressed = false;
        this.mutePressed = false;
        this.fpsPressed = false;
        this.titlePressed = false;
        this.dashPressed = false;
        this.scoresPressed = false;
        this.controlsPressed = false;
        this.typedBuffer = '';
        this.pendingBackspaces = 0;
        this.frameTypedChars = '';
        this.frameBackspaces = 0;
    }
}

class MouseState {
    constructor() {
        this.curX = 500;
        this.curY = 250;
        this.curInside = false;
        this.leftHeld = false;
        this.prevLeftHeld = false;
        this.leftPressQueued = false;
        this.rightHeld = false;
        this.prevRightHeld = false;
        this.rightClickQueued = false;
        this.leftClickQueued = null;

        this.x = 500;
        this.y = 250;
        this.inside = false;
        this.leftDown = false;
        this.leftPressed = false;
        this.rightPressed = false;
        this.clickedPoint = null;
    }

    onMouseDown(button, pt) {
        if (pt) {
            this.curX = pt.x;
            this.curY = pt.y;
            this.curInside = true;
        }
        if (button === 0) {
            this.leftHeld = true;
            this.leftPressQueued = true;
            if (pt) {
                this.leftClickQueued = pt;
            }
        } else if (button === 2) {
            this.rightHeld = true;
            this.rightClickQueued = true;
        }
    }

    onMouseUp(button) {
        if (button === 0) {
            this.leftHeld = false;
        } else if (button === 2) {
            this.rightHeld = false;
        }
    }

    toCanvasCoords(canvas, clientX, clientY) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
            return { x: this.curX, y: this.curY };
        }
        return {
            x: ((clientX - rect.left) / rect.width) * CONSTANTS.WIDTH,
            y: ((clientY - rect.top) / rect.height) * CONSTANTS.HEIGHT
        };
    }

    update() {
        this.x = this.curX;
        this.y = this.curY;
        this.inside = this.curInside;
        this.leftDown = this.leftHeld;
        this.leftPressed = this.leftPressQueued || this.leftClickQueued !== null || (this.leftHeld && !this.prevLeftHeld);
        this.leftPressQueued = false;
        this.prevLeftHeld = this.leftHeld;
        this.rightPressed = this.rightClickQueued || (this.rightHeld && !this.prevRightHeld);
        this.rightClickQueued = false;
        this.prevRightHeld = this.rightHeld;
        this.clickedPoint = this.leftClickQueued;
        this.leftClickQueued = null;
    }

    clearButtons() {
        this.leftHeld = false;
        this.prevLeftHeld = false;
        this.leftPressQueued = false;
        this.rightHeld = false;
        this.prevRightHeld = false;
        this.rightClickQueued = false;
        this.leftClickQueued = null;
        this.leftDown = false;
        this.leftPressed = false;
        this.rightPressed = false;
        this.clickedPoint = null;
    }
}

export const Keyboard = new KeyboardState();
export const MouseInput = new MouseState();

export function attachInputListeners(canvas, onFirstGesture, onBlur) {
    window.addEventListener('keydown', (e) => {
        if (onFirstGesture) onFirstGesture();
        Keyboard.onKeyDown(e);
    });

    window.addEventListener('keyup', (e) => {
        Keyboard.onKeyUp(e);
    });

    canvas.addEventListener('contextmenu', (e) => {
        e.preventDefault();
    });

    canvas.addEventListener('mousedown', (e) => {
        if (onFirstGesture) onFirstGesture();
        if (document.activeElement && document.activeElement !== canvas && document.activeElement.blur) {
            document.activeElement.blur();
        }
        canvas.focus({ preventScroll: true });
        const pt = MouseInput.toCanvasCoords(canvas, e.clientX, e.clientY);
        if (e.button === 2) {
            e.preventDefault();
        }
        MouseInput.onMouseDown(e.button, pt);
    });

    window.addEventListener('mouseup', (e) => {
        MouseInput.onMouseUp(e.button);
    });

    canvas.addEventListener('mousemove', (e) => {
        const pt = MouseInput.toCanvasCoords(canvas, e.clientX, e.clientY);
        MouseInput.curX = pt.x;
        MouseInput.curY = pt.y;
        MouseInput.curInside = true;
    });

    canvas.addEventListener('mouseenter', (e) => {
        const pt = MouseInput.toCanvasCoords(canvas, e.clientX, e.clientY);
        MouseInput.curX = pt.x;
        MouseInput.curY = pt.y;
        MouseInput.curInside = true;
    });

    canvas.addEventListener('mouseleave', () => {
        MouseInput.curInside = false;
    });

    const handleLostFocus = () => {
        Keyboard.clearAllKeys();
        MouseInput.clearButtons();
        if (onBlur) onBlur();
    };

    window.addEventListener('blur', handleLostFocus);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            handleLostFocus();
        }
    });
}
