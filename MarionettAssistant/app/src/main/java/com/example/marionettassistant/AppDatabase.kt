package com.example.marionettassistant

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import com.example.marionettassistant.data.local.dao.ConversationDao
import com.example.marionettassistant.data.local.dao.MessageDao
import com.example.marionettassistant.data.local.entities.ConversationMetadata
import com.example.marionettassistant.data.local.entities.MessageEntity

@Database(
    entities = [
        MemoriaIA::class,
        MessageEntity::class,
        ConversationMetadata::class
    ],
    version = 5,
    exportSchema = false
)
abstract class AppDatabase : RoomDatabase() {

    abstract fun memoriaDao(): MemoriaDao
    abstract fun messageDao(): MessageDao
    abstract fun conversationDao(): ConversationDao

    companion object {
        @Volatile
        private var INSTANCE: AppDatabase? = null

        fun getDatabase(context: Context): AppDatabase {
            return INSTANCE ?: synchronized(this) {
                val instance = Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "marionett_database"
                )
                    .addMigrations(MIGRATION_1_2, MIGRATION_2_3, MIGRATION_3_4, MIGRATION_4_5)
                    .build()
                INSTANCE = instance
                instance
            }
        }

        // Migración v1 → v2: índices de la memoria de largo plazo.
        val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(database: SupportSQLiteDatabase) {
                database.execSQL(
                    "CREATE INDEX IF NOT EXISTS index_tabla_memoria_etiqueta ON tabla_memoria(etiqueta)"
                )
                database.execSQL(
                    "CREATE INDEX IF NOT EXISTS index_tabla_memoria_fraseUsuario ON tabla_memoria(fraseUsuario)"
                )
            }
        }

        // Migración v2 → v3: nuevas tablas del chat.
        val MIGRATION_2_3 = object : Migration(2, 3) {
            override fun migrate(database: SupportSQLiteDatabase) {
                database.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS messages (
                        id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
                        content TEXT NOT NULL,
                        sender TEXT NOT NULL,
                        timestamp INTEGER NOT NULL,
                        isLoading INTEGER NOT NULL DEFAULT 0,
                        emotion TEXT,
                        imageBase64 TEXT
                    )
                    """.trimIndent()
                )

                database.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS conversation_metadata (
                        id INTEGER PRIMARY KEY NOT NULL,
                        lastInteractionTimestamp INTEGER NOT NULL,
                        patienceLevel INTEGER NOT NULL DEFAULT 100,
                        totalMessages INTEGER NOT NULL DEFAULT 0
                    )
                    """.trimIndent()
                )
            }
        }

        // Migración v3 → v4: normaliza los defaults SQL para instalaciones
        // v3 creadas desde cero y para las que llegaron a v3 desde una migración.
        val MIGRATION_3_4 = object : Migration(3, 4) {
            override fun migrate(database: SupportSQLiteDatabase) {
                database.execSQL("ALTER TABLE messages RENAME TO messages_v3")
                database.execSQL(
                    """
                    CREATE TABLE messages (
                        id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
                        content TEXT NOT NULL,
                        sender TEXT NOT NULL,
                        timestamp INTEGER NOT NULL,
                        isLoading INTEGER NOT NULL DEFAULT 0,
                        emotion TEXT,
                        imageBase64 TEXT
                    )
                    """.trimIndent()
                )
                database.execSQL(
                    """
                    INSERT INTO messages (id, content, sender, timestamp, isLoading, emotion, imageBase64)
                    SELECT id, content, sender, timestamp, isLoading, emotion, imageBase64
                    FROM messages_v3
                    """.trimIndent()
                )
                database.execSQL("DROP TABLE messages_v3")

                database.execSQL(
                    "ALTER TABLE conversation_metadata RENAME TO conversation_metadata_v3"
                )
                database.execSQL(
                    """
                    CREATE TABLE conversation_metadata (
                        id INTEGER NOT NULL,
                        lastInteractionTimestamp INTEGER NOT NULL,
                        patienceLevel INTEGER NOT NULL DEFAULT 100,
                        totalMessages INTEGER NOT NULL DEFAULT 0,
                        PRIMARY KEY(id)
                    )
                    """.trimIndent()
                )
                database.execSQL(
                    """
                    INSERT INTO conversation_metadata (id, lastInteractionTimestamp, patienceLevel, totalMessages)
                    SELECT id, lastInteractionTimestamp, patienceLevel, totalMessages
                    FROM conversation_metadata_v3
                    """.trimIndent()
                )
                database.execSQL("DROP TABLE conversation_metadata_v3")
            }
        }

        // Migración v4 → v5: reconstruye el contador con los mensajes ya guardados.
        val MIGRATION_4_5 = object : Migration(4, 5) {
            override fun migrate(database: SupportSQLiteDatabase) {
                database.execSQL(
                    """
                    UPDATE conversation_metadata
                    SET totalMessages = (
                        SELECT COUNT(*) FROM messages WHERE isLoading = 0
                    )
                    WHERE id = 1
                    """.trimIndent()
                )
            }
        }
    }
}
