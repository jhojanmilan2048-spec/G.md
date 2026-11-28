package com.example.marionettassistant.ui.chat

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.text.util.Linkify
import android.util.TypedValue
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import android.widget.Toast
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.ListAdapter
import androidx.recyclerview.widget.RecyclerView
import com.example.marionettassistant.R
import com.example.marionettassistant.domain.model.ChatMessage
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** RecyclerView adapter for Marionett and user messages. */
class ChatAdapter : ListAdapter<ChatMessage, RecyclerView.ViewHolder>(DiffCallback()) {

    companion object {
        private const val VIEW_USER = 0
        private const val VIEW_MARIONETT = 1
        private val TIME_FORMAT = ThreadLocal.withInitial {
            SimpleDateFormat("HH:mm", Locale.getDefault())
        }
    }

    var messageTextSizeSp: Float = 15f
        set(value) {
            if (field == value) return
            field = value
            notifyItemRangeChanged(0, itemCount)
        }

    override fun getItemViewType(position: Int): Int =
        if (getItem(position).sender == ChatMessage.Sender.USER) VIEW_USER else VIEW_MARIONETT

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): RecyclerView.ViewHolder {
        val inflater = LayoutInflater.from(parent.context)
        return if (viewType == VIEW_USER) {
            UserViewHolder(inflater.inflate(R.layout.item_message_user, parent, false))
        } else {
            MarionettViewHolder(inflater.inflate(R.layout.item_message_marionett, parent, false))
        }
    }

    override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
        val message = getItem(position)
        when (holder) {
            is UserViewHolder -> holder.bind(message, messageTextSizeSp)
            is MarionettViewHolder -> holder.bind(message, messageTextSizeSp)
        }
    }

    private fun formatTime(timestamp: Long): String =
        TIME_FORMAT.get()?.format(Date(timestamp)).orEmpty()

    private fun installCopyAction(view: TextView, message: ChatMessage) {
        view.setOnLongClickListener { textView ->
            val context = textView.context
            val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            val label = when (message.sender) {
                ChatMessage.Sender.USER -> "Tú"
                ChatMessage.Sender.MARIONETT -> "Marionett"
                ChatMessage.Sender.SYSTEM -> "Sistema"
            }
            clipboard.setPrimaryClip(ClipData.newPlainText(label, message.content))
            Toast.makeText(context, R.string.message_copied, Toast.LENGTH_SHORT).show()
            true
        }
    }

    inner class UserViewHolder(view: View) : RecyclerView.ViewHolder(view) {
        private val messageView: TextView = view.findViewById(R.id.tvMensaje)
        private val timeView: TextView = view.findViewById(R.id.tvMessageTime)

        fun bind(message: ChatMessage, textSizeSp: Float) {
            messageView.text = message.content
            messageView.setTextSize(TypedValue.COMPLEX_UNIT_SP, textSizeSp)
            timeView.text = formatTime(message.timestamp)
            installCopyAction(messageView, message)
        }
    }

    inner class MarionettViewHolder(view: View) : RecyclerView.ViewHolder(view) {
        private val messageView: TextView = view.findViewById(R.id.tvMensaje)
        private val timeView: TextView = view.findViewById(R.id.tvMessageTime)

        fun bind(message: ChatMessage, textSizeSp: Float) {
            messageView.text = message.content
            messageView.setTextSize(TypedValue.COMPLEX_UNIT_SP, textSizeSp)
            messageView.movementMethod = null
            Linkify.addLinks(messageView, Linkify.WEB_URLS)
            timeView.text = formatTime(message.timestamp)
            installCopyAction(messageView, message)
        }
    }

    class DiffCallback : DiffUtil.ItemCallback<ChatMessage>() {
        override fun areItemsTheSame(old: ChatMessage, new: ChatMessage): Boolean = old.id == new.id
        override fun areContentsTheSame(old: ChatMessage, new: ChatMessage): Boolean = old == new
    }
}
