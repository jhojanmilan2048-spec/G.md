/**
 * Preload de Marionett Escritorio.
 *
 * Dos trabajos, sin tocar un byte de AvatarWebView.html:
 *
 * 1. Expone `window.AndroidBridge` (mismo nombre que en Android, así el
 *    motor ni se entera de que cambió de casa) reenviando los eventos del
 *    motor al proceso principal.
 *
 * 2. Si la página es la del avatar, inyecta la interfaz flotante:
 *    barra de arrastre + burbuja de chat, con estilos en línea
 *    (la ventana es transparente; solo estos elementos y el avatar se ven).
 *
 * En la ventana de configuración expone `window.escritorio` para leer y
 * guardar la configuración.
 */
'use strict';

const { contextBridge, ipcRenderer } = require('electron');
const zonas = require('../main/mascota/zonas');
const { tamanoProporcional } = require('../main/config');

/* ------------------------------------------------------------------ */
/* 1. Puente del motor (idéntico contrato que en Android)              */
/* ------------------------------------------------------------------ */

contextBridge.exposeInMainWorld('AndroidBridge', {
    onEngineReady: () => ipcRenderer.send('motor:listo'),
    onAvatarLoaded: () => ipcRenderer.send('motor:avatarCargado'),
    onAvatarError: (mensaje) => ipcRenderer.send('motor:error', String(mensaje || '')),
    onLoadProgress: () => { /* la ventana no muestra barra de carga en E1 */ },
    onVrmaStarted: () => { /* reservado para fases siguientes */ },
    onVrmaError: (json) => ipcRenderer.send('motor:error', String(json || '')),
    onRutinaPaso: () => { },
    onRutinaTerminada: () => { },
    onDiagnostico: () => { },
    onClipsMedidos: () => { },
    onFoto: () => { },
    // E13: su pensamiento propio viaja al proceso principal, que lo
    // muestra como burbuja y lo dice con la voz (decirEspontaneo).
    onPensamiento: (json) => ipcRenderer.send('motor:pensamiento', String(json || '')),
    // E14: la vida del cuerpo (fase2) avisa desde el mundo sin romper si falta.
    onCuerpoEvento: () => {},
    solicitarEntrenamientoAutonomo: () => {}
});

/* ------------------------------------------------------------------ */
/* 2. API para las ventanas propias (chat y configuración)             */
/* ------------------------------------------------------------------ */

contextBridge.exposeInMainWorld('escritorio', {
    chatEnviar: (texto) => ipcRenderer.invoke('chat:enviar', texto),
    configLeer: () => ipcRenderer.invoke('config:leer'),
    tamanoProporcional, // C6: matemática del slider de tamaño
    configGuardar: (cambios) => ipcRenderer.invoke('config:guardar', cambios),
    animacionesListar: () => ipcRenderer.invoke('animaciones:listar'),
    animacionesImportar: () => ipcRenderer.invoke('animaciones:importar'),
    // E17: consola de errores (terminal aparte con icono propio)
    diagnosticoLeer: () => ipcRenderer.invoke('diagnostico:leer'),
    diagnosticoLimpiar: () => ipcRenderer.send('diagnostico:limpiar'),
    diagnosticoAbrir: () => ipcRenderer.send('diagnostico:abrir'),
    diagnosticoEnVivo: (cb) => ipcRenderer.on('diagnostico:tiempo-real',
        (_e, entrada) => { if (typeof cb === 'function') cb(entrada); }),
    diagnosticoSalud: (cb) => ipcRenderer.on('diagnostico:salud',
        (_e, datos) => { if (typeof cb === 'function') cb(datos); }),
    // E23: la rueda del mouse sobre el avatar ajusta su altura.
    avatarRueda: (dy) => ipcRenderer.send('avatar:rueda', dy)
});

/* ------------------------------------------------------------------ */
/* 3. Interfaz flotante sobre el avatar                                */
/* ------------------------------------------------------------------ */

window.addEventListener('DOMContentLoaded', () => {
    // Solo en la página del motor (la de configuración tiene su propio HTML).
    if (!document.title || document.title.indexOf('Configuración') !== -1) return;
    construirOverlay();
});

