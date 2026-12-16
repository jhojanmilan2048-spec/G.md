/**
 * Mock de Electron para depuración extrema: permite cargar main.js REAL
 * en Node puro (sin pantalla, sin binario) y leer después el buffer de
 * la consola de errores. Solo para herramientas/arranque-simulado.js.
 */
'use strict';
const path = require('path');

const oyentesApp = new Map();
const app = {
    whenReady: () => Promise.resolve(),
    requestSingleInstanceLock: () => true,
    on: (ev, fn) => { oyentesApp.set(ev, fn); return app; },
    getPath: (que) => {
        const base = require('os').tmpdir();
        if (que === 'userData') return path.join(base, 'marionett-sim-' + process.pid);
        return base;
    },
    quit: () => { },
    setAppUserModelId: () => { },
    setPath: () => { },
    relaunch: () => { },
    isReady: () => true
};

class BrowserWindow {
    constructor(opciones) {
        this.opciones = opciones || {};
        this._destruida = false;
        this._visible = true;
        this._bounds = {
            x: this.opciones.x == null ? 100 : this.opciones.x,
            y: this.opciones.y == null ? 100 : this.opciones.y,
            width: this.opciones.width || 420,
            height: this.opciones.height || 640
        };
        this._oyentes = new Map();
        this.webContents = {
            _oyentes: new Map(),
            on: (ev, fn) => { this.webContents._oyentes.set(ev, fn); },
            send: () => { },
            executeJavaScript: () => Promise.resolve(''),
            openDevTools: () => { },
            setWindowOpenHandler: () => { },
            setAudioMuted: () => { },
            getURL: () => 'file:///simulado.html',
            getWebContentsId: () => 1,
            startDrag: () => { },
        };
        BrowserWindow._todas.push(this);
    }
    loadFile() { return Promise.resolve(); }
    loadURL() { return Promise.resolve(); }
    on(ev, fn) { this._oyentes.set(ev, fn); return this; }
    once(ev, fn) { this._oyentes.set(ev, fn); return this; }
    emit(ev, ...a) { const f = this._oyentes.get(ev); if (f) f(...a); }
    show() { this._visible = true; }
    hide() { this._visible = false; }
    focus() { }
    isVisible() { return this._visible; }
    isDestroyed() { return this._destruida; }
    getBounds() { return { ...this._bounds }; }
    getPosition() { return [this._bounds.x, this._bounds.y]; }
    getSize() { return [this._bounds.width, this._bounds.height]; }
    setBounds(b) { Object.assign(this._bounds, b); }
    setAlwaysOnTop() { }
    setMenuBarVisibility() { }
    setIgnoreMouseEvents() { }
    setResizable() { }
    setAspectRatio() { }
    setBackgroundColor() { }
    setFullScreen() { }
    isFullScreen() { return false; }
    center() { }
    setMinimumSize() { }
    setMaximumSize() { }
    setOpacity() { }
    getOpacity() { return 1; }
    moveTop() { }
    setVisibleOnAllWorkspaces() { }
    close() { this._destruida = true; this.emit('closed'); }
    static getAllWindows() { return BrowserWindow._todas.filter((w) => !w._destruida); }
}
BrowserWindow._todas = [];

const imagen = {
    isEmpty: () => false,
    resize: () => imagen,
    toDataURL: () => 'data:image/png;base64,',
    toPNG: () => Buffer.alloc(0)
};
const nativeImage = {
    createFromPath: () => ({ ...imagen, isEmpty: () => true }),
    createFromDataURL: () => imagen,
    createFromBuffer: () => imagen
};

class Tray {
    constructor() { this._oyentes = new Map(); }
    setToolTip() { }
    setContextMenu() { }
    on(ev, fn) { this._oyentes.set(ev, fn); }
    destroy() { }
}

const Menu = { buildFromTemplate: (t) => t };

const ipcOyentes = new Map();
const ipcManejadores = new Map();
const ipcMain = {
    on: (canal, fn) => { ipcOyentes.set(canal, fn); },
    handle: (canal, fn) => { ipcManejadores.set(canal, fn); },
    removeHandler: (canal) => { ipcManejadores.delete(canal); },
    _oyentes: ipcOyentes,
    _manejadores: ipcManejadores
};

const screen = {
    getDisplayMatching: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }),
    getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }),
    getCursorScreenPoint: () => ({ x: -9999, y: -9999 })
};

const sinNada = new Proxy({}, {
    get: (_t, prop) => {
        if (prop === 'then') return undefined;
        return (..._a) => undefined;
    }
});

const shell = {
    openPath: () => Promise.resolve(''),
    openExternal: () => Promise.resolve(),
    showItemInFolder: () => { }
};
const protocol = {
    registerFileProtocol: () => { },
    registerSchemesAsPrivileged: () => { },
    registerStringProtocol: () => { },
    registerHttpProtocol: () => { },
    registerBufferProtocol: () => { },
    handle: () => { },
    interceptFileProtocol: () => { },
    interceptStringProtocol: () => { }
};
const dialog = {
    showOpenDialog: () => Promise.resolve({ canceled: true, filePaths: [] }),
    showMessageBox: () => Promise.resolve({ response: 0 }),
    showErrorBox: () => { }
};
const safeStorage = { isEncryptionAvailable: () => false, encryptString: (s) => s, decryptString: (s) => s };

module.exports = {
    app, BrowserWindow, Tray, Menu, ipcMain, dialog, nativeImage, protocol,
    shell, screen, safeStorage,
    // por si algún módulo extra los pide
    globalShortcut: sinNada, powerMonitor: sinNada, clipboard: sinNada,
    Notification: class { constructor() { } show() { } },
    crashReporter: { start: () => { } }
};
