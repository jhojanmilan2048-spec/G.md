package com.example.marionettassistant.data.local.entities

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "conversation_metadata")
data class ConversationMetadata(
    @PrimaryKey
    val id: Int = 1,
    val lastInteractionTimestamp: Long,
    @ColumnInfo(defaultValue = "100")
    val patienceLevel: Int = 100,  // Para Fase 1
    @ColumnInfo(defaultValue = "0")
    val totalMessages: Int = 0
)