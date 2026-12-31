package com.example.marionettassistant.domain.estudio

/**
 * M45-r13/r14/r15 — BANCO de práctica para la admisión UNA Puno
 * (Biomédicas). 90 preguntas de nivel verificado, 5 alternativas (A–E)
 * como el examen real, cada una con su explicación corta. Determinista:
 * la práctica funciona SIN modelo local y SIN internet.
 *
 * Distribución por peso Biomédicas: Biología 14, Química 12,
 * RMatemático 11, RVerbal 11, Física 10, Matemáticas 15, Historia 7,
 * Geografía 6, Cívica 4. Con eso el SIMULACRO de 48 conocimientos
 * (matriz real) siempre tiene preguntas suficientes por asignatura.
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
        ),
        // ── M45-r14: +24 preguntas (banco 72) ───────────────────────────
        // Biología
        Pregunta(
            "bio-9", "bio-genetica",
            "La molécula que almacena la información genética de la célula es:",
            listOf("El ARN mensajero", "La proteína", "El ADN", "La grasa", "La glucosa"),
            2,
            "El ADN contiene las instrucciones genéticas; el ARN es el mensajero."
        ),
        Pregunta(
            "bio-10", "bio-transporte",
            "Un glóbulo rojo colocado en agua DESTILADA:",
            listOf("Sale agua y se arruga", "Entra agua y puede reventar", "No cambia", "Se divide", "Fabrica proteínas"),
            1,
            "El medio externo es hipotónico: el agua entra por ósmosis y la célula puede lisar."
        ),
        Pregunta(
            "bio-11", "bio-cuerpo",
            "El sistema que transporta OXÍGENO a las células del cuerpo es:",
            listOf("El digestivo", "El respiratorio junto al circulatorio", "El óseo", "El excretor", "El endocrino"),
            1,
            "El respiratorio toma el O2 y el circulatorio (sangre) lo reparte a las células."
        ),
        // Química
        Pregunta(
            "qui-7", "qui-atomo",
            "El número ATÓMICO de un elemento indica la cantidad de:",
            listOf("Neutrones", "Protones", "Protones + neutrones", "Moléculas", "Valencias"),
            1,
            "Z = número de protones (identifica al elemento)."
        ),
        Pregunta(
            "qui-8", "qui-mezclas",
            "Un método para SEPARAR la sal del agua de una disolución es:",
            listOf("Filtración", "Evaporación", "Imantación", "Tamizado", "Decantación del sal"),
            1,
            "La sal disuelta no se filtra: se evapora el agua y queda el soluto."
        ),
        Pregunta(
            "qui-9", "qui-ph",
            "Un jugo tiene pH ≈ 4 y un jabón pH ≈ 10. Entonces:",
            listOf("Ambos son básicos", "El jugo es ácido y el jabón básico", "El jugo es básico y el jabón ácido", "Ambos son ácidos", "Ambos son neutros"),
            1,
            "pH 4 < 7 → ácido (jugo); pH 10 > 7 → básico (jabón)."
        ),
        // Razonamiento Matemático
        Pregunta(
            "rm-7", "rm-porcentaje",
            "Un polo de S/80 tiene 25 % de descuento. El precio final es:",
            listOf("S/50", "S/55", "S/60", "S/64", "S/70"),
            2,
            "25 % de 80 = 20; 80 − 20 = 60."
        ),
        Pregunta(
            "rm-8", "rm-proporcion",
            "Si 6 obreros construyen un muro en 10 días, 12 obreros del mismo rendimiento lo hacen en:",
            listOf("4 días", "5 días", "6 días", "15 días", "20 días"),
            1,
            "Proporcionalidad INVERSA: doble de obreros → la mitad de días = 5."
        ),
        Pregunta(
            "rm-9", "rm-secuencias",
            "Al lanzar una moneda justa DOS veces, la probabilidad de DOS caras es:",
            listOf("1/2", "1/3", "1/4", "2/3", "3/4"),
            2,
            "Casos: CC, CS, SC, SS → 1 favorable de 4 = 1/4."
        ),
        // Razonamiento Verbal
        Pregunta(
            "rv-7", "rv-sinonimo",
            "Un sinónimo de INQUISIDOR (el que pregunta sin descanso) es:",
            listOf("Discreto", "Indagador", "Silencioso", "Alegre", "Torpe"),
            1,
            "Inquisidor = que indaga e investiga con insistencia."
        ),
        Pregunta(
            "rv-8", "rv-conector",
            "«No estudió ___ llegó tarde al examen.» El conector que indica CAUSA es:",
            listOf("porque", "aunque", "por lo tanto", "mientras", "aun así"),
            0,
            "«Porque» introduce la causa; las demás son concesivas, consecutivas o temporales."
        ),
        Pregunta(
            "rv-9", "rv-coherencia",
            "El ORDEN lógico es: (1) El agua hierve a los 100 °C. (2) Al hervir, libera burbujas de vapor. (3) El vapor sube y escapa de la olla.",
            listOf("1, 2, 3", "2, 1, 3", "3, 2, 1", "2, 3, 1", "1, 3, 2"),
            0,
            "General (hierve) → proceso (burbujas) → resultado (escapa)."
        ),
        // Física
        Pregunta(
            "fis-6", "fis-newton",
            "Si la fuerza NETA sobre un cuerpo es cero, el cuerpo:",
            listOf("Siempre se detiene", "Mantiene reposo o velocidad constante", "Acelera siempre", "Cambia de dirección", "Pierde masa"),
            1,
            "Primera ley de Newton (inercia): sin fuerza neta, la velocidad no cambia."
        ),
        Pregunta(
            "fis-7", "fis-mru",
            "Un tren recorre 240 km en 3 horas con velocidad constante. Va a:",
            listOf("60 km/h", "70 km/h", "80 km/h", "90 km/h", "120 km/h"),
            2,
            "v = d/t = 240/3 = 80 km/h."
        ),
        Pregunta(
            "fis-8", "fis-energia",
            "La energía de un cuerpo por estar EN MOVIMIENTO es la energía:",
            listOf("Potencial", "Cinética", "Química", "Nuclear", "Elástica"),
            1,
            "Cinética = por movimiento; potencial = por posición o deformación."
        ),
        // Matemáticas
        Pregunta(
            "mat-9", "mat-ecuacion",
            "Si 3x − 5 = x + 7, entonces x vale:",
            listOf("2", "4", "6", "8", "12"),
            2,
            "3x − x = 7 + 5 → 2x = 12 → x = 6."
        ),
        Pregunta(
            "mat-10", "mat-mcd",
            "¿Cuántos números de 2 cifras son múltiplos de 9?",
            listOf("9", "10", "11", "12", "18"),
            1,
            "De 18 a 99: 18, 27, …, 99 → (99 − 18)/9 + 1 = 10."
        ),
        Pregunta(
            "mat-11", "mat-areas",
            "Un cuadrado tiene área de 64 m². Su perímetro es:",
            listOf("16 m", "24 m", "32 m", "36 m", "48 m"),
            2,
            "Lado = √64 = 8; perímetro = 4 × 8 = 32 m."
        ),
        Pregunta(
            "mat-12", "mat-pitagoras",
            "En un triángulo rectángulo la hipotenusa es 13 y un cateto 5. El otro cateto mide:",
            listOf("8", "10", "12", "14", "18"),
            2,
            "Cateto = √(169 − 25) = √144 = 12."
        ),
        // Historia
        Pregunta(
            "his-5", "his-independencia",
            "El imperio inca se llamaba:",
            listOf("Virreinato del Perú", "Tahuantinsuyo", "Audiencia de Charcas", "Confederación Perú-Boliviana", "Altiplano"),
            1,
            "Tahuantinsuyo = «las cuatro regiones» del imperio inca."
        ),
        Pregunta(
            "his-6", "his-republica",
            "El virreinato del Perú terminó oficialmente en:",
            listOf("1532", "1572", "1821", "1824", "1839"),
            3,
            "Terminó con la capitulación de Ayacucho (diciembre de 1824)."
        ),
        // Geografía
        Pregunta(
            "geo-4", "geo-relieve",
            "El Perú limita al SUR con:",
            listOf("Ecuador", "Colombia", "Bolivia", "Chile", "Brasil"),
            3,
            "Sur: Chile; sureste: Bolivia; norte: Ecuador y Colombia; este: Brasil."
        ),
        Pregunta(
            "geo-5", "geo-hidro",
            "El río MÁS CAUDALOSO que corre por el Perú es el:",
            listOf("Rímac", "Amazonas", "Majes", "Santa", "Pilcomayo"),
            1,
            "El Amazonas (nace en Nareuda, Arequipa) es el más caudaloso del país y del mundo."
        ),
        // Cívica
        Pregunta(
            "civ-3", "civ-constitucion",
            "Los símbolos de la patria peruana son la bandera, el escudo y:",
            listOf("El cóndor", "El himno nacional", "La quena", "El sombrero", "La vicuña"),
            1,
            "Bandera, escudo e himno nacional son los tres símbolos oficiales."
        ),
        // ── M45-r15 (banco 72 → 90): 18 preguntas nuevas ────────────────
        Pregunta(
            "bio-12", "bio-genetica",
            "En un cruzamiento entre plantas heterocigotas (Aa × Aa), la proporción FENOTÍPICA esperada en la descendencia es:",
            listOf("3:1", "1:2:1", "1:1", "9:3:3:1", "100 % dominante"),
            0,
            "Aa × Aa → 1 AA : 2 Aa : 1 aa; AA y Aa muestran el fenotipo dominante: 3:1 (1:2:1 es la genotípica)."
        ),
        Pregunta(
            "bio-13", "bio-transporte",
            "Si se coloca una célula animal en una solución HIPERTÓNICA, la célula:",
            listOf("Se hincha hasta romperse", "Se deshidrata y se encoge", "Mantiene su volumen", "Divide su núcleo", "Pasa a turgencia"),
            1,
            "Hipertónica = más solutos afuera → el agua SALE por osmosis; la célula se encoge (turgencia ocurre en hipotónica y en vegetales)."
        ),
        Pregunta(
            "bio-14", "bio-mitosis",
            "El proceso que reduce a la MITAD el número de cromosomas (2n → n) es:",
            listOf("Mitosis", "Meiosis", "Interfase", "Citocinesis", "Apoptosis"),
            1,
            "La meiosis son dos divisiones sucesivas que producen 4 células haploides (gametos); la mitosis conserva el número 2n."
        ),
        Pregunta(
            "qui-10", "qui-mol",
            "¿Cuántos gramos de agua (H2O, masa molar 18 g/mol) hay en 2 moles?",
            listOf("9 g", "18 g", "36 g", "54 g", "72 g"),
            2,
            "m = n × M = 2 mol × 18 g/mol = 36 g."
        ),
        Pregunta(
            "qui-11", "qui-ph",
            "Una solución con [H+] = 10⁻³ M tiene un pH de:",
            listOf("1", "3", "7", "11", "−3"),
            1,
            "pH = −log[H+] = −log(10⁻³) = 3 → solución ácida (7 sería neutra)."
        ),
        Pregunta(
            "qui-12", "qui-enlace",
            "El enlace que se forma entre un METAL y un NO METAL por transferencia de electrones es:",
            listOf("Covalente simple", "Iónico", "Metálico", "Puente de hidrógeno", "De London"),
            1,
            "El metal cede electrones al no metal → iones de carga opuesta se atraen (ej.: NaCl). El covalente COMPARTE."
        ),
        Pregunta(
            "rm-10", "rm-secuencias",
            "¿Qué número continúa la secuencia 2, 6, 12, 20, 30, …?",
            listOf("36", "40", "42", "44", "46"),
            2,
            "Las diferencias crecen de 2 en 2 (4, 6, 8, 10, 12): 30 + 12 = 42. Patrón general: n × (n+1)."
        ),
        Pregunta(
            "rm-11", "rm-promedio",
            "El promedio de 5 notas es 12. Si una nota de 16 se reemplaza por una de 8, el nuevo promedio es:",
            listOf("10", "10,4", "11", "11,2", "12"),
            1,
            "Suma original: 5 × 12 = 60; nueva suma: 60 − 16 + 8 = 52; 52 ÷ 5 = 10,4."
        ),
        Pregunta(
            "rv-10", "rv-analogia",
            "PALA es a CAVAR como CUCHILLO es a:",
            listOf("Cocina", "Cortar", "Cuchara", "Filoso", "Pan"),
            1,
            "Relación instrumento → función: la pala sirve para cavar; el cuchillo, para cortar (Cocina es el LUGAR, no la función)."
        ),
        Pregunta(
            "rv-11", "rv-conector",
            "El conector adecuado en «Estudió toda la semana; ____, aprobó el examen» es:",
            listOf("sin embargo", "por lo tanto", "mientras", "aunque", "por ejemplo"),
            1,
            "Relación causa → efecto: «por lo tanto» introduce la conclusión; «sin embargo» y «aunque» marcan contraste."
        ),
        Pregunta(
            "fis-9", "fis-energia",
            "Un cuerpo de 2 kg se mueve a 3 m/s. Su energía cinética es:",
            listOf("3 J", "6 J", "9 J", "12 J", "18 J"),
            2,
            "Ec = ½ × m × v² = ½ × 2 × 3² = 9 julios (¡no olvidar el cuadrado de la velocidad!)."
        ),
        Pregunta(
            "fis-10", "fis-presion",
            "En un líquido (P = ρ·g·h), si se DUPLICA la profundidad, la presión:",
            listOf("Se reduce a la mitad", "No cambia", "Se duplica", "Se cuadruplica", "Se anula"),
            2,
            "P es proporcional a h con ρ y g constantes: doble profundidad → doble presión."
        ),
        Pregunta(
            "mat-13", "mat-fracciones",
            "¿Cuál es el resultado de (2/3) + (1/6)?",
            listOf("3/9", "1/2", "5/6", "2/9", "3/4"),
            2,
            "MCM(3,6) = 6: 2/3 = 4/6; 4/6 + 1/6 = 5/6 (sumar numeradores con el MISMO denominador)."
        ),
        Pregunta(
            "mat-14", "mat-cuadratica",
            "Las soluciones de x² − 5x + 6 = 0 son:",
            listOf("x = 1 y x = 6", "x = −2 y x = −3", "x = 2 y x = 3", "x = −1 y x = −6", "x = 0 y x = 5"),
            2,
            "Factoriza (x − 2)(x − 3) = 0 → x = 2 o x = 3 (dos números que suman 5 y multiplican 6)."
        ),
        Pregunta(
            "mat-15", "mat-pitagoras",
            "En un triángulo rectángulo de catetos 6 y 8, la hipotenusa mide:",
            listOf("9", "10", "12", "14", "48"),
            1,
            "h² = 6² + 8² = 36 + 64 = 100 → h = 10 (terna pitagórica 3-4-5 ampliada ×2)."
        ),
        Pregunta(
            "his-7", "his-independencia",
            "La independencia del Perú se PROCLAMÓ el:",
            listOf("28 de julio de 1821", "9 de diciembre de 1824", "5 de mayo de 1821", "28 de julio de 1811", "21 de agosto de 1820"),
            0,
            "San Martín proclamó la independencia el 28 de julio de 1821; Ayacucho (9/12/1824) consolidó el fin del poder español."
        ),
        Pregunta(
            "geo-6", "geo-relieve",
            "La región natural entre 4 100 y 4 800 msnm, de mesetas con pastos para alpaca y vicuña, se llama:",
            listOf("Quechua", "Suni", "Puna", "Yunga", "Rupa Rupa"),
            2,
            "Puna: 4 100–4 800 msnm, mesetas altoandinas; el altiplano de Puno está en la transición Suni–Puna (Puno ciudad ≈ 3 810 m)."
        ),
        Pregunta(
            "civ-4", "civ-estado",
            "¿Cuántos años dura el mandato de un congresista de la República en el Perú?",
            listOf("3 años", "4 años", "5 años", "6 años", "7 años"),
            2,
            "El Congreso dura 5 años (Constitución 1993, art. 90); el presidente también 5, sin reelección inmediata."
        )
    )

    /** Preguntas del tema pedido (o todas si no hay tema específico). */
    fun delTema(temaId: String): List<Pregunta> = TODAS.filter { it.tema == temaId }

    fun porId(id: String): Pregunta? = TODAS.firstOrNull { it.id == id }

    /** Letra (A–E) de la opción correcta. */
    fun letraDe(p: Pregunta): String = "ABCDE"[p.correcta].toString()

    // ── M45-r15: SIMULACRO con la matriz REAL (48 conocimientos) ──

    /** Mapa tema → asignatura (para armar el simulacro por asignatura). */
    private val asignaturaDeTema: Map<String, String> =
        UnaAdmision.TEMAS.associate { it.id to it.asignatura }

    /** Todas las preguntas de UNA asignatura, en orden fijo por id. */
    fun deAsignatura(asignaturaId: String): List<Pregunta> =
        TODAS.filter { asignaturaDeTema[it.tema] == asignaturaId }
            .sortedBy { it.id }

    /**
     * Las 48 preguntas de conocimientos del simulacro con el NÚMERO REAL de
     * cada asignatura en la matriz Biomédicas (bio 6, qui 5, RM 6, RV 6,
     * física 5, matemáticas 10, historia 4, geografía 3, cívica 3).
     * Determinista y SIN azar: la selección ROTA según el día del año —
     * el mismo día siempre da el mismo set; al día siguiente cambia la
     * rotación y entran preguntas que antes no salían.
     */
    fun simulacro(diaDelAnio: Int): List<Pregunta> = UnaAdmision.ASIGNATURAS.flatMap { a ->
        val pool = deAsignatura(a.id)
        val n = minOf(a.preguntas, pool.size)
        val inicio = diaDelAnio % pool.size.coerceAtLeast(1)
        (0 until n).map { i -> pool[(inicio + i) % pool.size] }
    }
}
