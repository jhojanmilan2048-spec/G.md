package com.example.marionettassistant.data.local.dao

import androidx.room.*
import com.example.marionettassistant.data.local.entities.ConversationMetadata
import kotlinx.coroutines.flow.Flow

@Dao
interface ConversationDao {

    // ── Existentes (NO TOCAR) ─────────────────────────────────────────
    @Query("SELECT * FROM conversation_metadata WHERE id = 1")
    fun getMetadata(): Flow<ConversationMetadata?>

    @Query("SELECT * FROM conversation_metadata WHERE id = 1")
    suspend fun getMetadataSync(): ConversationMetadata?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun updateMetadata(metadata: ConversationMetadata)

    @Query("UPDATE conversation_metadata SET lastInteractionTimestamp = :timestamp WHERE id = 1")
    suspend fun updateLastInteraction(timestamp: Long)

    // ── Nuevos (necesarios para GroqRepository) ───────────────────────

    /** Sincroniza el contador con los mensajes retenidos en Room. */
    @Query("UPDATE conversation_metadata SET totalMessages = :count WHERE id = 1")
    suspend fun setTotalMessages(count: Int)

    /**
     * Reduce el nivel de paciencia.
     * PatienceLevel nunca baja de 0.
     * @param amount Puntos a reducir (default 5)
     */
    @Query("""
        UPDATE conversation_metadata 
        SET patienceLevel = MAX(0, patienceLevel - :amount)
        WHERE id = 1
    """)
    suspend fun decrementPatience(amount: Int = 5)

    /**
     * Restaura la paciencia (ej: cuando el usuario es amable).
     * PatienceLevel nunca sube de 100.
     * @param amount Puntos a restaurar (default 3)
     */
    @Query("""
        UPDATE conversation_metadata 
        SET patienceLevel = MIN(100, patienceLevel + :amount)
        WHERE id = 1
    """)
    suspend fun restorePatience(amount: Int = 3)

    /**
     * Obtiene solo el nivel de paciencia actual.
     * Más eficiente que traer todo el objeto.
     */
    @Query("SELECT patienceLevel FROM conversation_metadata WHERE id = 1")
    suspend fun getPatienceLevel(): Int?

    /**
     * Resetea la metadata a valores iniciales.
     * Usado cuando se limpia el historial completo.
     */
    @Query("""
        UPDATE conversation_metadata 
        SET patienceLevel = 100,
            totalMessages = 0,
            lastInteractionTimestamp = :timestamp
        WHERE id = 1
    """)
    suspend fun resetMetadata(timestamp: Long = System.currentTimeMillis())
}