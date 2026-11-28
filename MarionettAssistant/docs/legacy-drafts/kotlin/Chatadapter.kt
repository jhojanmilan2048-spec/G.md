package com.example.marionettassistant.ui.chat

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.ListAdapter
import androidx.recyclerview.widget.RecyclerView
import com.example.marionettassistant.R
import com.example.marionettassistant.domain.model.ChatMessage

/**
 * ChatAdapter.kt
 * ─────────────────────────────────────────────────────────────────────────────
 * RecyclerView adapter con 3 tipos de vista:
 *   - VIEW_USER      → burbuja azul/derecha (Jhojan)
 *   - VIEW_MARIONETT → burbuja gris/izquierda (Marionett)
 *   - VIEW_LOADING   → burbuja de "..." animada
 *
 * Usa ListAdapter + DiffUtil para actualizaciones eficientes sin
 * notifyDataSetChanged (más smooth, sin parpadeos).
 *
 * ⚠️ LAYOUTS REQUERIDOS en res/layout/:
 *   - item_message_user.xml      → TextView alineado a la derecha
 *   - item_message_marionett.xml → TextView alineado a la izquierda
 *   - item_message_loading.xml   → ProgressBar o animación de puntos
 *
 * (Ver comentarios al final del archivo para el XML de cada layout)
 */
class ChatAdapter : ListAdapter<ChatMessage, RecyclerView.ViewHolder>(DiffCallback()) {

    companion object {
        private const val VIEW_USER      = 0
        private const val VIEW_MARIONETT = 1
        private const val VIEW_LOADING   = 2
    }

    override fun getItemViewType(position: Int): Int {
        val msg = getItem(position)
        return when {
            msg.isLoading                          -> VIEW_LOADING
            msg.sender == ChatMessage.Sender.USER  -> VIEW_USER
            else                                   -> VIEW_MARIONETT
        }
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): RecyclerView.ViewHolder {
        val inflater = LayoutInflater.from(parent.context)
        return when (viewType) {
            VIEW_USER -> UserViewHolder(
                inflater.inflate(R.layout.item_message_user, parent, false)
            )
            VIEW_LOADING -> LoadingViewHolder(
                inflater.inflate(R.layout.item_message_loading, parent, false)
            )
            else -> MarionettViewHolder(
                inflater.inflate(R.layout.item_message_marionett, parent, false)
            )
        }
    }

    override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
        val msg = getItem(position)
        when (holder) {
            is UserViewHolder      -> holder.bind(msg)
            is MarionettViewHolder -> holder.bind(msg)
            is LoadingViewHolder   -> { /* Sin binding necesario, es solo animación */ }
        }
    }

    // ─── ViewHolders ──────────────────────────────────────────────────────────

    class UserViewHolder(view: View) : RecyclerView.ViewHolder(view) {
        private val tvMensaje: TextView = view.findViewById(R.id.tvMensaje)
        fun bind(msg: ChatMessage) {
            tvMensaje.text = msg.content
        }
    }

    class MarionettViewHolder(view: View) : RecyclerView.ViewHolder(view) {
        private val tvMensaje: TextView = view.findViewById(R.id.tvMensaje)
        fun bind(msg: ChatMessage) {
            tvMensaje.text = msg.content
            // Fase 3: aquí se puede agregar un pequeño emoji de emoción
            // o cambiar el color del borde según msg.emotion
        }
    }

    class LoadingViewHolder(view: View) : RecyclerView.ViewHolder(view)

    // ─── DiffCallback ─────────────────────────────────────────────────────────

    class DiffCallback : DiffUtil.ItemCallback<ChatMessage>() {
        override fun areItemsTheSame(old: ChatMessage, new: ChatMessage) = old.id == new.id
        override fun areContentsTheSame(old: ChatMessage, new: ChatMessage) = old == new
    }
}

/*
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 LAYOUTS XML REQUERIDOS — crea estos archivos en res/layout/
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

── item_message_user.xml ──────────────────────────────────────────────────────
<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:gravity="end"
    android:padding="8dp">

    <TextView
        android:id="@+id/tvMensaje"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:maxWidth="280dp"
        android:background="@drawable/bubble_user"
        android:padding="12dp"
        android:textColor="#FFFFFF"
        android:textSize="15sp" />

</LinearLayout>

── item_message_marionett.xml ─────────────────────────────────────────────────
<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:gravity="start"
    android:padding="8dp">

    <TextView
        android:id="@+id/tvMensaje"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:maxWidth="280dp"
        android:background="@drawable/bubble_marionett"
        android:padding="12dp"
        android:textColor="#1A1A1A"
        android:textSize="15sp" />

</LinearLayout>

── item_message_loading.xml ───────────────────────────────────────────────────
<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:gravity="start"
    android:padding="8dp">

    <ProgressBar
        android:layout_width="32dp"
        android:layout_height="32dp"
        android:background="@drawable/bubble_marionett"
        android:padding="4dp" />

</LinearLayout>

── res/drawable/bubble_user.xml ───────────────────────────────────────────────
<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android">
    <solid android:color="#5C6BC0"/>
    <corners android:radius="18dp"
             android:bottomRightRadius="4dp"/>
</shape>

── res/drawable/bubble_marionett.xml ──────────────────────────────────────────
<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android">
    <solid android:color="#F0F0F0"/>
    <corners android:radius="18dp"
             android:bottomLeftRadius="4dp"/>
</shape>
*/