/** Crea la barra de arrastre, el hilo de burbujas y la caja de texto. */
let chatMostrar = null; // E14.3: cada burbuja abre el panel (se cierra solo)

function construirOverlay() {
    const raiz = document.createElement('div');
    raiz.id = 'marionett-overlay';
    raiz.style.cssText = [
        'position:fixed', 'inset:0', 'display:flex', 'flex-direction:column',
        'justify-content:space-between', 'pointer-events:none', 'z-index:99999',
        'font-family:Segoe UI,system-ui,sans-serif'
    ].join(';');

    // --- Barra superior: SOLO zona de arrastre (los botones bajaron) ----
    const barra = document.createElement('div');
    barra.style.cssText = [
        'pointer-events:auto', '-webkit-app-region:drag', 'height:40px',
        'display:flex', 'align-items:center', 'justify-content:flex-end',
        'padding:4px 8px'
    ].join(';');
    raiz.appendChild(barra);

    // --- Centro: clics que pasan al avatar como caricias ---------------
    const centro = document.createElement('div');
    centro.style.cssText = 'flex:1;pointer-events:auto;';
    centro.addEventListener('click', (evento) => {
        const x = evento.clientX / Math.max(1, window.innerWidth);
        const y = evento.clientY / Math.max(1, window.innerHeight);
        ipcRenderer.send('avatar:toque', x, y);
    });
    // C9: doble clic = «mira esto» (AnataSekai a nuestra manera).
    centro.addEventListener('dblclick', () => {
        ipcRenderer.send('avatar:dobleToque');
    });
    raiz.appendChild(centro);

    // --- Hilo de burbujas + caja de entrada: dentro del PANEL de chat --
    const hilo = document.createElement('div');
    hilo.id = 'marionett-hilo';
    hilo.style.cssText = [
        'pointer-events:auto', 'max-height:190px', 'overflow-y:auto',
        'display:flex', 'flex-direction:column', 'gap:6px', 'padding:2px 2px 4px'
    ].join(';');

    const pie = document.createElement('div');
    pie.style.cssText = 'pointer-events:auto;display:flex;gap:6px;padding:2px 0 0;';
    const entrada = document.createElement('input');
    entrada.type = 'text';
    entrada.placeholder = 'Háblame…';
    entrada.style.cssText = [
        'flex:1', 'min-width:0', 'border:none', 'border-radius:18px', 'padding:9px 13px',
        'background:rgba(30,30,40,0.85)', 'color:#fff', 'outline:none', 'font-size:13px'
    ].join(';');
    const botonEnviar = document.createElement('button');
    botonEnviar.title = 'Enviar';
    botonEnviar.style.cssText = botonCss();
    const imgEnviar = document.createElement('img');
    imgEnviar.src = 'iconos/enviar.svg';
    imgEnviar.alt = 'Enviar';
    imgEnviar.width = 16; imgEnviar.height = 16;
    imgEnviar.style.pointerEvents = 'none';
    botonEnviar.appendChild(imgEnviar);
    pie.appendChild(entrada);
    pie.appendChild(botonEnviar);

    const enviar = async () => {
        const texto = entrada.value.trim();
        if (!texto) return;
        entrada.value = '';
        agregarBurbuja(hilo, texto, true);
        const espera = agregarBurbuja(hilo, '…', false);
        try {
            const respuesta = await ipcRenderer.invoke('chat:enviar', texto);
            espera.textContent = respuesta.texto || 'Mmm, me quedé sin palabras.';
        } catch (e) {
            espera.textContent = 'Algo falló por dentro: ' + e.message;
        }
        hilo.scrollTop = hilo.scrollHeight;
    };
    botonEnviar.addEventListener('click', enviar);
    entrada.addEventListener('keydown', (evento) => { if (evento.key === 'Enter') enviar(); });

    // --- Panel de chat: ABAJO A LA DERECHA, oculto por defecto ----------
    const panelChat = document.createElement('div');
    panelChat.id = 'marionett-chat';
    panelChat.style.cssText = [
        'position:fixed', 'right:52px', 'bottom:8px',
        'width:min(340px,calc(100vw - 68px))',
        'display:none', 'flex-direction:column', 'gap:4px',
        'pointer-events:auto', 'background:rgba(12,14,22,0.72)',
        'border:1px solid rgba(255,255,255,0.10)', 'border-radius:14px',
        'padding:8px 9px', 'box-shadow:0 8px 26px rgba(0,0,0,0.35)'
    ].join(';');
    panelChat.appendChild(hilo);
    panelChat.appendChild(pie);

    // --- Se cierra SOLO si no se usa (E14.3) ---------------------------
    const IDLE_MS = 7000;
    let idleTimer = null;
    const ocultarChat = () => { panelChat.style.display = 'none'; };
    const programarOcultar = () => {
        clearTimeout(idleTimer);
        idleTimer = setTimeout(ocultarChat, IDLE_MS);
    };
    const mostrarChat = () => {
        if (panelChat.style.display === 'none') panelChat.style.display = 'flex';
        programarOcultar();
    };
    chatMostrar = mostrarChat;
    panelChat.addEventListener('pointermove', programarOcultar);
    panelChat.addEventListener('pointerdown', programarOcultar);
    panelChat.addEventListener('keydown', programarOcultar);

    // --- Tira VERTICAL de botones con IMÁGENES (extremo inferior derecho)
    const tira = document.createElement('div');
    tira.style.cssText = [
        'position:fixed', 'right:8px', 'bottom:8px',
        'display:flex', 'flex-direction:column', 'gap:6px',
        'pointer-events:auto'
    ].join(';');

    function botonImagen(id, nombre, titulo, alPulsar) {
        const b = document.createElement('button');
        if (id) b.id = id;
        b.title = titulo;
        b.style.cssText = botonCss();
        const img = document.createElement('img');
        img.src = 'iconos/' + nombre + '.svg';
        img.alt = titulo;
        img.width = 16; img.height = 16;
        img.style.pointerEvents = 'none';
        b.appendChild(img);
        b.addEventListener('click', alPulsar);
        return b;
    }

    // Botón ESPECIAL del chat: abre/cierra el panel.
    tira.appendChild(botonImagen('marionett-chat-btn', 'chat',
        'Chat (si no lo usas, se cierra solo)', () => {
            if (panelChat.style.display === 'none') {
                mostrarChat();
                entrada.focus();
            } else {
                clearTimeout(idleTimer);
                ocultarChat();
            }
        }));
    tira.appendChild(botonImagen('marionett-mic', 'mic',
        'Oído local (Whisper en tu PC): clic = encender/apagar; en modo manual, clic = 8 s de escucha', async () => {
            // C7: si el modo es manual, el clic ABRE la ventana de escucha
            // (sin llamado); en automático mantiene el encendido/apagado.
            if (vozApi) {
                const esManual = await vozApi.hablarAhora();
                if (esManual) return;
            }
            const cfg = await ipcRenderer.invoke('config:leer');
            const texto = cfg && cfg.vozActiva ? 'apaga la voz' : 'activa la voz';
            const r = await ipcRenderer.invoke('chat:enviar', texto);
            if (r && r.texto) agregarBurbuja(hilo, r.texto, false);
        }));
    tira.appendChild(botonImagen(null, 'clips', 'Importar animaciones (.vrma)',
        () => ipcRenderer.send('ui:importarAnimaciones')));
    tira.appendChild(botonImagen(null, 'config', 'Configuración (clave de Groq, siempre encima…)',
        () => ipcRenderer.send('ui:abrirConfig')));
    tira.appendChild(botonImagen(null, 'ocultar', 'Ocultar (vuelvo desde la bandeja o con npm start)',
        () => ipcRenderer.send('ventana:ocultar')));

    raiz.appendChild(panelChat);
    raiz.appendChild(tira);
    document.body.appendChild(raiz);

    // --- Burbujas espontáneas del modo mascota -------------------------
    ipcRenderer.on('mascota:decir', (_evento, texto) => {
        agregarBurbuja(hilo, texto, false);
    });

    // --- E5b: el OÍDO (micrófono → Whisper local) ----------------------
    vozApi = configurarVoz(hilo);

    // --- Click-through dinámico ----------------------------------------
    // La ventana arranca "fantasma": los clics atraviesan al escritorio.
    // Con forward:true seguimos recibiendo mousemove, así que al pasar el
    // mouse por zona sólida (avatar, barra, tira o chat abierto) volvemos
    // a capturarlo.
    let solidaAhora = null;
    let arrastreAhora = false;
    function evaluarZona(evento) {
        const sobreUi = evento.target && evento.target !== document.body &&
            evento.target.tagName !== 'CANVAS' && evento.target !== centro &&
            evento.target !== raiz;
        const solida = zonas.esSolido(
            evento.clientX, evento.clientY,
            window.innerWidth, window.innerHeight,
            sobreUi ? 'ui' : null,
            panelChat.style.display !== 'none'
        );
        if (solida !== solidaAhora) {
            solidaAhora = solida;
            ipcRenderer.send(solida ? 'ventana:solida' : 'ventana:fantasma');
        }
        // E26: el botón presionado = arrastre en curso (mousemove lleva
        // «buttons»): mientras dure, la mascota cede la ventana.
        const arrastre = !!(evento.buttons & 1);
        if (arrastre !== arrastreAhora) {
            arrastreAhora = arrastre;
            ipcRenderer.send(arrastre ? 'ventana:arrastre' : 'ventana:suelta');
        }
    }
    function soltarArrastre() {
        if (!arrastreAhora) return;
        arrastreAhora = false;
        ipcRenderer.send('ventana:suelta');
    }
    document.addEventListener('mousemove', evaluarZona, { passive: true });
    document.addEventListener('mouseup', soltarArrastre, { passive: true });
    document.addEventListener('mouseleave', () => {
        solidaAhora = false;
        ipcRenderer.send('ventana:fantasma');
        soltarArrastre();
    });
    // Estado inicial: fantasma, para no estorbar el escritorio.
    ipcRenderer.send('ventana:fantasma');
}

