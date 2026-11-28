package com.example.marionettassistant.data.local.dao

import androidx.room.*
import com.example.marionettassistant.data.local.entities.MessageEntity
import kotlinx.coroutines.flow.Flow

@Dao
interface MessageDao {

    // ── Existentes (NO TOCAR) ─────────────────────────────────────────
    @Query("SELECT * FROM messages ORDER BY timestamp ASC, id ASC")
    fun getAllMessages(): Flow<List<MessageEntity>>

    @Query("SELECT * FROM messages ORDER BY timestamp DESC, id DESC LIMIT :limit")
    suspend fun getRecentMessages(limit: Int): List<MessageEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertMessage(message: MessageEntity): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertMessages(messages: List<MessageEntity>)

    @Query("DELETE FROM messages")
    suspend fun clearAllMessages()

    /** Conserva los mensajes no-loading más recientes y elimina el resto. */
    @Query("""
        DELETE FROM messages
        WHERE id NOT IN (
            SELECT id FROM messages
            WHERE isLoading = 0
            ORDER BY timestamp DESC, id DESC
            LIMIT :maxMessages
        )
    """)
    suspend fun retainLatestMessages(maxMessages: Int)

    @Query("DELETE FROM messages WHERE id = :messageId")
    suspend fun deleteMessage(messageId: Long)

    @Query("SELECT * FROM messages WHERE imageBase64 IS NOT NULL ORDER BY timestamp DESC")
    suspend fun getMessagesWithImages(): List<MessageEntity>

    // ── Nuevos (necesarios para GroqRepository) ───────────────────────

    /**
     * Elimina el mensaje de loading por ID.
     * CRÍTICO: evita loading infinito si la API falla.
     * Alias explícito de deleteMessage para claridad en Repository.
     */
    @Query("DELETE FROM messages WHERE id = :id AND isLoading = 1")
    suspend fun deleteLoadingMessage(id: Long)

    /**
     * Cuenta mensajes totales (sin loading).
     * Usado para sincronizar con ConversationMetadata.totalMessages.
     */
    @Query("SELECT COUNT(*) FROM messages WHERE isLoading = 0")
    suspend fun countMessages(): Int

    /**
     * Busca mensajes por contenido (para RAG desde mensajes recientes).
     * Fase 2: búsqueda semántica básica.
     */
    @Query("""
        SELECT * FROM messages 
        WHERE content LIKE '%' || :query || '%'
        AND isLoading = 0
        ORDER BY timestamp DESC 
        LIMIT :limit
    """)
    suspend fun searchMessages(query: String, limit: Int = 5): List<MessageEntity>

    /**
     * Obtiene el último mensaje de Marionett.
     * Usado por ProactiveMessageWorker para contexto.
     */
    @Query("""
        SELECT * FROM messages 
        WHERE sender = 'MARIONETT' 
        AND isLoading = 0
        ORDER BY timestamp DESC 
        LIMIT 1
    """)
    suspend fun getLastMarionettMessage(): MessageEntity?

    /**
     * Limpia mensajes de loading huérfanos.
     * Llamado en el inicio de la app por si crasheó con loading activo.
     */
    @Query("DELETE FROM messages WHERE isLoading = 1")
    suspend fun clearOrphanLoadingMessages()
}