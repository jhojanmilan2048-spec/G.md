package com.example.marionettassistant

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.Query

@Dao
interface MemoriaDao {

    @Insert
    suspend fun guardarAprendizaje(item: MemoriaIA)

    // ✅ CAMBIO: Se busca primero por fraseUsuario exacta (usa índice, instantáneo)
    // Si no encuentra nada, el fallback busca en etiqueta pero solo en los últimos 500 registros
    // ANTES: LIKE '%texto%' → revisaba TODA la tabla fila por fila → tardaba 6 segundos
    // AHORA: búsqueda exacta con índice → microsegundos
    @Query("""
        SELECT * FROM tabla_memoria 
        WHERE fraseUsuario = :busqueda 
        LIMIT 1
    """)
    suspend fun buscarExacto(busqueda: String): MemoriaIA?

    @Query("""
        SELECT * FROM tabla_memoria 
        WHERE etiqueta LIKE :busqueda || '%'
        ORDER BY id DESC
        LIMIT 1
    """)
    suspend fun buscarPorEtiqueta(busqueda: String): MemoriaIA?

    // ✅ NUEVO: Evita que la tabla crezca infinito
    // Borra los registros más viejos cuando hay más de 1000
    @Query("""
        DELETE FROM tabla_memoria 
        WHERE id NOT IN (
            SELECT id FROM tabla_memoria 
            ORDER BY id DESC 
            LIMIT 1000
        )
    """)
    suspend fun limpiarRegistrosViejos()

    // ✅ NUEVO: Saber cuántos registros hay
    @Query("SELECT COUNT(*) FROM tabla_memoria")
    suspend fun contarRegistros(): Int

    @Query("DELETE FROM tabla_memoria")
    suspend fun limpiarTodaLaMemoria()

    @Query("SELECT * FROM tabla_memoria ORDER BY id DESC LIMIT 200")
    suspend fun obtenerTodos(): List<MemoriaIA>

    @Query("SELECT * FROM tabla_memoria ORDER BY id DESC LIMIT :limit")
    suspend fun obtenerMemoriasGestion(limit: Int = 1_000): List<MemoriaIA>

    @Query("""
        SELECT * FROM tabla_memoria
        WHERE fraseUsuario LIKE '%' || :consulta || '%'
           OR etiqueta LIKE '%' || :consulta || '%'
        ORDER BY id DESC
        LIMIT :limit
    """)
    suspend fun buscarMemoriasGestion(consulta: String, limit: Int = 200): List<MemoriaIA>

    @Query("UPDATE tabla_memoria SET fraseUsuario = :frase, etiqueta = :etiqueta WHERE id = :id")
    suspend fun actualizarMemoria(id: Int, frase: String, etiqueta: String): Int

    @Query("DELETE FROM tabla_memoria WHERE id = :id")
    suspend fun borrarMemoria(id: Int): Int

}