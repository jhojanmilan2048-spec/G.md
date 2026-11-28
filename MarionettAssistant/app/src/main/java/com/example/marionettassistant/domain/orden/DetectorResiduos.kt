package com.example.marionettassistant.domain.orden

import java.util.Locale

/**
 * Restos de apps desinstaladas: carpetas que una app dejó en la raíz del
 * almacenamiento (costumbre pre-Android 11) y cuyo dueño ya no está.
 *
 * Funciona con una lista curada carpeta → paquete. Solo se señala una
 * carpeta si (a) está en la lista, (b) su paquete NO está instalado y
 * (c) no es una carpeta estándar del sistema. Ante cualquier duda, no se
 * toca: un falso negativo es gratis, un falso positivo molesta.
 */
object DetectorResiduos {

    /** Carpetas estándar que JAMÁS se consideran residuo, pase lo que pase. */
    private val CARPETAS_SAGRADAS = setOf(
        "android", "dcim", "download", "downloads", "documents", "pictures",
        "movies", "music", "ringtones", "alarms", "notifications", "podcasts",
        "audiobooks", "recordings", "marionett", "fonts", "mi resource", "miui"
    )

    /**
     * Carpeta (en minúsculas) → paquete que la crea. Lista curada de apps
     * que históricamente escriben en la raíz. Ampliable sin tocar lógica.
     */
    private val DUENOS_CONOCIDOS = mapOf(
        "whatsapp" to "com.whatsapp",
        "whatsapp business" to "com.whatsapp.w4b",
        "telegram" to "org.telegram.messenger",
        "viber" to "com.viber.voip",
        "zalo" to "com.zing.zalo",
        "line" to "jp.naver.line.android",
        "wechat" to "com.tencent.mm",
        "tencent" to "com.tencent.mm",
        "snapseed" to "com.niksoftware.snapseed",
        "picsart" to "com.picsart.studio",
        "b612" to "com.linecorp.b612.android",
        "camscanner" to "com.intsig.camscanner",
        "clean master" to "com.cleanmaster.mguard",
        "ucdownloads" to "com.UCMobile.intl",
        "shareit" to "com.lenovo.anyshare.gps",
        "xender" to "cn.xender",
        "zapya" to "com.dewmobile.kuaiya.play",
        "mobizen" to "com.rsupport.mvagent",
        "kinemaster" to "com.nexstreaming.app.kinemasterfree",
        "capcut" to "com.lemon.lvoverseas",
        "vidmate" to "com.nemo.vidmate",
        "snaptube" to "com.snaptube.premium",
        "tubemate" to "devian.tubemate.v3",
        "4shared" to "com.forshared",
        "es file explorer" to "com.estrongs.android.pop",
        "mixplorer" to "com.mixplorer",
        "luckypatcher" to "com.dimonvideo.luckypatcher",
        "instander" to "com.instander.android",
        "gbwhatsapp" to "com.gbwhatsapp",
        "truecaller" to "com.truecaller",
        "imo" to "com.imo.android.imoim",
        "likee" to "video.like",
        "bigo live" to "sg.bigo.live",
        "kwai" to "com.kwai.video",
        "joox" to "com.tencent.ibg.joox",
        "resso" to "com.moonvideo.android.resso",
        "smule" to "com.smule.singandroid",
        "starmaker" to "com.starmakerinteractive.starmaker"
    )

    data class Residuo(val carpeta: String, val paqueteAusente: String)

    /**
     * @param carpetasRaiz nombres de carpeta (no rutas) encontrados en la raíz
     *   del almacenamiento.
     * @param paquetesInstalados paquetes presentes según PackageManager.
     */
    fun encontrar(
        carpetasRaiz: List<String>,
        paquetesInstalados: Set<String>
    ): List<Residuo> =
        carpetasRaiz.mapNotNull { nombre ->
            val clave = nombre.lowercase(Locale.ROOT).trim()
            if (clave in CARPETAS_SAGRADAS) return@mapNotNull null
            val dueno = DUENOS_CONOCIDOS[clave] ?: return@mapNotNull null
            if (dueno in paquetesInstalados) return@mapNotNull null
            Residuo(carpeta = nombre, paqueteAusente = dueno)
        }.sortedBy { it.carpeta }
}