/** Estilo compartido de los botones redondos del overlay. */
function botonCss() {
    return [
        'border:none', 'border-radius:16px', 'width:34px', 'height:34px',
        'background:rgba(30,30,40,0.85)', 'cursor:pointer', 'padding:0',
        'display:flex', 'align-items:center', 'justify-content:center',
        '-webkit-app-region:no-drag'
    ].join(';');
}

/** Añade una burbuja al hilo y devuelve su nodo (para editarla al llegar la respuesta). */
function agregarBurbuja(hilo, texto, esUsuario) {
    const burbuja = document.createElement('div');
    burbuja.textContent = texto;
    burbuja.style.cssText = [
        'max-width:85%', 'padding:8px 12px', 'border-radius:14px', 'font-size:13px',
        'line-height:1.35', 'white-space:pre-wrap', 'word-break:break-word',
        esUsuario
            ? 'align-self:flex-end;background:rgba(124,77,255,0.9);color:#fff'
            : 'align-self:flex-start;background:rgba(30,30,40,0.85);color:#eee'
    ].join(';');
    hilo.appendChild(burbuja);
    hilo.scrollTop = hilo.scrollHeight;
    // E14.3: cada mensaje abre el panel (él se cierra solo si no se usa).
    if (chatMostrar) chatMostrar();
    return burbuja;
}


