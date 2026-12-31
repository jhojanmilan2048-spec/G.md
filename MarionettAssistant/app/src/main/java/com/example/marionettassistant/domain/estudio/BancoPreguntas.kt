package com.example.marionettassistant.domain.estudio

/**
 * M45-r13 — BANCO de práctica para la admisión UNA Puno (Biomédicas).
 * 48 preguntas de nivel verificado, 5 alternativas (A–E) como el examen
 * real, cada una con su explicación corta. Determinista: la práctica
 * funciona SIN modelo local y SIN internet.
 *
 * Distribución según el peso Biomédicas de referencia: Biología 8,
 * Química 6, RMatemático 6, RVerbal 6, Física 5, Matemáticas 8,
 * Historia 4, Geografía 3, Cívica 2.
 */
object BancoPreguntas {

    /** Una pregunta de práctica (la letra correcta es un índice 0..4). */
    data class Pregunta(
        val id: String,
        val tema: String,
        val enunciado: String,
        val opciones: List<String>,
        val correcta: Int,
        val explicacion: String
    )

    val TODAS: List<Pregunta> = listOf(
        // ── Biología y Anatomía (8) ─────────────────────────────────────
        Pregunta(
            "bio-1", "bio-celula",
            "La estructura que delimita la célula y regula el intercambio de sustancias con el medio es:",
            listOf("Membrana plasmática", "Cromosoma", "Nucléolo", "Ribosoma", "Aparato de Golgi"),
            0,
            "La membrana plasmática delimita la célula y es selectivamente permeable."
        ),
        Pregunta(
            "bio-2", "bio-celula",
            "El organelo encargado de producir ATP mediante la respiración celular es:",
            listOf("Lisosoma", "Mitocondria", "Vacuola", "Centrosoma", "Cloroplasto"),
            1,
            "La mitocondria es la central energética: respiración celular → ATP."
        ),
        Pregunta(
            "bio-3", "bio-transporte",
            "El paso del agua a través de una membrana semipermeable, desde donde hay MENOS soluto hacia donde hay MÁS, se llama:",
            listOf("Difusión simple", "Fagocitosis", "Ósmosis", "Transporte activo", "Exocitosis"),
            2,
            "Ósmosis = difusión del AGUA hacia la mayor concentración de soluto."
        ),
        Pregunta(
            "bio-4", "bio-mitosis",
            "El proceso de división celular que produce gametos con la MITAD de cromosomas es:",
            listOf("Mitosis", "Meiosis", "Citocinesis", "Apoptosis", "Intérphase"),
            1,
            "La meiosis reduce el número de cromosomas (2n → n) y forma gametos."
        ),
        Pregunta(
            "bio-5", "bio-genetica",
            "Al cruzar dos plantas híbridas Aa × Aa, la proporción FENOTÍPICA esperada en la descendencia es:",
            listOf("1:1", "3:1", "9:3:3:1", "1:2:1", "100 % dominante"),
            1,
            "Aa × Aa → 3 fenotipos dominantes : 1 recesivo (genotipos 1:2:1)."
        ),
        Pregunta(
            "bio-6", "bio-foto",
            "Durante la fotosíntesis, las plantas toman dióxido de carbono y agua y liberan:",
            listOf("Metano", "Nitrógeno", "Oxígeno", "Hidrógeno", "Vapor de plomo"),
            2,
            "6CO2 + 6H2O + luz → C6H12O6 + 6O2: el desecho es oxígeno."
        ),
        Pregunta(
            "bio-7", "bio-cuerpo",
            "El corazón humano tiene cuántas cámaras:",
            listOf("Dos", "Tres", "Cuatro", "Cinco", "Una"),
            2,
            "Dos aurículas + dos ventrículos = cuatro cámaras."
        ),
        Pregunta(
            "bio-8", "bio-cuerpo",
            "La prolongación de la neurona que CONDUCE el impulso nervioso alejándose del cuerpo celular es:",
            listOf("Dendrita", "Axón", "Núcleo", "Soma", "Mielina"),
            1,
            "Las dendritas reciben; el axón conduce el impulso hacia la sinapsis."
        ),
        // ── Química (6) ─────────────────────────────────────────────────
        Pregunta(
            "qui-1", "qui-atomo",
            "La partícula subatómica con carga eléctrica NEGATIVA es:",
            listOf("Protón", "Neutrón", "Electrón", "Positrón", "Fotón"),
            2,
            "Protón (+), neutrón (0), electrón (−)."
        ),
        Pregunta(
            "qui-2", "qui-atomo",
            "Los elementos que pertenecen al mismo GRUPO (columna) de la tabla periódica comparten:",
            listOf("La misma masa", "Los mismos electrones de valencia", "El mismo número de neutrones", "El mismo tamaño", "El mismo número total de electrones"),
            1,
            "Mismo grupo = misma valencia → propiedades químicas parecidas."
        ),
        Pregunta(
            "qui-3", "qui-mol",
            "¿Cuántos moles hay en 9 g de agua? (Masa molar del agua: 18 g/mol)",
            listOf("0,25 mol", "0,5 mol", "1 mol", "2 mol", "9 mol"),
            1,
            "n = m/M = 9/18 = 0,5 mol."
        ),
        Pregunta(
            "qui-4", "qui-ph",
            "Una solución con pH = 3 es:",
            listOf("Neutra", "Ácida", "Básica", "Salina", "Imposible"),
            1,
            "pH < 7 → ácido; 7 neutro; > 7 básico."
        ),
        Pregunta(
            "qui-5", "qui-enlace",
            "El enlace que se forma entre un metal y un no metal por TRANSFERENCIA de electrones es:",
            listOf("Covalente simple", "Iónico", "Metálico", "De hidrógeno", "Coordinado"),
            1,
            "Metal + no metal: el metal cede electrones → iones (ej. NaCl)."
        ),
        Pregunta(
            "qui-6", "qui-mezclas",
            "El agua con sal COMPLETAMENTE disuelta es un ejemplo de:",
            listOf("Mezcla heterogénea", "Suspensión", "Mezcla homogénea (disolución)", "Sustancia pura", "Coloide"),
            2,
            "Una disolución es homogénea: no se distinguen sus componentes."
        ),
        // ── Razonamiento Matemático (6) ─────────────────────────────────
        Pregunta(
            "rm-1", "rm-porcentaje",
            "En un grupo de 80 personas, 20 tienen una característica. ¿Qué porcentaje representan?",
            listOf("15 %", "20 %", "25 %", "40 %", "60 %"),
            2,
            "20/80 = 0,25 → 25 %."
        ),
        Pregunta(
            "rm-2", "rm-proporcion",
            "Si 3 cuadernos cuestan S/15, ¿cuánto cuestan 7 cuadernos del mismo tipo?",
            listOf("S/30", "S/33", "S/35", "S/36", "S/40"),
            2,
            "Regla de tres directa: 15/3 = 5 por cuaderno; 7 × 5 = 35."
        ),
        Pregunta(
            "rm-3", "rm-secuencias",
            "En la secuencia 2, 4, 8, 16, … el siguiente término es:",
            listOf("20", "24", "30", "32", "64"),
            3,
            "Cada término es el doble del anterior: 16 × 2 = 32."
        ),
        Pregunta(
            "rm-4", "rm-promedio",
            "El promedio de 4, 6, 8, 10 y 12 es:",
            listOf("8", "9", "10", "11", "12"),
            2,
            "Suma = 40; 40/5 = 10."
        ),
        Pregunta(
            "rm-5", "rm-edades",
            "Un padre tiene 36 años y su hijo 8. ¿En cuántos años el padre será el TRIPLE de la edad del hijo?",
            listOf("2", "4", "6", "8", "10"),
            2,
            "36 + x = 3(8 + x) → 36 + x = 24 + 3x → 12 = 2x → x = 6."
        ),
        Pregunta(
            "rm-6", "rm-secuencias",
            "Al lanzar un dado justo, la probabilidad de obtener un número PAR es:",
            listOf("1/6", "1/3", "1/2", "2/3", "5/6"),
            2,
            "Pares = {2, 4, 6} → 3 casos favorables de 6 → 1/2."
        ),
        // ── Razonamiento Verbal (6) ─────────────────────────────────────
        Pregunta(
            "rv-1", "rv-idea",
            "«Las abejas comunican la ubicación del alimento mediante la danza del bamboleo: la dirección indica el ángulo respecto al sol y su duración, la distancia. Así la colmena aprovecha las flores sin gastar energía de más.» La IDEA PRINCIPAL es:",
            listOf("Las abejas producen miel de flores lejanas", "Las abejas comunican la ubicación del alimento con una danza", "El sol guía a las abejas a la colmena", "Las abejas gastan mucha energía", "Las flores de lejos son mejores"),
            1,
            "Todo el párrafo desarrolla la danza como comunicación de la ubicación."
        ),
        Pregunta(
            "rv-2", "rv-sinonimo",
            "Un sinónimo de EFÍMERO es:",
            listOf("Duradero", "Fugaz", "Enorme", "Antiguo", "Visible"),
            1,
            "Efímero = que dura poco → fugaz."
        ),
        Pregunta(
            "rv-3", "rv-sinonimo",
            "Un ANTÓNIMO de ESCASO es:",
            listOf("Limitado", "Raro", "Abundante", "Pequeño", "Exiguo"),
            2,
            "Escaso = poco; su contrario es abundante (limitado/raro/exiguo son sinónimos)."
        ),
        Pregunta(
            "rv-4", "rv-conector",
            "«Quiero ir al cine; ___, tengo un examen mañana y debo estudiar.» El conector que completa con sentido contrario es:",
            listOf("por lo tanto", "sin embargo", "además", "es decir", "porque"),
            1,
            "«Sin embargo» expresa contraste entre lo que quiere y lo que debe hacer."
        ),
        Pregunta(
            "rv-5", "rv-analogia",
            "MÉDICO es a HOSPITAL como PROFESOR es a:",
            listOf("Libro", "Alumno", "ESCUELA", "Examen", "Tiza"),
            2,
            "Es la relación lugar de trabajo: médico→hospital; profesor→escuela."
        ),
        Pregunta(
            "rv-6", "rv-coherencia",
            "¿Cuál de las siguientes oraciones tiene concordancia y coherencia CORRECTAS?",
            listOf("Los estudiantes fueron a la visita guiada", "Los estudiantes fue a la visita guiada", "La visita guiada fueron muy útiles", "Los estudiante fuimos a la visita guiada", "La visita guiadas fueron al estudiante"),
            0,
            "Plural con plural: «los estudiantes fueron». Las demás rompen concordancia."
        ),
        // ── Física (5) ──────────────────────────────────────────────────
        Pregunta(
            "fis-1", "fis-mru",
            "Un auto viaja a 20 m/s durante 15 s con velocidad constante. ¿Qué distancia recorre?",
            listOf("150 m", "300 m", "350 m", "400 m", "500 m"),
            1,
            "MRU: d = v·t = 20 × 15 = 300 m."
        ),
        Pregunta(
            "fis-2", "fis-mru",
            "Un cuerpo cae en libertad (g ≈ 10 m/s², parte del reposo). Su velocidad a los 3 s es:",
            listOf("3 m/s", "10 m/s", "20 m/s", "30 m/s", "90 m/s"),
            3,
            "Caída libre: v = g·t = 10 × 3 = 30 m/s."
        ),
        Pregunta(
            "fis-3", "fis-newton",
            "Una fuerza actúa sobre 5 kg y le da aceleración de 4 m/s². El valor de la fuerza es:",
            listOf("9 N", "12 N", "20 N", "25 N", "1,25 N"),
            2,
            "Segunda ley de Newton: F = m·a = 5 × 4 = 20 N."
        ),
        Pregunta(
            "fis-4", "fis-energia",
            "Al empujar una caja con 10 N a lo largo de 3 m (fuerza y desplazamiento en la misma dirección), el trabajo es:",
            listOf("3 J", "13 J", "30 J", "33 J", "0,3 J"),
            2,
            "W = F·d = 10 × 3 = 30 J."
        ),
        Pregunta(
            "fis-5", "fis-presion",
            "Una fuerza de 200 N se aplica sobre un área de 2 m². La presión es:",
            listOf("400 Pa", "202 Pa", "100 Pa", "50 Pa", "0,01 Pa"),
            2,
            "P = F/A = 200/2 = 100 Pa."
        ),
        // ── Matemáticas (8) ─────────────────────────────────────────────
        Pregunta(
            "mat-1", "mat-fracciones",
            "El resultado de 2/3 + 1/6 es:",
            listOf("3/9", "4/9", "5/6", "1/2", "7/6"),
            2,
            "2/3 = 4/6; 4/6 + 1/6 = 5/6."
        ),
        Pregunta(
            "mat-2", "mat-mcd",
            "El mínimo común múltiplo de 4 y 6 es:",
            listOf("2", "12", "24", "10", "6"),
            1,
            "Múltiplos de 4: 4, 8, 12…; de 6: 6, 12… → mcm = 12."
        ),
        Pregunta(
            "mat-3", "mat-radicales",
            "La raíz cuadrada de 81 es:",
            listOf("7", "8", "9", "10", "27"),
            2,
            "9 × 9 = 81 → √81 = 9."
        ),
        Pregunta(
            "mat-4", "mat-ecuacion",
            "La solución de 2x + 6 = 20 es:",
            listOf("x = 5", "x = 6", "x = 7", "x = 8", "x = 13"),
            2,
            "2x = 14 → x = 7."
        ),
        Pregunta(
            "mat-5", "mat-productos",
            "El desarrollo de (a + b)² es:",
            listOf("a² + b²", "a² + 2ab + b²", "a² − 2ab + b²", "a² + b", "2a + 2b"),
            1,
            "Binomio al cuadrado (suma): a² + 2ab + b²."
        ),
        Pregunta(
            "mat-6", "mat-cuadratica",
            "Las raíces de x² − 5x + 6 = 0 son:",
            listOf("1 y 6", "2 y 3", "−2 y −3", "0 y 5", "5 y 6"),
            1,
            "Factoriza: (x − 2)(x − 3) = 0 → x = 2 y x = 3."
        ),
        Pregunta(
            "mat-7", "mat-pitagoras",
            "En un triángulo rectángulo de catetos 3 y 4, la hipotenusa mide:",
            listOf("5", "6", "7", "12", "25"),
            0,
            "Pitágoras: h² = 3² + 4² = 25 → h = 5."
        ),
        Pregunta(
            "mat-8", "mat-areas",
            "El área de un círculo de radio 3 (π ≈ 3,14) es aproximadamente:",
            listOf("9,42", "18,84", "28,26", "31,4", "37,68"),
            2,
            "A = π·r² = 3,14 × 9 = 28,26."
        ),
        // ── Historia (4) ────────────────────────────────────────────────
        Pregunta(
            "his-1", "his-conquista",
            "En 1532, Francisco Pizarro capturó al inca Atahualpa en la ciudad de:",
            listOf("Cusco", "Cajamarca", "Puno", "Lima", "Huancavelica"),
            1,
            "La captura de Atahualpa ocurrió en Cajamarca, en 1532."
        ),
        Pregunta(
            "his-2", "his-independencia",
            "José de San Martín proclamó la independencia del Perú en el año:",
            listOf("1812", "1821", "1824", "1839", "1879"),
            1,
            "San Martín proclamó la independencia el 28 de julio de 1821."
        ),
        Pregunta(
            "his-3", "his-independencia",
            "La batalla que selló la independencia del PERÚ en 1824 fue:",
            listOf("Junín", "Ayacucho", "Arica", "Huamanga", "Tarapacá"),
            1,
            "Ayacucho (9 de diciembre de 1824) derrotó al virreinato; Junín fue antes (1824) pero la decisiva que selló fue Ayacucho."
        ),
        Pregunta(
            "his-4", "his-republica",
            "La Guerra del Pacífico (1879–1883) enfrentó a Perú y Bolivia contra:",
            listOf("Argentina", "Ecuador", "Chile", "Colombia", "Brasil"),
            2,
            "Perú y Bolivia contra Chile por el salitre y territorios del sur."
        ),
        // ── Geografía (3) ───────────────────────────────────────────────
        Pregunta(
            "geo-1", "geo-relieve",
            "Las tres regiones naturales CLÁSICAS del Perú son:",
            listOf("Costa, sierra y selva", "Norte, centro y sur", "Costa alta, costa baja y mar", "Andes, Amazonía y Titicaca", "Llanura, meseta y delta"),
            0,
            "La clasificación clásica de Javier Pulgar Vidal simplificada: costa, sierra y selva."
        ),
        Pregunta(
            "geo-2", "geo-hidro",
            "El lago NAVEGABLE más alto del mundo, compartido entre Perú y Bolivia, es:",
            listOf("Junín", "Titicaca", "Llanganuco", "Chinchero", "Umayo"),
            1,
            "El Titicaca (~3812 msnm), compartido con Bolivia; es el orgullo puneño."
        ),
        Pregunta(
            "geo-3", "geo-clima",
            "El clima del altiplano puneño (más de 3800 msnm) se caracteriza por:",
            listOf("Calor tropical constante", "Frío de altura con heladas nocturnas", "Lluvias todo el año y calor húmedo", "Clima templado mediterráneo", "Clima polar permanente"),
            1,
            "Altura extrema: aire frío, gran amplitud térmica diaria y heladas."
        ),
        // ── Cívica (2) ──────────────────────────────────────────────────
        Pregunta(
            "civ-1", "civ-constitucion",
            "La Constitución política VIGENTE del Perú fue dada en el año:",
            listOf("1979", "1988", "1993", "2000", "2016"),
            2,
            "La Constitución de 1993 es la vigente (la de 1979 fue la anterior)."
        ),
        Pregunta(
            "civ-2", "civ-estado",
            "Los tres PODERES del Estado peruano son:",
            listOf("Ejecutivo, Legislativo y Judicial", "Presidente, Congreso y RENIEC", "Municipal, Regional y Nacional", "Fiscal, Policial y Militar", "Central, Andino y Amazónico"),
            0,
            "El Estado se divide en Ejecutivo, Legislativo y Judicial (independientes)."
        )
    )

    /** Preguntas del tema pedido (o todas si no hay tema específico). */
    fun delTema(temaId: String): List<Pregunta> = TODAS.filter { it.tema == temaId }

    fun porId(id: String): Pregunta? = TODAS.firstOrNull { it.id == id }

    /** Letra (A–E) de la opción correcta. */
    fun letraDe(p: Pregunta): String = "ABCDE"[p.correcta].toString()
}
