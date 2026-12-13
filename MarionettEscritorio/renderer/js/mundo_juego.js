// ── M2/M3: EL GIMNASIO (misiones medibles + XP honesto) ─────────────
// Lógica pura, sin THREE ni DOM: se prueba en Node con
// analisis/jspruebas/prueba_mundo.mjs. El motor (AvatarWebView.html)
// solo dibuja y mide; las reglas viven aquí.
//
// XP HONESTO: el único camino a XP es una misión COMPLETADA con su
// medida real (reps o segundos). No hay XP por decir, por pedir ni por
// bug: xpDe() es la única fórmula y el lado Kotlin (Entrenador) la
// replica y la vuelve a comprobar al registrar.

export const MISIONES = {
    saltos:      { unidad: 'reps', metaDefecto: 10, xpPorUnidad: 2, min: 3,  max: 60 },
    sentadillas: { unidad: 'reps', metaDefecto: 10, xpPorUnidad: 2, min: 3,  max: 60 },
    correr:      { unidad: 'seg',  metaDefecto: 20, xpPorUnidad: 1, min: 5,  max: 300 }
};

/** XP que corresponde a (tipo, medida). Devuelve 0 si el tipo no existe. */
export function xpDe(tipo, medida) {
    const def = MISIONES[tipo];
    if (!def) return 0;
    const m = Math.round(Number(medida));
    if (!Number.isFinite(m) || m <= 0) return 0;
    return m * def.xpPorUnidad;
}

/**
 * Máquina de misión: solo se completa con la medida acumulada de verdad
 * (el motor avanza con reps reales o segundos reales transcurridos).
 */
export class Gimnasio {
    constructor() {
        this.mision = null;
    }

    /** @returns {{ok:boolean, motivo?:string, mision?:object}} */
    iniciar(tipo, meta) {
        const def = MISIONES[tipo];
        if (!def) return { ok: false, motivo: 'tipo_desconocido' };
        if (this.mision) return { ok: false, motivo: 'ocupada' };
        let m = Math.round(Number(meta));
        if (!Number.isFinite(m) || m <= 0) m = def.metaDefecto;
        m = Math.min(def.max, Math.max(def.min, m));
        this.mision = { tipo, meta: m, hecho: 0, unidad: def.unidad };
        return { ok: true, mision: { ...this.mision } };
    }

    /**
     * Avanza la medida. `delta` = reps (1 por ciclo) o segundos transcurridos.
     * @returns {null|object} evento `completada` al llegar a la meta, o null.
     */
    avanzar(delta) {
        if (!this.mision) return null;
        const d = Number(delta);
        if (!Number.isFinite(d) || d <= 0) return null;
        this.mision.hecho = Math.min(this.mision.meta, this.mision.hecho + d);
        if (this.mision.hecho < this.mision.meta) return null;
        const { tipo, meta } = this.mision;
        this.mision = null;
        return { completada: true, tipo, medida: meta, xp: xpDe(tipo, meta) };
    }

    /** Cancela sin premio: abortar no da XP. */
    parar() {
        const antes = this.mision;
        this.mision = null;
        return antes;
    }

    /** Estado para getMundoState() y diagnósticos. */
    estado() {
        if (!this.mision) return { activo: false };
        return { activo: true, ...this.mision };
    }
}