/* ------------------------------------------------------------------ */
/* E5b — Captura de voz: VAD por energía + MediaRecorder (webm/opus).  */
/* El audio viaja SOLO al proceso principal → servidor local Whisper.  */
/* ------------------------------------------------------------------ */
let vozApi = null; // C7: API del módulo de voz para el botón manual

function configurarVoz(hilo) {
    const UMBRAL_RMS = 0.01;      // energía mínima para considerar «habla» (mics tímidos incluidos)
    const SILENCIO_MS = 900;      // tanto silencio cierra la frase
    const MAX_FRASE_MS = 9000;    // tope duro por frase
    const MIN_FRASE_MS = 350;     // menos que esto es un chasquido, no habla
    const VENTANA_MANUAL_MS = 8000; // C7: segundos de escucha por pulsación

    let stream = null, audioCtx = null, analizador = null, reloj = null;
    let grabador = null, trozos = [], hablandoDesde = 0, ultimoSonido = 0;
    let ocupada = false;          // no grabar mientras se transcribe
    let modoVoz = 'auto';         // C7: 'auto' (VAD siempre) | 'manual' (botón)
    let ventanaManualHasta = 0;   // fin de la ventana abierta por el botón

    function pintarMic(encendido) {
        const b = document.getElementById('marionett-mic');
        if (b) b.style.background = encendido ? 'rgba(220,60,90,0.9)' : 'rgba(30,30,40,0.85)';
    }

    async function iniciar() {
        if (stream) return;
        try {
            const cfg = await ipcRenderer.invoke('config:leer');
            modoVoz = (cfg && cfg.vozModo) || 'auto'; // C7 fresco al armar
        } catch (_e) { /* sin config seguimos en auto */ }
        try {
            stream = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 }
            });
        } catch (e) {
            agregarBurbuja(hilo, 'No pude abrir el micrófono: ' + e.message, false);
            return;
        }
        audioCtx = new AudioContext();
        // Chromium puede crearlo DORMIDO (política de autoplay): sin esto
        // el analizador lee puros ceros y parece que «no escucha».
        try { await audioCtx.resume(); } catch (_e) {}
        const fuente = audioCtx.createMediaStreamSource(stream);
        analizador = audioCtx.createAnalyser();
        analizador.fftSize = 2048;
        fuente.connect(analizador);
        const buffer = new Float32Array(analizador.fftSize);
        reloj = setInterval(() => {
            if (ocupada) return;
            // C7: en modo manual solo se graba DENTRO de la ventana que
            // abrió el botón (si ya hay frase en curso, se deja cerrar).
            if (modoVoz === 'manual' && !grabador && Date.now() > ventanaManualHasta) return;
            analizador.getFloatTimeDomainData(buffer);
            let suma = 0;
            for (let i = 0; i < buffer.length; i++) suma += buffer[i] * buffer[i];
            const rms = Math.sqrt(suma / buffer.length);
            const ahora = Date.now();
            if (rms >= UMBRAL_RMS) {
                ultimoSonido = ahora;
                if (!grabador) empezarFrase();
            }
            if (grabador && (ahora - ultimoSonido > SILENCIO_MS || ahora - hablandoDesde > MAX_FRASE_MS)) {
                cerrarFrase();
            }
        }, 100);
        pintarMic(true);
    }

    function empezarFrase() {
        trozos = [];
        hablandoDesde = Date.now();
        const b = document.getElementById('marionett-mic');
        if (b) b.textContent = 'REC';
        grabador = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' });
        grabador.ondataavailable = (e) => { if (e.data && e.data.size) trozos.push(e.data); };
        grabador.onstop = enviarFrase;
        grabador.start();
    }

    function cerrarFrase() {
        const b = document.getElementById('marionett-mic');
        if (b) b.textContent = 'Mic';
        const g = grabador; grabador = null;
        if (Date.now() - hablandoDesde < MIN_FRASE_MS) { try { g.stop(); } catch (_e) {} trozos = []; return; }
        try { g.stop(); } catch (_e) { /* ya parado */ }
    }

    async function enviarFrase() {
        if (!trozos.length) return;
        const blob = new Blob(trozos, { type: 'audio/webm' });
        trozos = [];
        if (blob.size < 1000) return;
        ocupada = true;
        try {
            const bytes = new Uint8Array(await blob.arrayBuffer());
            let bin = '';
            for (let i = 0; i < bytes.length; i += 32768) {
                bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
            }
            const r = await ipcRenderer.invoke('voz:transcribir', { base64: btoa(bin), formato: 'webm' });
            if (r && r.accion === 'atendida') {
                agregarBurbuja(hilo, r.oido, true);
                if (r.respuesta) agregarBurbuja(hilo, r.respuesta, false);
            } else if (r && r.accion === 'ignorada' && r.oido && r.oido.trim()) {
                // Te muestro lo que OÍ aunque no fuera para mí: así sabes
                // que el oído vive (faltó decir «Marionett»).
                agregarBurbuja(hilo, 'Oí: «' + r.oido.trim() + '» (di «Marionett» para que atienda)', false);
            } else if (r && r.accion === 'error') {
                avisarErrorVoz(r.texto);
            }
            // 'despertar' ya llega como burbuja espontánea («Te escucho.»).
        } catch (_e) { avisarErrorVoz(); }
        ocupada = false;
    }

    let ultimoAvisoError = 0;
    function avisarErrorVoz(texto) {
        if (Date.now() - ultimoAvisoError < 60000) return; // sin spam
        ultimoAvisoError = Date.now();
        // Nada de mandar al usuario a la consola: el mayordomo enciende el
        // oído solo; aquí solo contamos la verdad que mandó main.
        agregarBurbuja(hilo, texto ||
            'Mi oído falló en esa frase; si acabo de encenderlo, dame unos segundos y repite. ' +
            '«¿me escuchas?» te dice el estado.', false);
    }

    // Prueba de micrófono SIN detector de voz: graba 4 segundos a lo bruto
    // y muestra lo que Whisper entendió. Aísla dónde se rompe la cadena.
    async function probarMicrofono() {
        if (!stream) { await iniciar(); }
        if (!stream) return;
        if (grabador) cerrarFrase();
        ocupada = true;
        const b = document.getElementById('marionett-mic');
        if (b) b.textContent = 'REC';
        const trocitos = [];
        const g = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' });
        g.ondataavailable = (e) => { if (e.data && e.data.size) trocitos.push(e.data); };
        g.onstop = async () => {
            if (b) b.textContent = 'Mic';
            try {
                const blob = new Blob(trocitos, { type: 'audio/webm' });
                const bytes = new Uint8Array(await blob.arrayBuffer());
                let bin = '';
                for (let i = 0; i < bytes.length; i += 32768) {
                    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
                }
                const r = await ipcRenderer.invoke('voz:transcribir',
                    { base64: btoa(bin), formato: 'webm', prueba: true });
                if (r && r.ok) {
                    agregarBurbuja(hilo, 'PRUEBA — oí: «' + (r.oido || '(nada)') + '» (' +
                        (r.demoraMs || 0) + ' ms de Whisper, ' + Math.round(blob.size / 1024) + ' KB de audio)', false);
                } else {
                    avisarErrorVoz();
                }
            } catch (_e) { avisarErrorVoz(); }
            ocupada = false;
        };
        g.start();
        setTimeout(() => { try { g.stop(); } catch (_e) {} }, 4000);
    }

    function detener() {
        if (reloj) { clearInterval(reloj); reloj = null; }
        if (grabador) { try { grabador.stop(); } catch (_e) {} grabador = null; }
        if (audioCtx) { try { audioCtx.close(); } catch (_e) {} audioCtx = null; }
        if (stream) { for (const t of stream.getTracks()) t.stop(); stream = null; }
        pintarMic(false);
    }

    ipcRenderer.on('voz:control', (_evento, que) => {
        if (que === 'activar') iniciar();
        else if (que === 'probar') probarMicrofono();
        else detener();
    });

    // Si quedó encendida de la sesión anterior, arranca sola.
    ipcRenderer.invoke('config:leer').then((cfg) => {
        if (cfg && cfg.vozActiva) iniciar();
    }).catch(() => {});

    // C7: el botón del micro, en modo manual, abre la ventana de escucha.
    return {
        // true = era modo manual y la ventana quedó abierta (el caller
        // no debe seguir con el toggle de encendido).
        hablarAhora: async () => {
            let cfg = null;
            try { cfg = await ipcRenderer.invoke('config:leer'); } catch (_e) { /* auto */ }
            modoVoz = (cfg && cfg.vozModo) || 'auto';
            if (modoVoz !== 'manual') return false;
            if (!stream) await iniciar(); // en automático el encendido lo
            // manda el mayordomo vía «activa la voz», no este botón.
            ventanaManualHasta = Date.now() + VENTANA_MANUAL_MS;
            return true;
        }
    };
}
