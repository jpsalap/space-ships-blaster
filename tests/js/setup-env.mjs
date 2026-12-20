// Cross-runtime (Node.js & JavaScriptCore) headless test environment setup
const storageMap = new Map();

const mockLocalStorage = {
    getItem(key) {
        return storageMap.has(key) ? storageMap.get(key) : null;
    },
    setItem(key, value) {
        storageMap.set(String(key), String(value));
    },
    removeItem(key) {
        storageMap.delete(key);
    },
    clear() {
        storageMap.clear();
    }
};

function createStubContext() {
    return {
        createRadialGradient() {
            return { addColorStop() {} };
        },
        createLinearGradient() {
            return { addColorStop() {} };
        },
        fillRect() {},
        beginPath() {},
        arc() {},
        arcTo() {},
        ellipse() {},
        fill() {},
        stroke() {},
        clip() {},
        setLineDash() {},
        save() {},
        restore() {},
        translate() {},
        rotate() {},
        scale() {},
        drawImage() {},
        fillText() {},
        measureText(text) {
            return { width: String(text || '').length * 8 };
        },
        moveTo() {},
        lineTo() {},
        quadraticCurveTo() {},
        closePath() {},
        strokeRect() {},
        clearRect() {}
    };
}

function createStubCanvas(w = 64, h = 64) {
    return {
        width: w,
        height: h,
        getContext() {
            return createStubContext();
        }
    };
}

if (typeof globalThis.window === 'undefined') {
    globalThis.window = {
        localStorage: mockLocalStorage,
        addEventListener() {}
    };
} else if (!globalThis.window.localStorage) {
    globalThis.window.localStorage = mockLocalStorage;
}

if (typeof globalThis.document === 'undefined') {
    globalThis.document = {
        hidden: false,
        activeElement: null,
        createElement(tag) {
            if (tag === 'canvas') return createStubCanvas();
            return {};
        },
        addEventListener() {}
    };
}

if (typeof globalThis.performance === 'undefined') {
    let fakeNow = 1000;
    globalThis.performance = {
        now() {
            fakeNow += 16.6667;
            return fakeNow;
        }
    };
}

export function resetMockStorage() {
    storageMap.clear();
}

export function createStubSprite(width, height) {
    return { width, height };
}

export { createStubContext };
