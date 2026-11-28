package com.example.marionettassistant.data.local.entities

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "messages")
data class MessageEntity(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val content: String,
    val sender: String,           // "USER", "MARIONETT", "SYSTEM"
    val timestamp: Long,
    @ColumnInfo(defaultValue = "0")
    val isLoading: Boolean = false,
    val emotion: String? = null,      // Para Fase 4
    val imageBase64: String? = null   // Para Fase 2
)