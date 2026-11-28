package com.example.marionettassistant

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

// ✅ CAMBIO: Se agrega índice en 'etiqueta' y 'fraseUsuario'
// ANTES: Room hacía un full table scan en cada búsqueda → tardaba segundos
// AHORA: Room usa el índice para encontrar resultados instantáneamente
@Entity(
    tableName = "tabla_memoria",
    indices = [
        Index(value = ["etiqueta"]),
        Index(value = ["fraseUsuario"])
    ]
)
data class MemoriaIA(
    @PrimaryKey(autoGenerate = true) val id: Int = 0,
    val fraseUsuario: String,
    val etiqueta: String
)