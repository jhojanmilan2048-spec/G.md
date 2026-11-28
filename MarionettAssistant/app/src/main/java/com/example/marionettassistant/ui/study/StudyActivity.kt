package com.example.marionettassistant.ui.study

import android.os.Bundle
import android.net.Uri
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Intent
import android.widget.Button
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.example.marionettassistant.R
import com.example.marionettassistant.data.local.AndroidAgentStateMonitor
import com.example.marionettassistant.data.local.LocalDocumentPayload
import com.example.marionettassistant.data.local.LocalDocumentReader
import com.example.marionettassistant.data.local.LocalModelRepository
import com.example.marionettassistant.data.local.LocalModelUnavailableException
import com.example.marionettassistant.data.local.OfflineModelInstaller
import com.example.marionettassistant.study.StudyLibrary
import com.example.marionettassistant.study.StudyMaterial
import com.example.marionettassistant.study.StudyMode
import com.example.marionettassistant.study.StudyPrompts
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Sección independiente de estudio; sus análisis nunca usan Groq ni guardan archivos fuente. */
class StudyActivity : AppCompatActivity() {
    private lateinit var installer: OfflineModelInstaller
    private lateinit var localModel: LocalModelRepository
    private lateinit var stateMonitor: AndroidAgentStateMonitor
    private lateinit var library: StudyLibrary
    private lateinit var modelStatus: TextView
    private var pendingMode: StudyMode? = null

    private data class QuestionSection(
        val firstQuestion: Int,
        val lastQuestion: Int,
        val content: String
    )

