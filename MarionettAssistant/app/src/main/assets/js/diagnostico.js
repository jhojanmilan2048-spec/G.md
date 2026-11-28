// Autodiagnóstico del avatar (F7).
// ─────────────────────────────────────────────────────────────────────────────
// Corre DENTRO de la app, sobre el avatar de verdad y el teléfono de verdad. No
// sustituye al banco de pruebas (que ejecuta la página en Node y comprueba 85
// casos con reloj simulado —115 en la 1.22—), sino que responde a otra pregunta: «¿qué funciona
// en ESTE teléfono, con ESTE avatar y ESTE pack?».
//
// Uso desde Kotlin:
//   evaluateJavascript("window.ejecutarDiagnostico()")
// y el resultado llega por `AndroidBridge.onDiagnostico`.
//
// Reglas:
//  - Solo usa la API pública `window.*`: si algo no existe, se anota como fallo
//    en vez de romper el informe entero.
//  - Espera tiempo real: aquí no hay reloj simulado, el avatar avanza solo.
//  - Restaura el estado al terminar (emoción, cámara, baile) y deja la vida
//    propia como estaba.
(function () {
    'use strict';

    if (window.ejecutarDiagnostico) return; // ya cargado

    const ESPERA_FOTOGRAMA = () => new Promise(r => window.requestAnimationFrame(() => r()));

    /** Espera `ms` milisegundos de verdad. */
    function esperar(ms) {
        return new Promise(resolver => setTimeout(resolver, ms));
    }

    /** Estado del rig, con protección: si la función falta, no revienta. */
    function rig() {
        try {
            return (window.diagnosticoRig && window.diagnosticoRig()) || null;
        } catch (e) {
            return null;
        }
    }

    function estado() {
        try {
            return (window.getAvatarState && window.getAvatarState()) || {};
        } catch (e) {
            return {};
        }
    }

    function vrma() {
        try {
            return (window.getVrmaState && window.getVrmaState()) || {};
        } catch (e) {
            return {};
        }
    }

    /**
     * Ejecuta el diagnóstico completo.
     * @param {string} [urlClip] ruta de un clip para la prueba de reproducción.
     * @returns {Promise<Object>} informe con los casos y el veredicto.
     */
    window.ejecutarDiagnostico = async function (urlClip) {
        const casos = [];
        const empezado = Date.now();

        function anotar(familia, caso, ok, detalle) {
            casos.push({ familia, caso, ok: !!ok, detalle: String(detalle == null ? '' : detalle) });
        }

        // ── 0. Motor cargado ──────────────────────────────────────────────
        const hayVrm = !!rig();
        anotar('motor', 'el avatar está cargado', hayVrm,
            hayVrm ? 'rig disponible' : 'sin rig: el modelo no terminó de cargar');
        if (!hayVrm) return cerrar();

        // Se congela la vida propia para que los gestos espontáneos no ensucien
        // las medidas; se deja como estaba al terminar.
        const vidaPropiaEstaba = !!(estado().vidaPropiaPausada);
        if (window.pausarVidaPropia) window.pausarVidaPropia(true);

        // Si hay música sonando (M2), el motor —con razón— no apaga el compás
        // cuando se le quita el tempo: lo lleva la canción. Para medir el motor
        // y no la canción, el diagnóstico silencia ese estado y lo devuelve al
        // terminar. Sin esto, en el teléfono la prueba «sin ritmo medido el
        // compás queda apagado» fallaba siempre que Spotify estaba sonando.
        const musicaEstaba = estado().music === true;
        const bpmEstaba = Number(estado().bpm) || 0;
        if (window.setMusicState) window.setMusicState(false, 0);

        try {
            // ── 1. Emociones ──────────────────────────────────────────────
            const EMOCIONES = ['NEUTRAL', 'HAPPY', 'ANGRY', 'SHY', 'CONFUSED',
                'SLEEPY', 'EXCITED', 'SURPRISED'];
            let emocionesOk = 0;
            for (const e of EMOCIONES) {
                try { window.setEmotion(e); } catch (err) { /* se cuenta abajo */ }
                await esperar(60);
                const r = rig();
                if (r && r.nan === 0) emocionesOk++;
            }
            anotar('emociones', `${EMOCIONES.length} emociones sin deformar el rig`,
                emocionesOk === EMOCIONES.length, `${emocionesOk}/${EMOCIONES.length}`);

            // ── 2. Gestos ─────────────────────────────────────────────────
            const GESTOS = ['saludar', 'pensar', 'reir', 'negar', 'asentir', 'confundida'];
            let gestosOk = 0;
            for (const g of GESTOS) {
                try { window.playGesture(g); } catch (err) { /* se cuenta abajo */ }
                await esperar(120);
                const r = rig();
                if (r && r.nan === 0) gestosOk++;
            }
            anotar('gestos', `${GESTOS.length} gestos sin NaN`,
                gestosOk === GESTOS.length, `${gestosOk}/${GESTOS.length}`);

            // ── 3. Zoom y giro: los límites ───────────────────────────────
            let z = estado().camaraZ || 0;
            for (let i = 0; i < 20; i++) {
                try { window.zoomAvatarBy(1.2); } catch (e) { /* noop */ }
            }
            await esperar(60);
            const zCerca = estado().camaraZ;
            let zLejos = zCerca;
            for (let i = 0; i < 30; i++) {
                try { window.zoomAvatarBy(0.8); } catch (e) { /* noop */ }
            }
            await esperar(60);
            zLejos = estado().camaraZ;
            anotar('vista', 'el zoom respeta sus límites',
                Number.isFinite(zCerca) && Number.isFinite(zLejos) && zCerca >= 4.19 && zLejos <= 6.41,
                `cerca ${zCerca} · lejos ${zLejos} (esperado 4,2–6,4)`);

            for (let i = 0; i < 40; i++) {
                try { window.rotateAvatarBy(0.5); } catch (e) { /* noop */ }
            }
            await esperar(60);
            const giro = estado().giroAvatar;
            anotar('vista', 'el giro se queda en ±135°',
                Number.isFinite(giro) && Math.abs(giro) <= 136, `${giro}°`);

            try { window.resetAvatarView(); } catch (e) { /* noop */ }
            await esperar(80);
            const trasReset = estado();
            anotar('vista', 'el recentrado vuelve a 0° y 4,8',
                Math.abs(trasReset.giroAvatar || 0) < 1 && Math.abs((trasReset.camaraZ || 0) - 4.8) < 0.1,
                `giro ${trasReset.giroAvatar}°, z ${trasReset.camaraZ}`);

            // ── 4. Toques y mirada ────────────────────────────────────────
            try {
                window.reactToTap(0.5, 0.3);
                window.reactToTap(0.2, 0.8);
                window.setInteractionFocus && window.setInteractionFocus(0.3, 0.4);
                window.clearInteractionFocus && window.clearInteractionFocus();
            } catch (e) { /* noop */ }
            await esperar(120);
            anotar('interacción', 'toques y mirada sin NaN', rig() && rig().nan === 0,
                rig() ? 'nan ' + rig().nan : 'sin rig');

            // ── 5. Hablar y escuchar ──────────────────────────────────────
            try {
                window.setSpeaking(true);
            } catch (e) { /* noop */ }
            await esperar(200);
            try {
                window.setSpeaking(false);
                window.setListening && window.setListening(true);
                window.setListening && window.setListening(false);
            } catch (e) { /* noop */ }
            anotar('voz', 'hablar y escuchar no rompen el rig', rig() && rig().nan === 0,
                rig() ? 'nan ' + rig().nan : 'sin rig');

            // ── 6. Un clip de verdad, si hay ──────────────────────────────
            if (urlClip) {
                let puesto = false;
                let porQueNo = '';
                try {
                    puesto = await window.playVrma(urlClip, 'diagnostico', true, 0, 'manual');
                } catch (e) {
                    puesto = false;
                    // El motivo (HTTP 404, clip ilegible…) va al informe: «no se
                    // pudo poner» a secas no dice dónde buscar.
                    porQueNo = String((e && e.message) || e);
                }
                await esperar(400);
                const enMarcha = vrma();
                anotar('clips', 'reproduce un clip real',
                    !!puesto && enMarcha.activo === true,
                    puesto ? `${(enMarcha.duracion || 0).toFixed(2)} s`
                        : ('no se pudo poner' + (porQueNo ? ': ' + porQueNo : '')));
                try { window.stopVrma(); } catch (e) { /* noop */ }
                await esperar(200);
            } else {
                anotar('clips', 'reproduce un clip real', false, 'no hay ningún clip para probar');
            }

            // ── 7. F0: sin ritmo medido no se estira ──────────────────────
            try {
                if (window.setTempoObjetivo) {
                    window.setTempoObjetivo(0);
                    await esperar(150);
                    const escala = estado().escalaVrma;
                    anotar('ritmo', 'sin ritmo medido el clip va a 1,0×',
                        Number.isFinite(escala) && Math.abs(escala - 1) < 0.02,
                        `${Number(escala || 0).toFixed(2)}×`);
                }
            } catch (e) {
                anotar('ritmo', 'sin ritmo medido el clip va a 1,0×', false, e.message);
            }

            // ── 7b. M1.1: compás ─────────────────────────────────────────
            try {
                // Con un ritmo conocido el reloj tiene que arrancar y avanzar.
                if (window.setTempoObjetivo) window.setTempoObjetivo(120);
                const t0 = window.compasEstado ? window.compasEstado().t : null;
                await esperar(420);
                const comp = window.compasEstado ? window.compasEstado() : null;
                const avanzo = comp && Number.isFinite(t0) ? (comp.t - t0) : 0;
                anotar('compás', 'con 120 BPM el compás arranca y avanza',
                    !!comp && comp.activo === true && comp.bpm === 120 &&
                    comp.periodoMs === 500 && avanzo >= 0.25,
                    comp ? `${comp.bpm} BPM · golpe ${comp.periodoMs} ms · avanzó ${avanzo.toFixed(2)} s`
                        : 'sin estado de compás');
                // Y sin ritmo, no se inventa ninguno.
                if (window.setTempoObjetivo) window.setTempoObjetivo(0);
                await esperar(120);
                const apagado = window.compasEstado ? window.compasEstado() : null;
                anotar('compás', 'sin ritmo medido el compás queda apagado',
                    !!apagado && apagado.activo === false,
                    apagado ? (apagado.activo ? 'seguía activo' : 'apagado') : 'sin estado de compás');
            } catch (e) {
                anotar('compás', 'el compás responde al ritmo', false, e.message);
            }

            // ── 8. F6: calidad de dibujo ──────────────────────────────────
            try {
                const calidad = window.calidadAvatar ? window.calidadAvatar() : null;
                anotar('rendimiento', 'informa de los fotogramas por segundo',
                    !!calidad && Number.isFinite(calidad.fps),
                    calidad ? `${calidad.fps} fps · ×${calidad.pixelRatio}` : 'sin dato');
            } catch (e) {
                anotar('rendimiento', 'informa de los fotogramas por segundo', false, e.message);
            }

            // ── 9. Reposos automáticos disponibles ────────────────────────
            const st = estado();
            anotar('clips', 'hay reposos importados',
                (st.repososDisponibles || 0) > 0,
                `${st.repososDisponibles || 0} reposos`);
            anotar('memoria', 'la caché de clips está acotada',
                (st.clipsEnCache || 0) <= 24, `${st.clipsEnCache || 0} en memoria`);

        } catch (error) {
            anotar('motor', 'el diagnóstico terminó sin excepciones', false,
                String((error && error.message) || error));
        } finally {
            // Dejar el avatar como estaba: una prueba no debe cambiar lo que ve
            // la persona cuando cierra el diálogo.
            try { window.setEmotion('NEUTRAL'); } catch (e) { /* noop */ }
            try { window.resetAvatarView(); } catch (e) { /* noop */ }
            try { window.stopVrma(); } catch (e) { /* noop */ }
            try {
                if (window.setSpeaking) window.setSpeaking(false);
                if (window.setListening) window.setListening(false);
            } catch (e) { /* noop */ }
            // La música se devuelve tal cual estaba: si Spotify seguía sonando,
            // el compás vuelve a anclarse a su ritmo real.
            try {
                if (musicaEstaba && window.setMusicState) window.setMusicState(true, bpmEstaba);
            } catch (e) { /* noop */ }
            if (window.pausarVidaPropia) window.pausarVidaPropia(vidaPropiaEstaba);
        }

        function cerrar() {
            const fallos = casos.filter(c => !c.ok);
            // El formato es el que ya sabe pintar `mostrarInformeAnimaciones`:
            // { ok, pasos: [{ paso, ok, detalle }] }.
            const informe = {
                ok: fallos.length === 0,
                casos: casos.length,
                fallos: fallos.length,
                duracionMs: Date.now() - empezado,
                pixelRatio: window.devicePixelRatio || 1,
                pasos: casos.map(c => ({
                    paso: c.familia + ': ' + c.caso,
                    ok: c.ok,
                    detalle: c.detalle
                }))
            };
            const texto = JSON.stringify(informe);
            if (window.AndroidBridge && window.AndroidBridge.onDiagnostico) {
                window.AndroidBridge.onDiagnostico(texto);
            }
            return informe;
        }

        return cerrar();
    };
})();