    private val documentPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        val mode = pendingMode
        pendingMode = null
        if (uri != null && mode != null) analyzeSelectedDocument(uri, mode)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_study)
        installer = OfflineModelInstaller(applicationContext)
        localModel = LocalModelRepository(applicationContext, installer)
        stateMonitor = AndroidAgentStateMonitor(applicationContext)
        library = StudyLibrary(applicationContext)
        pendingMode = savedInstanceState?.getString(STATE_PENDING_MODE)?.let { savedName ->
            StudyMode.values().firstOrNull { it.name == savedName }
        }
        modelStatus = findViewById(R.id.studyModelStatus)

        findViewById<Button>(R.id.studyMaterialButton).setOnClickListener { chooseStudyMode() }
        findViewById<Button>(R.id.studyGraphButton).setOnClickListener {
            startActivity(android.content.Intent(this, FunctionGraphActivity::class.java))
        }
        findViewById<Button>(R.id.studyLibraryButton).setOnClickListener { showLibrary() }
        findViewById<Button>(R.id.studyBackButton).setOnClickListener { finish() }
        updateModelStatus()
    }

    private fun updateModelStatus() {
        lifecycleScope.launch {
            val ready = withContext(Dispatchers.IO) { installer.isInstalled() }
            modelStatus.text = getString(
                if (ready) R.string.study_model_ready else R.string.study_model_missing
            )
        }
    }

    private fun chooseStudyMode() {
        lifecycleScope.launch {
            val installed = withContext(Dispatchers.IO) { installer.isInstalled() }
            if (!installed) {
                MaterialAlertDialogBuilder(this@StudyActivity)
                    .setTitle(R.string.study_model_missing_title)
                    .setMessage(R.string.study_model_missing)
                    .setPositiveButton(R.string.study_back_to_chat) { _, _ -> finish() }
                    .setNegativeButton(android.R.string.cancel, null)
                    .show()
                return@launch
            }
            val device = withContext(Dispatchers.IO) { stateMonitor.snapshot(localModelInstalled = true) }
            if (device.isLowMemory || device.availableRamMb < MIN_STUDY_RAM_MB) {
                MaterialAlertDialogBuilder(this@StudyActivity)
                    .setTitle(R.string.study_error_title)
                    .setMessage(R.string.study_low_memory)
                    .setPositiveButton(android.R.string.ok, null)
                    .show()
                return@launch
            }

            val modes = StudyMode.values()
            MaterialAlertDialogBuilder(this@StudyActivity)
                .setTitle(R.string.study_choose_mode_title)
                .setItems(modes.map { it.label }.toTypedArray()) { _, index ->
                    pendingMode = modes.getOrNull(index)
                    if (pendingMode != null) documentPicker.launch(arrayOf("*/*"))
                }
                .setNegativeButton(android.R.string.cancel, null)
                .show()
        }
    }

    private fun analyzeSelectedDocument(uri: Uri, mode: StudyMode) {
        if (uri.scheme != "content") {
            Toast.makeText(this, R.string.study_document_unavailable, Toast.LENGTH_LONG).show()
            return
        }
        val progress = MaterialAlertDialogBuilder(this)
            .setMessage(R.string.study_analyzing)
            .setCancelable(false)
            .create()
        progress.show()

        lifecycleScope.launch {
            var payload: LocalDocumentPayload? = null
            try {
                val ready = withContext(Dispatchers.IO) { installer.isInstalled() }
                if (!ready) throw LocalModelUnavailableException(getString(R.string.study_model_missing))
                val availableState = withContext(Dispatchers.IO) { stateMonitor.snapshot(localModelInstalled = true) }
                if (availableState.isLowMemory || availableState.availableRamMb < MIN_STUDY_RAM_MB) {
                    throw LocalModelUnavailableException(getString(R.string.study_low_memory))
                }
                val document = withContext(Dispatchers.IO) { LocalDocumentReader(contentResolver).read(uri) }
                payload = document
                if (document is LocalDocumentPayload.Unsupported) {
                    showUnsupportedDocument(uri, document.displayName)
                    return@launch
                }
                val result = analyzeWithGemma(document, mode)
                showResult(mode, document.displayName, result)
            } catch (error: CancellationException) {
                throw error
            } catch (error: LocalModelUnavailableException) {
                val message = error.message ?: getString(R.string.study_error_message)
                val modelMissing = message == getString(R.string.study_model_missing)
                val dialog = MaterialAlertDialogBuilder(this@StudyActivity)
                    .setTitle(if (modelMissing) R.string.study_model_missing_title else R.string.study_error_title)
                    .setMessage(message)
                if (modelMissing) {
                    dialog.setPositiveButton(R.string.study_back_to_chat) { _, _ -> finish() }
                        .setNegativeButton(android.R.string.cancel, null)
                } else {
                    dialog.setPositiveButton(android.R.string.ok, null)
                }
                dialog.show()
            } catch (error: Exception) {
                MaterialAlertDialogBuilder(this@StudyActivity)
                    .setTitle(R.string.study_error_title)
                    .setMessage(error.message ?: getString(R.string.study_error_message))
                    .setPositiveButton(R.string.study_open_external) { _, _ -> openDocumentExternally(uri) }
                    .setNegativeButton(android.R.string.cancel, null)
                    .show()
            } finally {
                if (progress.isShowing) progress.dismiss()
                (payload as? LocalDocumentPayload.Images)?.clear()
            }
        }
    }

    private suspend fun analyzeWithGemma(document: LocalDocumentPayload, mode: StudyMode): String {
        if (document is LocalDocumentPayload.Unsupported) {
            throw LocalModelUnavailableException(getString(R.string.study_document_unsupported))
        }
        val installed = withContext(Dispatchers.IO) { installer.isInstalled() }
        if (!installed) {
            throw LocalModelUnavailableException(getString(R.string.study_model_missing))
        }
        val device = withContext(Dispatchers.IO) { stateMonitor.snapshot(localModelInstalled = true) }
        if (device.isLowMemory || device.availableRamMb < MIN_STUDY_RAM_MB) {
            throw LocalModelUnavailableException(getString(R.string.study_low_memory))
        }
        val preferGpu = device.availableRamMb >= PREFERRED_GPU_RAM_MB
        val systemPrompt = StudyPrompts.systemInstruction()

        return when (document) {
            is LocalDocumentPayload.Text -> {
                if (mode.requiresAnswerKey) {
                    createQuestionnaireWithAnswerKey(
                        mode = mode,
                        fileName = document.displayName,
                        sourceMaterial = document.content,
                        truncated = document.truncated,
                        systemPrompt = systemPrompt,
                        preferGpu = preferGpu
                    )
                } else {
                    val request = StudyPrompts.documentRequest(
                        mode = mode,
                        fileName = document.displayName,
                        content = document.content,
                        truncated = document.truncated
                    )
                    localModel.generate(
                        systemInstruction = systemPrompt,
                        history = emptyList(),
                        userMessage = request,
                        toolSchemas = emptyList(),
                        dispatcher = null,
                        maxToolCalls = 0,
                        maxOutputTokens = STUDY_OUTPUT_TOKENS,
                        preferGpu = preferGpu
                    ).text.trim()
                }
            }
            is LocalDocumentPayload.Images -> analyzeImagePages(document, mode, systemPrompt, preferGpu)
            is LocalDocumentPayload.Unsupported -> throw LocalModelUnavailableException(getString(R.string.study_document_unsupported))
        }
    }

    private suspend fun analyzeImagePages(
        document: LocalDocumentPayload.Images,
        mode: StudyMode,
        systemPrompt: String,
        preferGpu: Boolean
    ): String {
        if (document.pages.isEmpty()) throw LocalModelUnavailableException(getString(R.string.study_no_image_pages))
        val pageResults = mutableListOf<String>()
        for ((index, imageBytes) in document.pages.withIndex()) {
            val question = StudyPrompts.imageQuestion(
                mode = mode,
                fileName = document.displayName,
                page = index + 1,
                pageCount = document.pages.size,
                truncated = document.truncated
            )
            val answer = localModel.analyzeScreen(
                systemInstruction = systemPrompt,
                userQuestion = question,
                imageBytes = imageBytes,
                maxOutputTokens = PAGE_OUTPUT_TOKENS,
                preferGpu = preferGpu
            ).text.trim()
            if (answer.isNotBlank()) pageResults += "Página ${index + 1}: $answer"
        }
        if (pageResults.isEmpty()) throw LocalModelUnavailableException(getString(R.string.study_no_image_pages))

        val sourceMaterial = pageResults.joinToString("\n\n")
        if (mode.requiresAnswerKey) {
            return createQuestionnaireWithAnswerKey(
                mode = mode,
                fileName = document.displayName,
                sourceMaterial = sourceMaterial,
                truncated = document.truncated,
                systemPrompt = systemPrompt,
                preferGpu = preferGpu
            )
        }
        val synthesis = StudyPrompts.synthesisRequest(
            mode = mode,
            fileName = document.displayName,
            pageResults = sourceMaterial,
            truncated = document.truncated
        )
        return localModel.generate(
            systemInstruction = systemPrompt,
            history = emptyList(),
            userMessage = synthesis,
            toolSchemas = emptyList(),
            dispatcher = null,
            maxToolCalls = 0,
            maxOutputTokens = STUDY_OUTPUT_TOKENS,
            preferGpu = preferGpu
        ).text.trim()
    }

    private suspend fun createQuestionnaireWithAnswerKey(
        mode: StudyMode,
        fileName: String,
        sourceMaterial: String,
        truncated: Boolean,
        systemPrompt: String,
        preferGpu: Boolean
    ): String {
        val sections = mutableListOf<QuestionSection>()
        for (firstQuestion in 1..mode.questionCount step ANSWER_KEY_BATCH_SIZE) {
            val lastQuestion = (firstQuestion + ANSWER_KEY_BATCH_SIZE - 1).coerceAtMost(mode.questionCount)
            val previous = sections.joinToString("\n\n") { section ->
                "Preguntas ${section.firstQuestion}–${section.lastQuestion}:\n${section.content}"
            }
            val request = StudyPrompts.questionPaperRequest(
                mode = mode,
                fileName = fileName,
                sourceMaterial = sourceMaterial,
                previousQuestions = previous,
                firstQuestion = firstQuestion,
                lastQuestion = lastQuestion,
                truncated = truncated
            )
            val questions = localModel.generate(
                systemInstruction = systemPrompt,
                history = emptyList(),
                userMessage = request,
                toolSchemas = emptyList(),
                dispatcher = null,
                maxToolCalls = 0,
                maxOutputTokens = STUDY_OUTPUT_TOKENS,
                preferGpu = preferGpu
            ).text.trim()
            if (questions.isBlank()) throw LocalModelUnavailableException(getString(R.string.study_empty_result))
            sections += QuestionSection(firstQuestion, lastQuestion, questions)
        }

        val questionPaper = sections.joinToString("\n\n") { section ->
            "Preguntas ${section.firstQuestion}–${section.lastQuestion}:\n${section.content}"
        }
        val answerParts = mutableListOf<String>()
        for (section in sections) {
            val request = StudyPrompts.answerKeyRequest(
                mode = mode,
                fileName = fileName,
                sourceMaterial = sourceMaterial,
                questionPaper = section.content,
                firstQuestion = section.firstQuestion,
                lastQuestion = section.lastQuestion,
                truncated = truncated
            )
            val answers = localModel.generate(
                systemInstruction = systemPrompt,
                history = emptyList(),
                userMessage = request,
                toolSchemas = emptyList(),
                dispatcher = null,
                maxToolCalls = 0,
                maxOutputTokens = STUDY_OUTPUT_TOKENS,
                preferGpu = preferGpu
            ).text.trim()
            if (answers.isBlank()) throw LocalModelUnavailableException(getString(R.string.study_empty_result))
            answerParts += "Preguntas ${section.firstQuestion}–${section.lastQuestion}:\n$answers"
        }
        return StudyPrompts.combineQuestionnaire(mode, questionPaper, answerParts.joinToString("\n\n"))
    }

    private fun showUnsupportedDocument(uri: Uri, displayName: String) {
        MaterialAlertDialogBuilder(this)
            .setTitle(displayName)
            .setMessage(R.string.study_document_unsupported)
            .setPositiveButton(R.string.study_open_external) { _, _ -> openDocumentExternally(uri) }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun openDocumentExternally(uri: Uri) {
        val mimeType = runCatching { contentResolver.getType(uri) }.getOrNull() ?: "*/*"
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, mimeType)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            clipData = ClipData.newUri(contentResolver, "Documento", uri)
        }
        try {
            startActivity(Intent.createChooser(intent, getString(R.string.study_open_external)))
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, R.string.study_open_failed, Toast.LENGTH_LONG).show()
        }
    }

    private fun showResult(mode: StudyMode, sourceName: String, result: String) {
        val safeResult = result.ifBlank { getString(R.string.study_empty_result) }
        val title = "${mode.label} · ${sourceName.take(80)}"
        MaterialAlertDialogBuilder(this)
            .setTitle(title)
            .setMessage(safeResult)
            .setNeutralButton(R.string.study_save_to_library) { _, _ ->
                lifecycleScope.launch {
                    val saved = runCatching {
                        withContext(Dispatchers.IO) { library.save(title, mode, safeResult) }
                    }.isSuccess
                    Toast.makeText(
                        this@StudyActivity,
                        if (saved) R.string.study_saved else R.string.study_save_failed,
                        Toast.LENGTH_LONG
                    ).show()
                }
            }
            .setPositiveButton(android.R.string.ok, null)
            .show()
    }

    private fun showLibrary() {
        lifecycleScope.launch {
            val items = runCatching { withContext(Dispatchers.IO) { library.list() } }.getOrElse {
                Toast.makeText(this@StudyActivity, R.string.study_library_error, Toast.LENGTH_LONG).show()
                return@launch
            }
            if (items.isEmpty()) {
                MaterialAlertDialogBuilder(this@StudyActivity)
                    .setTitle(R.string.study_library_title)
                    .setMessage(R.string.study_library_empty)
                    .setPositiveButton(android.R.string.ok, null)
                    .show()
                return@launch
            }
            val labels = items.map { item ->
                val date = SimpleDateFormat("d MMM yyyy · HH:mm", Locale.getDefault())
                    .format(Date(item.createdAtMillis))
                "$date · ${item.title}"
            }.toTypedArray()
            MaterialAlertDialogBuilder(this@StudyActivity)
                .setTitle(R.string.study_library_title)
                .setItems(labels) { _, index -> items.getOrNull(index)?.let(::showSavedMaterial) }
                .setNegativeButton(android.R.string.cancel, null)
                .show()
        }
    }

    private fun showSavedMaterial(item: StudyMaterial) {
        MaterialAlertDialogBuilder(this)
            .setTitle("${item.mode} · ${item.title}")
            .setMessage(item.content)
            .setNeutralButton(R.string.study_delete_material) { _, _ ->
                MaterialAlertDialogBuilder(this)
                    .setTitle(R.string.study_delete_title)
                    .setMessage(R.string.study_delete_confirmation)
                    .setNegativeButton(android.R.string.cancel, null)
                    .setPositiveButton(R.string.study_delete_material) { _, _ ->
                        lifecycleScope.launch {
                            val deleted = runCatching { withContext(Dispatchers.IO) { library.delete(item.id) } }.getOrDefault(false)
                            Toast.makeText(
                                this@StudyActivity,
                                if (deleted) R.string.study_deleted else R.string.study_library_error,
                                Toast.LENGTH_LONG
                            ).show()
                        }
                    }
                    .show()
            }
            .setPositiveButton(android.R.string.ok, null)
            .show()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        outState.putString(STATE_PENDING_MODE, pendingMode?.name)
        super.onSaveInstanceState(outState)
    }

    override fun onDestroy() {
        if (::localModel.isInitialized) localModel.close()
        super.onDestroy()
    }

    companion object {
        private const val STATE_PENDING_MODE = "study_pending_mode"
        private const val MIN_STUDY_RAM_MB = 1_200L
        private const val PREFERRED_GPU_RAM_MB = 3_500L
        private const val STUDY_OUTPUT_TOKENS = 1_024
        private const val PAGE_OUTPUT_TOKENS = 512
        private const val ANSWER_KEY_BATCH_SIZE = 5
    }
}
